import Link from "next/link";

export type MonthItem = { day: string; time: string; who: string; color: string; service: string; customer: string };

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WD = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const SHOW = 5; // visits listed in a day cell before "+N"

/** The owner's request: the whole month at a glance, like her Google Calendar – visits with the groomer's letter and colour. */
export type WorkShift = { day: string; who: string; color: string; hours: string };

export default function MonthView({ month, items, shifts = [], today, dayLink }: { month: string; items: MonthItem[]; shifts?: WorkShift[]; today: string; dayLink: (d: string) => string }) {
  const [y, m] = month.split("-").map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1));
  const lead = (first.getUTCDay() + 6) % 7;
  const start = new Date(first.getTime() - lead * 86400000);
  const weeks = Math.ceil((lead + new Date(Date.UTC(y, m, 0)).getUTCDate()) / 7);
  const days = Array.from({ length: weeks * 7 }, (_, i) => new Date(start.getTime() + i * 86400000).toISOString().slice(0, 10));
  const byDay = new Map<string, MonthItem[]>();
  for (const it of items) byDay.set(it.day, [...(byDay.get(it.day) ?? []), it]);

  return (
    <div className="overflow-hidden rounded-3xl bg-white shadow-[0_1px_2px_rgba(0,0,0,.04)]">
      <div className="grid grid-cols-7 border-b border-black/5 bg-[#faf7fe]">
        {WD.map((w) => <span key={w} className="py-2 text-center text-[11px] font-semibold uppercase tracking-wide text-[#5a2d82]/60">{w}</span>)}
      </div>
      <div className="grid grid-cols-7">
        {days.map((d, i) => {
          const list = (byDay.get(d) ?? []).sort((a, b) => a.time.localeCompare(b.time));
          const inMonth = Number(d.slice(5, 7)) === m;
          return (
            <Link
              key={d}
              href={dayLink(d)}
              className={`flex min-h-[92px] min-w-0 flex-col gap-0.5 border-black/5 p-1 transition hover:bg-[#faf7fe] sm:min-h-[118px] sm:p-1.5 ${i % 7 ? "border-l" : ""} ${i >= 7 ? "border-t" : ""} ${inMonth ? "" : "bg-black/[0.02] opacity-50"}`}
            >
              <span className={`mb-0.5 grid h-6 w-6 place-items-center self-center rounded-full text-[12px] font-semibold sm:self-start ${d === today ? "bg-accent text-white" : "text-ink/70"}`}>
                {Number(d.slice(8))}
              </span>
              {/* who works that day: outlined tags in the groomer's colour, above the visits (solid) */}
              {shifts.some((s) => s.day === d) && (
                <span className="mb-0.5 flex flex-wrap justify-center gap-0.5 sm:justify-start">
                  {shifts.filter((s) => s.day === d).map((s) => (
                    <span
                      key={s.who}
                      title={`${s.who} works ${s.hours}`}
                      className="rounded-[5px] border px-1 text-[9px] font-bold leading-[1.4] sm:text-[10px]"
                      style={{ borderColor: s.color, color: s.color, background: `${s.color}14` }}
                    >
                      {s.who}<span className="hidden lg:inline"> {s.hours}</span>
                    </span>
                  ))}
                </span>
              )}
              {list.slice(0, SHOW).map((it, k) => (
                <span
                  key={k}
                  title={`${it.who} ${it.time} ${it.service} – ${it.customer}`}
                  className="truncate rounded-md px-1 py-[1px] text-[10px] font-semibold leading-[1.35] text-white sm:text-[11px]"
                  style={{ background: it.color }}
                >
                  <span className="hidden sm:inline">{it.who}. </span>
                  {it.time}
                  <span className="hidden font-medium lg:inline"> {it.service}</span>
                </span>
              ))}
              {list.length > SHOW && <span className="px-1 text-[10px] font-semibold text-ink/50 sm:text-[11px]">+{list.length - SHOW}</span>}
            </Link>
          );
        })}
      </div>
    </div>
  );
}

export const monthName = (month: string) => `${MONTHS[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`;
