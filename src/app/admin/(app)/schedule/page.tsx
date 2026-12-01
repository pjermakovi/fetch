import Link from "next/link";
import ScheduleMonth from "@/components/admin/ScheduleMonth";
import { Card, Label, Submit, btnGhost, input } from "@/components/admin/ui";
import { staffColor } from "@/lib/colors";
import { requireStaff } from "@/lib/auth";
import { workHours } from "@/lib/booking";
import { db } from "@/lib/db";
import { addDays, fmtDay, hhmm, isDay, today } from "@/lib/time";
import { addException, deleteException } from "../../actions";

/** "9:00" → "9", "09:30" → "9:30" – fits a phone-width day cell */
const sh = (m: number) => (m % 60 ? `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}` : String(m / 60));

export default async function Schedules({ searchParams }: { searchParams: Promise<{ s?: string; m?: string; d?: string }> }) {
  const me = await requireStaff();
  const owner = me.role === "owner";
  const d = await db();
  const staff = await d.query<{ id: number; name: string }>("select id, name from staff where active and bookable order by sort, id");
  const sp = await searchParams;
  const sel = owner ? staff.find((s) => s.id === Number(sp.s)) ?? staff[0] : staff.find((s) => s.id === me.id);
  if (!sel)
    return <Card><p className="text-ink/60">{owner ? "No groomers yet. Add one in Team." : "You are not set up as a groomer."}</p></Card>;

  // month at a glance: every groomer for the owner, herself for a groomer
  const month = /^\d{4}-\d{2}$/.test(sp.m ?? "") ? sp.m! : today().slice(0, 7);
  const first = `${month}-01`, from = addDays(first, -7), to = addDays(first, 42);
  const shown = owner ? staff : staff.filter((s) => s.id === me.id);
  const hours = await workHours(d, shown.map((s) => s.id), from, to);
  const changed = await d.query<{ staff_id: number; day: string }>(
    "select staff_id, day::text as day from schedule_exception where staff_id = any($1::int[]) and day between $2::date and $3::date",
    [`{${shown.map((s) => s.id).join(",")}}`, from, to],
  );
  const order = staff.map((s) => s.id);
  const shifts = [];
  for (let day = from; day <= to; day = addDays(day, 1))
    for (const s of shown) {
      const iv = hours.get(`${s.id}|${day}`) ?? [];
      if (iv.length)
        shifts.push({ day, who: s.name.slice(0, 1), color: staffColor(order, s.id), hours: iv.map(([a, z]) => `${hhmm(a)}–${hhmm(z)}`).join(", "), short: iv.map(([a, z]) => `${sh(a)}–${sh(z)}`).join(","), changed: changed.some((c) => c.staff_id === s.id && c.day === day) });
    }
  const canEdit = owner || sel.id === me.id;
  const picked = isDay(sp.d) ? sp.d : null;
  // the days entered for this groomer in the month shown – listed under the calendar
  const entered = await d.query<{ id: number; day: string; start_min: number | null; end_min: number | null; note: string }>(
    "select id, day::text as day, start_min, end_min, note from schedule_exception where staff_id = $1 and day between $2::date and $3::date order by day, start_min",
    [sel.id, first, addDays(addDays(first, 31).slice(0, 8) + "01", -1)],
  );
  const pickedNote = entered.find((e) => e.day === picked)?.note ?? "";
  const pickedHours = picked ? (await workHours(d, [sel.id], picked, picked)).get(`${sel.id}|${picked}`) ?? [] : [];

  return (
    <div className="grid gap-5">
      <div>
        <h1 className="font-sans text-2xl font-semibold">Working days</h1>
      </div>

      {owner && staff.length > 1 && (
        <div className="flex flex-wrap gap-2">
          {staff.map((s) => (
            <Link key={s.id} href={`/admin/schedule?s=${s.id}`} className={`rounded-full px-4 py-2 text-sm font-medium ${s.id === sel.id ? "bg-accent text-white" : "bg-white text-ink/70"}`}>
              {s.name}
            </Link>
          ))}
        </div>
      )}

      {canEdit && <p className="-mb-2 text-sm text-ink/60">Tap a day to set {sel.name}&apos;s hours. Days with nothing entered are closed, and clients can&apos;t book them.</p>}
      <ScheduleMonth
        month={month}
        shifts={shifts}
        today={today()}
        picked={picked ?? undefined}
        monthLink={(m) => `/admin/schedule?s=${sel.id}&m=${m}`}
        dayLink={canEdit ? (day) => `/admin/schedule?s=${sel.id}&m=${month}&d=${day}` : undefined}
      />

      {canEdit && picked && (
        <Card title={<span className="first-letter:uppercase">{fmtDay(picked)} – {sel.name}</span>}>
          <form action={addException} className="grid gap-3">
            <input type="hidden" name="staff" value={sel.id} />
            <input type="hidden" name="from" value={picked} />
            <input type="hidden" name="back" value={`/admin/schedule?s=${sel.id}&m=${month}`} />
            <div className="flex flex-wrap gap-4 text-sm">
              <label className="flex items-center gap-2"><input type="radio" name="type" value="hours" defaultChecked={pickedHours.length > 0} className="accent-[var(--accent)]" /> Working</label>
              <label className="flex items-center gap-2"><input type="radio" name="type" value="off" defaultChecked={!pickedHours.length} className="accent-[var(--accent)]" /> Day off</label>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:max-w-md">
              <Label text="From"><input type="time" name="start" step={900} defaultValue={pickedHours[0] ? hhmm(pickedHours[0][0]) : "09:00"} className={input} /></Label>
              <Label text="To"><input type="time" name="end" step={900} defaultValue={pickedHours[0] ? hhmm(pickedHours[0][1]) : "17:00"} className={input} /></Label>
            </div>
            <Label text="Note (optional)"><input name="note" placeholder="e.g. Holiday" defaultValue={pickedNote} className={`${input} sm:max-w-md`} /></Label>
            <Label text="Copy to the same weekday until (optional)"><input type="date" name="to" min={picked} className={`${input} sm:max-w-[220px]`} /></Label>
            <input type="hidden" name="weekly" value="on" />
            <div><Submit>Save</Submit></div>
          </form>
        </Card>
      )}

      <Card title={`${sel.name}: days entered (${entered.length})`}>
        {entered.length === 0 ? (
          <p className="text-sm text-ink/50">Nothing entered this month yet – every day is closed.</p>
        ) : (
          <ul className="divide-y divide-black/5">
            {entered.map((e) => (
              <li key={e.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                <Link href={`/admin/schedule?s=${sel.id}&m=${month}&d=${e.day}`} scroll={false} className="min-w-0 hover:text-accent">
                  <span className="first-letter:uppercase">{fmtDay(e.day)}</span>:{" "}
                  <b className={e.start_min == null ? "text-ink/50" : ""}>{e.start_min == null ? "day off" : `${hhmm(e.start_min)}–${hhmm(e.end_min!)}`}</b>
                  {e.note && <span className="text-ink/50"> · {e.note}</span>}
                </Link>
                {canEdit && (
                  <form action={deleteException}>
                    <input type="hidden" name="id" value={e.id} />
                    <input type="hidden" name="back" value={`/admin/schedule?s=${sel.id}&m=${month}`} />
                    <Submit className={btnGhost}>Delete</Submit>
                  </form>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
