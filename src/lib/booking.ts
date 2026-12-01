import { business } from "@/config/business";
import { arr, q, token, tx, type Q } from "./db";
import { sendMail, siteUrl } from "./mail";
import { sendSms } from "./sms";
import { addDays, fmtWhen, local, toUtc, weekday } from "./time";

export const STEP = 15; // rounding of "now" for today's first free time
export const LEAD_MIN = 60; // earliest online booking: an hour from now
export const HORIZON_DAYS = 90; // about 12 Saturdays ahead

export type Interval = [number, number];
export type DaySlots = Map<string, { t: number; staff: number[] }[]>;

/** Working hours of each staff member for each day: date exception if any, otherwise the weekly template
 *  – but the template only up to the date the schedule has been entered for (`schedule_until`). */
export async function workHours(db: Q, staffIds: number[], from: string, to: string) {
  const [weekly, exc, until] = await Promise.all([
    db.query<{ staff_id: number; weekday: number; start_min: number; end_min: number }>(
      "select staff_id, weekday, start_min, end_min from schedule where staff_id = any($1::int[]) order by start_min",
      [arr(staffIds)],
    ),
    db.query<{ staff_id: number; day: string; start_min: number | null; end_min: number | null }>(
      "select staff_id, day::text as day, start_min, end_min from schedule_exception where staff_id = any($1::int[]) and day between $2::date and $3::date order by start_min",
      [arr(staffIds), from, to],
    ),
    db.query<{ id: number; until: string | null }>("select id, schedule_until::text as until from staff where id = any($1::int[])", [arr(staffIds)]),
  ]);
  const last = new Map(until.map((u) => [u.id, u.until]));
  const out = new Map<string, Interval[]>(); // key `${staff}|${day}`
  for (let day = from; day <= to; day = addDays(day, 1)) {
    const wd = weekday(day);
    for (const id of staffIds) {
      const e = exc.filter((x) => x.staff_id === id && x.day === day);
      const iv: Interval[] = e.length
        ? e.some((x) => x.start_min == null)
          ? []
          : e.map((x) => [x.start_min!, x.end_min!])
        : last.get(id) && day <= last.get(id)!
          ? weekly.filter((w) => w.staff_id === id && w.weekday === wd).map((w) => [w.start_min, w.end_min])
          : [];
      out.set(`${id}|${day}`, iv);
    }
  }
  return out;
}

/** A groomer's own time for a service, where the owner set one (otherwise the service's duration). */
export async function staffDurations(db: Q, serviceId: number) {
  const rows = await db.query<{ staff_id: number; duration_min: number }>("select staff_id, duration_min from staff_service_dur where service_id = $1", [serviceId]);
  return new Map(rows.map((r) => [r.staff_id, r.duration_min]));
}

/** Free start times per day for a service of `def` minutes (or each groomer's own time from `own`), for the given staff in order of preference. */
export async function availability(db: Q, def: number, staffIds: number[], from: string, to: string, ignoreBooking?: number, own?: Map<number, number>, every = false): Promise<DaySlots> {
  const hours = await workHours(db, staffIds, from, to);
  const busy = await db.query<{ staff_id: number; start_at: Date; end_at: Date }>(
    "select staff_id, start_at, end_at from bookings where status = 'booked' and staff_id = any($1::int[]) and end_at > $2::timestamptz and start_at < $3::timestamptz and id <> $4",
    [arr(staffIds), toUtc(from, 0).toISOString(), toUtc(addDays(to, 1), 0).toISOString(), ignoreBooking ?? 0],
  );
  const earliest = Date.now() + LEAD_MIN * 60000;
  const out: DaySlots = new Map();
  for (let day = from; day <= to; day = addDays(day, 1)) {
    const byTime = new Map<number, number[]>();
    for (const id of staffIds) {
      const dur = own?.get(id) ?? def;
      const taken = busy
        .filter((b) => b.staff_id === id)
        .map((b) => [new Date(b.start_at).getTime(), new Date(b.end_at).getTime()] as const);
      // No gaps (owner's rule): an empty day is offered as back-to-back visits from the opening (or "now" today);
      // once there are visits, only the times right next to them.
      const midnight = toUtc(day, 0).getTime();
      const toLocal = (ms: number) => Math.round((ms - midnight) / 60000);
      const nowMin = Math.ceil(toLocal(earliest) / STEP) * STEP;
      for (const [a, z] of hours.get(`${id}|${day}`) ?? []) {
        const starts = new Set<number>();
        // staff entering existing clients: every half hour too, not only the no-gap times
        if (every) for (let x = Math.ceil(a / 30) * 30; x < z; x += 30) starts.add(x);
        const clash = (t: number) => {
          const s = toUtc(day, t).getTime();
          return taken.some(([bs, be]) => s < be && s + dur * 60000 > bs);
        };
        const open = Math.max(a, nowMin);
        // visits that day – also ones entered by hand outside the working hours
        const today_ = taken.filter(([bs, be]) => toLocal(be) > 0 && toLocal(bs) < 24 * 60);
        if (!today_.length) {
          // an empty day: one visit after another from the opening (9:30, 12:30, 15:30… for 3 h)
          for (let t = open; t + dur <= z && !clash(t); t += dur) starts.add(t);
        } else {
          // a day with visits: only right next to them – straight after one, or ending exactly when the next starts;
          // a visit before the opening / after closing makes the opening / the last possible time the neighbour
          for (const [bs, be] of today_) {
            starts.add(Math.max(toLocal(be), open));
            starts.add(Math.min(toLocal(bs), z) - dur);
          }
        }
        for (const t of starts) {
          if (t < a || t + dur > z) continue;
          const s = toUtc(day, t).getTime(), e = s + dur * 60000;
          if (s < earliest) continue;
          if (taken.some(([bs, be]) => s < be && e > bs)) continue;
          byTime.set(t, [...(byTime.get(t) ?? []), id]);
        }
      }
    }
    out.set(day, [...byTime.entries()].sort((x, y) => x[0] - y[0]).map(([t, staff]) => ({ t, staff })));
  }
  return out;
}

/** Groomers taking online bookings; with a service, only those who do that breed. */
export async function bookableStaff(db: Q = { query: q, exec: async () => {} }, serviceId?: number) {
  return db.query<{ id: number; name: string; email: string }>(
    `select id, name, email from staff s where active and bookable
     and not exists (select 1 from staff_service_off o where o.staff_id = s.id and o.service_id = $1)
     order by sort, id`,
    [serviceId ?? 0],
  );
}

export type BookingInput = {
  serviceId: number;
  staffId: number | null; // null → whoever is free first
  day: string;
  min: number;
  name: string;
  phone: string;
  email: string;
  pet: string;
  notes: string;
  lang?: "lt" | "en";
};

export class BookingError extends Error {}

/**
 * Creates (or moves, with `id`) a booking inside a transaction, so two people can't take the same time.
 * `force` (staff only) allows times outside the working hours, but never overlapping another booking.
 */
/** `duration` (staff only): this visit takes a different time than usual, e.g. only a bath. */
export async function saveBooking(input: BookingInput, opts: { id?: number; source?: "web" | "staff"; by?: number; force?: boolean; duration?: number } = {}) {
  const row = await tx(async (t) => {
    await t.query("select pg_advisory_xact_lock(4242)");
    const [svc] = await t.query<{ id: number; name: string; duration_min: number }>("select id, name, duration_min from services where id = $1", [input.serviceId]);
    if (!svc) throw new BookingError("Service not found.");
    const staff = await bookableStaff(t, opts.force ? undefined : svc.id);
    const candidates = input.staffId ? staff.filter((s) => s.id === input.staffId) : staff;
    if (!candidates.length) throw new BookingError("Groomer not found.");
    const own = opts.duration ? new Map<number, number>() : await staffDurations(t, svc.id);
    if (opts.duration) svc.duration_min = opts.duration;
    const start = toUtc(input.day, input.min);
    const endFor = (id: number) => new Date(start.getTime() + (own.get(id) ?? svc.duration_min) * 60000);

    let staffId: number | undefined;
    if (opts.force && input.staffId) {
      const end = endFor(input.staffId);
      const clash = await t.query(
        "select 1 from bookings where status = 'booked' and staff_id = $1 and start_at < $3::timestamptz and end_at > $2::timestamptz and id <> $4",
        [input.staffId, start.toISOString(), end.toISOString(), opts.id ?? 0],
      );
      if (clash.length) throw new BookingError("The groomer already has a booking at this time.");
      staffId = input.staffId;
    } else {
      const slots = (await availability(t, svc.duration_min, candidates.map((s) => s.id), input.day, input.day, opts.id, own)).get(input.day) ?? [];
      staffId = slots.find((s) => s.t === input.min)?.staff[0];
      if (!staffId) throw new BookingError("This time was just taken. Please choose another.");
    }
    const end = endFor(staffId);

    if (opts.id) {
      const [b] = await t.query(
        "update bookings set staff_id = $2, service_id = $3, service_name = $4, start_at = $5::timestamptz, end_at = $6::timestamptz, customer_name = $7, phone = $8, email = $9, pet = $10, notes = $11, reminded = false where id = $1 returning *",
        [opts.id, staffId, svc.id, svc.name, start.toISOString(), end.toISOString(), input.name, input.phone, input.email, input.pet, input.notes],
      );
      return b;
    }
    const [b] = await t.query(
      `insert into bookings (staff_id, service_id, service_name, start_at, end_at, customer_name, phone, email, pet, notes, source, token, created_by, lang)
       values ($1, $2, $3, $4::timestamptz, $5::timestamptz, $6, $7, $8, $9, $10, $11, $12, $13, $14) returning *`,
      [staffId, svc.id, svc.name, start.toISOString(), end.toISOString(), input.name, input.phone, input.email, input.pet, input.notes, opts.source ?? "web", token(), opts.by ?? null, input.lang ?? "en"],
    );
    return b;
  });
  const [st] = await q<{ name: string; email: string }>("select name, email from staff where id = $1", [row.staff_id]);
  return { ...row, staff_name: st?.name ?? "", staff_email: st?.email ?? "" } as BookingRow;
}

export type BookingRow = {
  id: number;
  service_id: number | null;
  lang?: string;
  staff_id: number;
  service_name: string;
  start_at: Date;
  end_at: Date;
  customer_name: string;
  phone: string;
  email: string;
  pet: string;
  notes: string;
  source: string;
  status: string;
  token: string;
  staff_name: string;
  staff_email: string;
};

const sign = () => `\n\n${business.name}\n${business.address}\nTel. ${business.phone}`;

/** Kept for the cron route; the menu is English only. */
export async function clientService(b: { service_name: string }) {
  return b.service_name;
}

const details = (b: BookingRow) =>
  `${b.service_name}\n${fmtWhen(new Date(b.start_at))}\n\nClient: ${b.customer_name}\nPhone: ${b.phone}${b.email ? `\nEmail: ${b.email}` : ""}${b.pet ? `\nDog: ${b.pet}` : ""}${b.notes ? `\nNotes: ${b.notes}` : ""}\n\nCalendar: ${siteUrl()}/admin`;

export async function mailBooked(b: BookingRow, moved = false) {
  const when = fmtWhen(new Date(b.start_at));
  await sendMail(
    b.email,
    moved ? `Your appointment was moved – ${business.name}` : `You're booked! – ${business.name}`,
    `Hi ${b.customer_name},\n\n${moved ? "Your appointment has been moved" : "You're booked in"}: ${b.service_name}\n${when}.\n\nCan't make it? Cancel here: ${siteUrl()}/cancel/${b.token}\nor call ${business.phone}.${sign()}`,
  );
  await sendMail(b.staff_email, `${moved ? "Moved booking" : "New booking"}: ${when}`, details(b));
  for (const o of await owners(b.staff_email)) await sendMail(o, `${moved ? "Moved booking" : "New booking"} (${b.staff_name}): ${when}`, `Groomer: ${b.staff_name}\n${details(b)}`);
}

/** Administrators' e-mails, except the groomer's own (she already gets the mail). */
async function owners(except: string) {
  const rows = await q<{ email: string }>("select email from staff where role = 'owner' and active and lower(email) <> lower($1)", [except ?? ""]);
  return rows.map((r) => r.email);
}

export async function mailCancelled(b: BookingRow, byClient: boolean) {
  const when = fmtWhen(new Date(b.start_at));
  const text = `${byClient ? "The client cancelled" : "Cancelled"}:\n${b.service_name}, ${when}\n${b.customer_name}, ${b.phone}`;
  await sendMail(b.staff_email, `Cancelled booking: ${when}`, text);
  for (const o of await owners(b.staff_email)) await sendMail(o, `Cancelled booking (${b.staff_name}): ${when}`, text);
  if (!byClient)
    await sendMail(b.email, `Appointment cancelled – ${business.name}`, `Hi ${b.customer_name},\n\nYour appointment (${b.service_name}, ${when}) has been cancelled. To book a new time: ${siteUrl()}${sign()}`);
}

export async function getBooking(where: "id" | "token", v: number | string) {
  const [b] = await q<BookingRow>(
    `select b.*, s.name as staff_name, s.email as staff_email from bookings b join staff s on s.id = b.staff_id where b.${where === "id" ? "id" : "token"} = $1`,
    [v],
  );
  return b ?? null;
}

/** Edie asked for texts as well as e-mails: every new booking is texted to the groomer (works once Twilio is set up). */
export async function smsNewBooking(b: BookingRow, by?: number) {
  if (by === b.staff_id) return;
  const [st] = await q<{ phone: string }>("select phone from staff where id = $1", [b.staff_id]);
  if (st?.phone) await sendSms(st.phone, `${business.name}: new booking ${fmtWhen(new Date(b.start_at))} - ${b.service_name}, ${b.customer_name}, ${b.phone}`);
}

/** Day a booking falls on, in Irish time. */
export const bookingDay = (b: { start_at: Date }) => local(new Date(b.start_at)).day;
