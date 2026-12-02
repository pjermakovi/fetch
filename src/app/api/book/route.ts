import { NextResponse } from "next/server";
import { BookingError, mailBooked, saveBooking, smsNewBooking } from "@/lib/booking";
import { getSetting, q, SIZES, type Addon, type Prices } from "@/lib/db";
import { fmtWhen, isDay, toMin } from "@/lib/time";
import { notify } from "@/lib/push";

export const dynamic = "force-dynamic";

const str = (v: unknown, max = 300) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** A booking from the website: service + dog size + spa add-ons, confirmed straight away. */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  if (str(b.website)) return NextResponse.json({ ok: true }); // bot trap
  const min = toMin(str(b.time));
  const name = str(b.name, 120), phone = str(b.phone, 40), email = str(b.email, 160);
  if (!isDay(b.day) || min == null || !name || phone.replace(/\D/g, "").length < 6)
    return NextResponse.json({ error: "Please add your name and mobile number and choose a time." }, { status: 400 });
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return NextResponse.json({ error: "Please check your email address." }, { status: 400 });

  const [svc] = await q<{ id: number; prices: Prices }>("select id, prices from services where id = $1 and active", [Number(b.serviceId)]);
  if (!svc) return NextResponse.json({ error: "Service not found." }, { status: 400 });
  const size = SIZES.find(([k]) => k === b.size) ?? SIZES[0];
  const all = (await getSetting<Addon[]>("addons")) ?? [];
  const picked = Array.isArray(b.addons) ? all.filter((a) => (b.addons as unknown[]).includes(a.id)) : [];
  const extra = picked.reduce((s, a) => s + a.p, 0);
  const notes = [
    `Size: ${size[1]}`,
    `Price: ${svc.prices[size[0]] ?? "?"}${extra ? ` + €${extra} add-ons` : ""}`,
    picked.length ? `Add-ons: ${picked.map((a) => a.name).join(", ")}` : "",
    str(b.notes, 500),
  ].filter(Boolean).join(" · ");

  try {
    const row = await saveBooking({ serviceId: svc.id, staffId: b.staffId && b.staffId !== "any" ? Number(b.staffId) : null, day: b.day, min, name, phone, email, pet: str(b.pet), notes, lang: "en" }, { source: "web" });
    await mailBooked(row);
    await smsNewBooking(row);
    await notify(`${row.service_name} · ${fmtWhen(new Date(row.start_at))} · ${row.customer_name}`);
    return NextResponse.json({ ok: true, when: fmtWhen(new Date(row.start_at)), staff: row.staff_name, service: row.service_name, emailed: Boolean(email) });
  } catch (e) {
    if (e instanceof BookingError) return NextResponse.json({ error: e.message }, { status: 409 });
    console.error(e);
    return NextResponse.json({ error: "Booking failed. Please try again or give us a call." }, { status: 500 });
  }
}
