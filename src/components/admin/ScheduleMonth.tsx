import Link from "next/link";
import { monthName } from "./MonthView";

export type Shift = { day: string; who: string; color: string; hours: string; short: string; changed: boolean };

const WD = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const Cell = ({ href, className, children }: { href?: string; className: string; children: React.ReactNode }) =>
  href ? <Link href={href} scroll={false} className={className}>{children}</Link> : <div className={className}>{children}</div>;

/** Who works which day, month at a glance – a coloured mark per groomer, like the visits in the calendar. */
/** `dayLink`: clicking a day opens its hours for editing. */
export default function ScheduleMonth({ month, shifts, today, monthLink, dayLink, picked }: { month: string; shifts: Shift[]; today: string; monthLink: (m: string) => string; dayLink?: (d: string) => string; picked?: string }) {
  const [y, m] = month.split("-").map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1));
  const lead = (first.getUTCDay() + 6) % 7;
  const start = first.getTime() - lead * 86400000;
  const weeks = Math.ceil((lead + new Date(Date.UTC(y, m, 0)).getUTCDate()) / 7);
  const days = Array.from({ length: weeks * 7 }, (_, i) => new Date(start + i * 86400000).toISOString().slice(0, 10));
  const shift = (k: number) => new Date(Date.UTC(y, m - 1 + k, 1)).toISOString().slice(0, 7);
  const nav = "grid h-9 w-9 place-items-center rounded-full border border-black/10 bg-white text-lg hover:border-black/30";

  return (
    <div className="overflow-hidden rounded-3xl bg-white shadow-[0_1px_2px_rgba(0,0,0,.04)]">
      <div className="flex items-center justify-between gap-2 px-4 py-3">
        <Link href={monthLink(shift(-1))} className={nav} aria-label="Previous month">‹</Link>
        <p className="font-sans text-lg font-semibold">{monthName(month)}</p>
        <Link href={monthLink(shift(1))} className={nav} aria-label="Next month">›</Link>
      </div>
      <div className="grid grid-cols-7 border-y border-black/5 bg-[#faf7fe]">
        {WD.map((w) => <span key={w} className="py-2 text-center text-[11px] font-semibold uppercase tracking-wide text-[#5a2d82]/60">{w}</span>)}
      </div>
      <div className="grid grid-cols-7">
        {days.map((d, i) => {
          const list = shifts.filter((s) => s.day === d);
          const inMonth = Number(d.slice(5, 7)) === m;
          return (
            <Cell key={d} href={dayLink?.(d)} className={`flex min-h-[78px] min-w-0 flex-col gap-0.5 border-black/5 p-1 sm:min-h-[96px] sm:p-1.5 ${i % 7 ? "border-l" : ""} ${i >= 7 ? "border-t" : ""} ${inMonth ? "" : "bg-black/[0.02] opacity-50"} ${dayLink ? "transition hover:bg-[#faf7fe]" : ""} ${picked === d ? "bg-[#efe6fb] ring-2 ring-inset ring-accent" : ""}`}>
              <span className={`mb-0.5 grid h-6 w-6 place-items-center self-center rounded-full text-[12px] font-semibold sm:self-start ${d === today ? "bg-accent text-white" : "text-ink/70"}`}>{Number(d.slice(8))}</span>
              {list.map((s) => (
                <span
                  key={s.who}
                  title={`${s.who}: ${s.hours}${s.changed ? " (changed)" : ""}`}
                  className={`truncate rounded-md px-0.5 py-[1px] text-center text-[9px] tracking-tight sm:px-1 sm:text-left sm:tracking-normal font-semibold leading-[1.35] text-white sm:text-[11px] ${s.changed ? "ring-2 ring-inset ring-white/60" : ""}`}
                  style={{ background: s.color }}
                >
                  {/* phone: short hours ("9:30–17"), the colour says who; computer: letter + full hours */}
                  <span className="block leading-[1.15] sm:hidden">
                    {s.short.split(",").map((r, k) => {
                      const [from, to] = r.split("–");
                      return <span key={k} className="block">{from}<br />{to}</span>;
                    })}
                  </span>
                  <span className="hidden sm:inline">{s.who} {s.hours}</span>
                </span>
              ))}
            </Cell>
          );
        })}
      </div>
    </div>
  );
}
