import { NextResponse } from "next/server";
import { availability, bookableStaff, HORIZON_DAYS, staffDurations } from "@/lib/booking";
import { db } from "@/lib/db";
import { getStaff } from "@/lib/auth";
import { addDays, hhmm, isDay, today } from "@/lib/time";

export const dynamic = "force-dynamic";

/** GET /api/slots?service=1&staff=any|2&day=2026-11-03&days=28 → free days (+ times for `day`). */
export async function GET(req: Request) {
  const u = new URL(req.url).searchParams;
  const d = await db();
  const [svc] = await d.query<{ duration_min: number }>("select duration_min from services where id = $1 and active", [Number(u.get("service"))]);
  if (!svc) return NextResponse.json({ error: "Service not found" }, { status: 404 });
  const staff = await bookableStaff(d, Number(u.get("service")));
  const ids = u.get("staff") && u.get("staff") !== "any" ? staff.filter((s) => s.id === Number(u.get("staff"))).map((s) => s.id) : staff.map((s) => s.id);
  const day = u.get("day");
  const one = isDay(day) && day >= today() && day <= addDays(today(), HORIZON_DAYS);
  const from = one ? day : today();
  const span = one ? 1 : Math.min(Number(u.get("days")) || HORIZON_DAYS, HORIZON_DAYS);
  const staffView = u.get("all") === "1" && Boolean(await getStaff());
  // staff may try a one-off duration (e.g. only a bath) – it replaces every groomer's usual time
  const dur = staffView && Number(u.get("dur")) >= 15 ? Math.min(720, Number(u.get("dur"))) : 0;
  const all = await availability(d, dur || svc.duration_min, ids, from, addDays(from, span - 1), undefined, dur ? undefined : await staffDurations(d, Number(u.get("service"))), staffView);
  return NextResponse.json({
    days: [...all.entries()].map(([day, s]) => ({ day, n: s.length })),
    slots: isDay(day) ? (all.get(day) ?? []).map((s) => ({ t: hhmm(s.t), staff: s.staff })) : undefined,
  });
}
