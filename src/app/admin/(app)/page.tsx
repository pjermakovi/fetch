import Link from "next/link";
import MonthPicker from "@/components/admin/MonthPicker";
import MonthView, { monthName } from "@/components/admin/MonthView";
import BookingToggle from "@/components/admin/Toggle";
import { Card, Submit, btnGhost } from "@/components/admin/ui";
import { requireStaff } from "@/lib/auth";
import { db, q } from "@/lib/db";
import { workHours } from "@/lib/booking";
import { addDays, fmtDay, hhmm, isDay, local, today, toUtc } from "@/lib/time";
import { cancelBooking } from "../actions";

const COLORS = ["#5a2d82", "#c2410c", "#0f766e", "#1d4ed8", "#be185d", "#4d7c0f"];

type B = { id: number; staff_id: number; service_id: number | null; service_name: string; start_at: Date; end_at: Date; customer_name: string; phone: string; email: string; pet: string; notes: string; source: string; status: string };

export default async function Calendar({ searchParams }: { searchParams: Promise<{ d?: string; s?: string; v?: string }> }) {
  const me = await requireStaff();
  const sp = await searchParams;
  const day = isDay(sp.d) ? sp.d : today();
  const staff = await q<{ id: number; name: string; bookable: boolean }>("select id, name, bookable from staff where active order by sort, id");
  const groomers = staff.filter((s) => s.bookable);
  const filter = sp.s ?? (me.role === "staff" && me.bookable ? String(me.id) : "all");
  const ids = filter === "all" ? groomers.map((s) => s.id) : [Number(filter)];
  const color = (id: number) => COLORS[Math.max(0, groomers.findIndex((s) => s.id === id)) % COLORS.length];
  const name = (id: number) => staff.find((s) => s.id === id)?.name ?? "?";

  const weekStart = addDays(day, -((new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7));
  const [rows, counts, services] = await Promise.all([
    q<B>(
      "select * from bookings where start_at >= $1::timestamptz and start_at < $2::timestamptz and staff_id = any($3::int[]) order by status, start_at",
      [toUtc(day, 0).toISOString(), toUtc(addDays(day, 1), 0).toISOString(), `{${ids.join(",")}}`],
    ),
    q<{ start_at: Date }>(
      "select start_at from bookings where status = 'booked' and start_at >= $1::timestamptz and start_at < $2::timestamptz and staff_id = any($3::int[])",
      // a wide range, so the month calendar can show visits per day too
      [toUtc(addDays(weekStart, -62), 0).toISOString(), toUtc(addDays(weekStart, 100), 0).toISOString(), `{${ids.join(",")}}`],
    ),
    q<{ id: number; name: string; category: string; duration_min: number }>("select id, name, '' as category, duration_min from services where active order by sort, id"),
  ]);
  const perDay = new Map<string, number>();
  for (const r of counts) perDay.set(local(new Date(r.start_at)).day, (perDay.get(local(new Date(r.start_at)).day) ?? 0) + 1);
  const link = (d: string, s = filter, v = "") => `/admin?d=${d}&s=${s}${v ? `&v=${v}` : ""}`;
  const month = sp.v === "m";
  const toggle = (
    <div className="flex rounded-full bg-white p-1 text-sm font-medium">
      <Link href={link(day)} className={`rounded-full px-4 py-1.5 ${month ? "text-ink/60" : "bg-ink text-white"}`}>Day</Link>
      <Link href={link(day, filter, "m")} className={`rounded-full px-4 py-1.5 ${month ? "bg-ink text-white" : "text-ink/60"}`}>Month</Link>
    </div>
  );
  const chips = groomers.length > 1 && (
    <div className="flex flex-wrap gap-2">
      {[{ id: "all", name: "All" }, ...groomers.map((s) => ({ id: String(s.id), name: s.name }))].map((s) => (
        <Link key={s.id} href={link(day, s.id, month ? "m" : "")} className={`rounded-full px-3.5 py-1.5 text-sm font-medium ${filter === s.id ? "bg-accent text-white" : "bg-white text-ink/70"}`}>
          {s.id !== "all" && <span className="mr-1.5 inline-block h-2 w-2 rounded-full" style={{ background: filter === s.id ? "#fff" : color(Number(s.id)) }} />}
          {s.name}
        </Link>
      ))}
    </div>
  );
  const back = link(day);
  const t = (d: Date) => hhmm(local(new Date(d)).min);
  const formProps = { services, staff: groomers.map(({ id, name }) => ({ id, name })), me: me.id };

  if (month) {
    const ym = day.slice(0, 7), first = `${ym}-01`;
    const from = addDays(first, -7), to = addDays(first, 42);
    const list = await q<{ staff_id: number; start_at: Date; service_name: string; customer_name: string }>(
      "select staff_id, start_at, service_name, customer_name from bookings where status = 'booked' and start_at >= $1::timestamptz and start_at < $2::timestamptz and staff_id = any($3::int[])",
      [toUtc(from, 0).toISOString(), toUtc(to, 0).toISOString(), `{${ids.join(",")}}`],
    );
    // who works which day – shown even on days without visits (the owner checks this when a client calls)
    const hours = await workHours(await db(), ids, from, to);
    const sh = (m: number) => (m % 60 ? `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}` : String(m / 60));
    const shifts: { day: string; who: string; color: string; hours: string }[] = [];
    for (let d = from; d < to; d = addDays(d, 1))
      for (const id of ids) {
        const iv = hours.get(`${id}|${d}`) ?? [];
        if (iv.length) shifts.push({ day: d, who: name(id).slice(0, 1), color: color(id), hours: iv.map(([a, z]) => `${sh(a)}–${sh(z)}`).join(",") });
      }
    const items = list.map((b) => ({ day: local(new Date(b.start_at)).day, time: t(b.start_at), who: name(b.staff_id).slice(0, 1), color: color(b.staff_id), service: b.service_name, customer: b.customer_name }));
    const shift = (k: number) => {
      const [y, m] = ym.split("-").map(Number);
      const d = new Date(Date.UTC(y, m - 1 + k, 1));
      return link(d.toISOString().slice(0, 10), filter, "m");
    };
    return (
      <div className="grid gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Link href={shift(-1)} className={btnGhost} aria-label="Previous month">‹</Link>
            <h1 className="min-w-[150px] text-center font-sans text-2xl font-semibold">{monthName(ym)}</h1>
            <Link href={shift(1)} className={btnGhost} aria-label="Next month">›</Link>
          </div>
          <div className="flex flex-wrap items-center gap-2">{toggle}<BookingToggle label="+ New booking" primary {...formProps} /></div>
        </div>
        {chips}
        <MonthView month={ym} items={items} shifts={shifts} today={today()} dayLink={(d) => link(d)} />
      </div>
    );
  }

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-sans text-2xl font-semibold first-letter:uppercase">{fmtDay(day)}</h1>
          {day !== today() && <Link href={link(today())} className="text-sm font-medium text-accent">← Today</Link>}
        </div>
        <div className="flex flex-wrap items-center gap-2">{toggle}<BookingToggle label="+ New booking" primary {...formProps} /></div>
      </div>

      {/* week strip */}
      <div className="grid grid-cols-[auto_1fr_auto_auto] items-center gap-2">
        <Link href={link(addDays(weekStart, -7))} className={btnGhost} aria-label="Previous week">‹</Link>
        <div className="grid grid-cols-7 gap-1.5">
          {Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)).map((d) => (
            <Link key={d} href={link(d)} className={`rounded-2xl py-2 text-center transition ${d === day ? "bg-ink text-white" : "bg-white hover:bg-black/5"}`}>
              <span className="block text-[11px] uppercase opacity-60">{["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][i(d, weekStart)]}</span>
              <span className="block text-lg font-semibold leading-tight">{Number(d.slice(8))}</span>
              <span className={`block text-[11px] ${perDay.get(d) ? "" : "opacity-0"}`}>{perDay.get(d) ?? 0} bkg</span>
            </Link>
          ))}
        </div>
        <Link href={link(addDays(weekStart, 7))} className={btnGhost} aria-label="Next week">›</Link>
        <MonthPicker day={day} today={today()} filter={filter} marks={Object.fromEntries(perDay)} />
      </div>

      {chips}

      {rows.length === 0 && <Card><p className="py-6 text-center text-ink/50">No bookings this day.</p></Card>}

      <div className="grid gap-3">
        {rows.map((b) => {
          const off = b.status !== "booked";
          return (
            <Card key={b.id} className={off ? "opacity-50" : ""}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex gap-4">
                  <div className="w-1.5 shrink-0 self-stretch rounded-full" style={{ background: color(b.staff_id) }} />
                  <div>
                    <p className={`text-xl font-semibold tabular-nums ${off ? "line-through" : ""}`}>{t(b.start_at)}–{t(b.end_at)}</p>
                    <p className="font-medium">{b.service_name}</p>
                    <p className="mt-2">
                      {b.customer_name}
                      {b.phone && <> · <a href={`tel:${b.phone.replace(/\s/g, "")}`} className="font-medium text-accent">{b.phone}</a></>}
                    </p>
                    {b.email && <p className="text-sm text-ink/60">{b.email}</p>}
                    {b.pet && <p className="text-sm text-ink/60">🐾 {b.pet}</p>}
                    {b.notes && <p className="mt-1 text-sm text-ink/60">„{b.notes}“</p>}
                    <p className="mt-2 text-xs text-ink/45">
                      {name(b.staff_id)} · {b.source === "web" ? "booked online" : "added by staff"}
                      {off && " · CANCELLED"}
                    </p>
                  </div>
                </div>
                {!off && (
                  <div className="flex flex-wrap items-start gap-2">
                    <BookingToggle
                      label="Change"
                      {...formProps}
                      existing={{ id: b.id, service_id: b.service_id, staff_id: b.staff_id, day, time: t(b.start_at), duration: Math.round((new Date(b.end_at).getTime() - new Date(b.start_at).getTime()) / 60000), customer_name: b.customer_name, phone: b.phone, email: b.email, pet: b.pet, notes: b.notes }}
                    />
                    <form action={cancelBooking} className="flex items-center gap-2">
                      <input type="hidden" name="id" value={b.id} />
                      <input type="hidden" name="back" value={back} />
                      <input type="hidden" name="notify" value="on" />
                      <Submit className={btnGhost} confirm="Cancel this booking? The client gets an email (if they left one).">Cancel</Submit>
                    </form>
                  </div>
                )}
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

const i = (d: string, start: string) => Math.round((Date.parse(d) - Date.parse(start)) / 86400000);
