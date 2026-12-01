"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { checkPassword, hash, loginStaff, logoutStaff, requireOwner, requireStaff } from "@/lib/auth";
import { BookingError, getBooking, mailBooked, mailCancelled, saveBooking, smsNewBooking } from "@/lib/booking";
import { q, setSetting, SIZES, tx, type Addon } from "@/lib/db";
import { addDays, isDay, toMin, weekday } from "@/lib/time";

const s = (f: FormData, k: string, max = 2000) => String(f.get(k) ?? "").trim().slice(0, max);
const n = (f: FormData, k: string) => Number(f.get(k));
const on = (f: FormData, k: string) => f.get(k) === "on" || f.get(k) === "true";

/** Back to the page the form came from, with a small "saved" note. */
function done(f: FormData, msg = "Saved") {
  revalidatePath("/admin", "layout");
  const back = s(f, "back") || "/admin";
  redirect(`${back}${back.includes("?") ? "&" : "?"}ok=${encodeURIComponent(msg)}`);
}
function fail(f: FormData, msg: string): never {
  const back = s(f, "back") || "/admin";
  redirect(`${back}${back.includes("?") ? "&" : "?"}err=${encodeURIComponent(msg)}`);
}

/* ───────── login ───────── */
export async function login(f: FormData) {
  const email = s(f, "email").toLowerCase();
  const [u] = await q<{ id: number; password_hash: string }>("select id, password_hash from staff where lower(email) = $1 and active", [email]);
  if (!u || !(await checkPassword(s(f, "password"), u.password_hash))) redirect("/admin/login?err=1");
  await loginStaff(u.id);
  redirect("/admin");
}
export async function logout() {
  await logoutStaff();
  redirect("/admin/login");
}

/** First account, only with the setup link (SETUP_KEY). Opens Saturdays 9:00–17:00 from January so the site can take bookings. */
export async function setupOwner(f: FormData) {
  const key = s(f, "key");
  if (!process.env.SETUP_KEY || key !== process.env.SETUP_KEY) redirect("/admin/login");
  const [has] = await q("select 1 from staff where role = 'owner'");
  if (has) redirect("/admin/login");
  const email = s(f, "email").toLowerCase(), pw = s(f, "password");
  if (!s(f, "name") || !/@/.test(email) || pw.length < 8) redirect(`/admin/setup?key=${encodeURIComponent(key)}&err=1`);
  const [u] = await q<{ id: number }>(
    "insert into staff (name, email, password_hash, role, bookable, sort) values ($1, $2, $3, 'owner', $4, 0) on conflict (email) do update set password_hash = excluded.password_hash, role = 'owner' returning id",
    [s(f, "name"), email, await hash(pw), on(f, "bookable")],
  );
  if (on(f, "bookable")) await openSaturdays(u.id);
  await loginStaff(u.id);
  redirect("/admin");
}

/** Saturdays from 2 January 2027 for three months, 9:00–17:00 – Edie changes any of them in Working days. */
async function openSaturdays(staffId: number) {
  for (let d = "2027-01-02"; d <= "2027-03-27"; d = addDays(d, 1))
    if (weekday(d) === 6)
      await q(
        "insert into schedule_exception (staff_id, day, start_min, end_min, note) select $1, $2::date, 540, 1020, '' where not exists (select 1 from schedule_exception where staff_id = $1 and day = $2::date)",
        [staffId, d],
      );
}

export async function changePassword(f: FormData) {
  const me = await requireStaff();
  const [u] = await q<{ password_hash: string }>("select password_hash from staff where id = $1", [me.id]);
  if (!(await checkPassword(s(f, "current"), u.password_hash))) fail(f, "Your current password is wrong");
  if (s(f, "password").length < 8) fail(f, "The new password needs at least 8 characters");
  await q("update staff set password_hash = $2 where id = $1", [me.id, await hash(s(f, "password"))]);
  done(f, "Password changed");
}

/* ───────── bookings ───────── */
export async function staffBooking(data: {
  id?: number;
  serviceId: number;
  staffId: number;
  day: string;
  time: string;
  force: boolean;
  name: string;
  phone: string;
  email: string;
  pet: string;
  notes: string;
  notify: boolean;
  duration?: number;
}): Promise<{ ok?: true; error?: string }> {
  const me = await requireStaff();
  const min = toMin(data.time);
  if (!isDay(data.day) || min == null) return { error: "Choose a day and a time." };
  if (!data.name.trim()) return { error: "Add the client's name." };
  if (data.phone.replace(/\D/g, "").length < 6) return { error: "Add the client's phone number." };
  try {
    const row = await saveBooking(
      { serviceId: data.serviceId, staffId: data.staffId, day: data.day, min, name: data.name.trim(), phone: data.phone.trim(), email: data.email.trim(), pet: data.pet.trim(), notes: data.notes.trim(), lang: "en" },
      { id: data.id, source: "staff", by: me.id, force: true, duration: data.duration && data.duration >= 10 && data.duration <= 720 ? Math.round(data.duration / 5) * 5 : undefined },
    );
    if (data.notify) await mailBooked(row, Boolean(data.id));
    if (!data.id) await smsNewBooking(row, me.id);
  } catch (e) {
    if (e instanceof BookingError) return { error: e.message };
    throw e;
  }
  revalidatePath("/admin", "layout");
  return { ok: true };
}

export async function cancelBooking(f: FormData) {
  await requireStaff();
  const b = await getBooking("id", n(f, "id"));
  if (b?.status === "booked") {
    await q("update bookings set status = 'cancelled' where id = $1", [b.id]);
    if (on(f, "notify")) await mailCancelled(b, false);
  }
  done(f, "Booking cancelled");
}

/* ───────── working days ───────── */
/** The owner edits everyone's days; a groomer only her own. */
async function scheduleEditor(staff: number) {
  const me = await requireStaff();
  if (me.role !== "owner" && me.id !== staff) redirect("/admin/schedule");
  return me;
}

export async function addException(f: FormData) {
  const staff = n(f, "staff");
  await scheduleEditor(staff);
  const from = s(f, "from"), to = s(f, "to") || from;
  if (!isDay(from) || !isDay(to) || to < from) fail(f, "Please check the dates");
  const off = s(f, "type") === "off";
  const a = toMin(s(f, "start")), z = toMin(s(f, "end"));
  if (!off && (a == null || z == null || z <= a)) fail(f, "Add the working hours");
  // "same for the following days until": only the same weekday, so "every Saturday until…" works
  const sameDay = on(f, "weekly");
  await tx(async (t) => {
    for (let d = from; d <= to; d = addDays(d, 1)) {
      if (sameDay && weekday(d) !== weekday(from)) continue;
      await t.query("delete from schedule_exception where staff_id = $1 and day = $2::date", [staff, d]);
      await t.query("insert into schedule_exception (staff_id, day, start_min, end_min, note) values ($1, $2::date, $3, $4, $5)", [staff, d, off ? null : a, off ? null : z, s(f, "note", 200)]);
    }
  });
  done(f);
}

export async function deleteException(f: FormData) {
  const [e] = await q<{ staff_id: number }>("select staff_id from schedule_exception where id = $1", [n(f, "id")]);
  if (!e) done(f);
  await scheduleEditor(e.staff_id);
  await q("delete from schedule_exception where id = $1", [n(f, "id")]);
  done(f, "Deleted");
}

/* ───────── prices & services ───────── */
export async function saveService(f: FormData) {
  await requireOwner();
  const name = s(f, "name", 160);
  if (!name) fail(f, "Add a name");
  const prices = Object.fromEntries(SIZES.map(([k]) => [k, s(f, `price_${k}`, 40)]));
  // one price for every size: the "Small" field is enough
  if (on(f, "oneprice")) for (const [k] of SIZES) prices[k] = prices.S;
  const mins = Math.max(10, Math.round(Number(s(f, "duration")) || 60));
  const vals = [name, s(f, "description"), s(f, "img", 300), JSON.stringify(prices), mins, on(f, "active"), n(f, "sort") || 0];
  if (n(f, "id"))
    await q("update services set name = $2, description = $3, img = $4, prices = $5::text::jsonb, duration_min = $6, active = $7, sort = $8 where id = $1", [n(f, "id"), ...vals]);
  else await q("insert into services (name, description, img, prices, duration_min, active, sort) values ($1, $2, $3, $4::text::jsonb, $5, $6, $7)", vals);
  done(f, "Service saved");
}
export async function deleteService(f: FormData) {
  await requireOwner();
  await q("delete from services where id = $1", [n(f, "id")]);
  done(f, "Service deleted");
}

export async function saveAddons(f: FormData) {
  await requireOwner();
  const ids = f.getAll("id").map(String);
  const list: Addon[] = ids
    .map((id, i) => ({
      id: id || `a${Date.now()}${i}`,
      g: String(f.getAll("g")[i] ?? "").trim().slice(0, 60) || "Extras",
      name: String(f.getAll("name")[i] ?? "").trim().slice(0, 80),
      p: Math.max(0, Number(String(f.getAll("p")[i] ?? "").replace(",", ".")) || 0),
      desc: String(f.getAll("desc")[i] ?? "").trim().slice(0, 400),
    }))
    .filter((a, i) => a.name && !f.getAll("remove").includes(String(i)));
  await setSetting("addons", list);
  done(f, "Add-ons saved");
}

/* ───────── team ───────── */
export async function saveStaff(f: FormData) {
  const me = await requireOwner();
  const id = n(f, "id");
  const email = s(f, "email").toLowerCase(), pw = s(f, "password");
  if (!s(f, "name") || !/@/.test(email)) fail(f, "Add a name and email");
  if (pw && pw.length < 8) fail(f, "The password needs at least 8 characters");
  const self = id === me.id;
  const role = self ? "owner" : s(f, "role") === "owner" ? "owner" : "staff";
  const active = self || on(f, "active");
  try {
    if (id) {
      await q("update staff set name = $2, email = $3, role = $4, bookable = $5, active = $6, sort = $7, phone = $8 where id = $1", [id, s(f, "name"), email, role, on(f, "bookable"), active, n(f, "sort") || 0, s(f, "phone", 40)]);
      if (pw) await q("update staff set password_hash = $2 where id = $1", [id, await hash(pw)]);
    } else {
      if (!pw) fail(f, "A new groomer needs a password");
      await q(
        "insert into staff (name, email, password_hash, role, bookable, sort, phone) values ($1, $2, $3, $4, $5, $6, $7)",
        [s(f, "name"), email, await hash(pw), role, on(f, "bookable"), n(f, "sort") || 0, s(f, "phone", 40)],
      );
    }
  } catch (e) {
    if (String(e).includes("unique")) fail(f, "That email is already used");
    throw e;
  }
  done(f, "Saved");
}

/** Services a groomer doesn't do: clients won't be booked with her for those. */
export async function saveStaffOff(f: FormData) {
  await requireOwner();
  const staff = n(f, "id");
  const off = f.getAll("off").map(Number).filter(Boolean);
  await tx(async (t) => {
    await t.query("delete from staff_service_off where staff_id = $1", [staff]);
    for (const sid of off) await t.query("insert into staff_service_off (staff_id, service_id) values ($1, $2) on conflict do nothing", [staff, sid]);
  });
  done(f);
}
