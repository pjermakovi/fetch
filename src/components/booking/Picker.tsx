"use client";
import { useEffect, useState } from "react";
import { business } from "@/config/business";
import { t } from "@/lib/i18n";
import MonthCalendar from "./MonthCalendar";

type Day = { day: string; n: number };
type Slot = { t: string; staff: number[] };

/** Loads free days and times for a service + groomer ("any" = whoever is free). */
export function useSlots(service: number | null, staff: string, keep?: { day?: string }, all = false, dur = 0) {
  const extra = all ? `&all=1${dur ? `&dur=${dur}` : ""}` : "";
  const [days, setDays] = useState<Day[] | null>(null);
  const [day, setDay] = useState<string | null>(keep?.day ?? null);
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!service) return;
    let off = false;
    setDays(null);
    fetch(`/api/slots?service=${service}&staff=${staff}${extra}`)
      .then((r) => r.json())
      .then((j: { days?: Day[] }) => {
        if (off) return;
        const d = j.days ?? [];
        setDays(d);
        setDay((cur) => (cur && d.some((x) => x.day === cur && x.n) ? cur : d.find((x) => x.n)?.day ?? null));
      })
      .catch(() => !off && setDays([]));
    return () => {
      off = true;
    };
  }, [service, staff, tick, extra]);

  useEffect(() => {
    if (!service || !day) return setSlots(null);
    let off = false;
    setSlots(null);
    fetch(`/api/slots?service=${service}&staff=${staff}&day=${day}&days=1${extra}`)
      .then((r) => r.json())
      .then((j: { slots?: Slot[] }) => !off && setSlots(j.slots ?? []))
      .catch(() => !off && setSlots([]));
    return () => {
      off = true;
    };
  }, [service, staff, day, tick, extra]);

  return { days, day, setDay, slots, reload: () => setTick((t) => t + 1) };
}

const WD = { lt: ["Sk", "Pr", "An", "Tr", "Kt", "Pn", "Št"], en: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] };
const MON = {
  lt: ["sau", "vas", "kov", "bal", "geg", "bir", "lie", "rgp", "rgs", "spa", "lap", "gru"],
  en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
};

/** A week row (no sideways scrolling) and, as the last tile, a month calendar for days further ahead. */
/** `any`: staff may pick days without free times too (closed days, full days) to enter a visit by hand. */
export function DayStrip({ days, value, onChange, dark = false, any = false }: { days: Day[] | null; value: string | null; onChange: (d: string) => void; dark?: boolean; any?: boolean }) {
  const [open, setOpen] = useState(false);
  if (!days) return <div className={`h-[74px] animate-pulse rounded-2xl ${dark ? "bg-white/10" : "bg-black/5"}`} />;
  if (!any && !days.some((d) => d.n)) return <p className="rounded-2xl bg-black/5 px-4 py-5 text-sm">{t("pick.none")}</p>;
  const free = new Set(days.filter((d) => d.n || any).map((d) => d.day));
  // the six days shown: the group of six that holds the chosen day
  const at = Math.max(0, days.findIndex((d) => d.day === value));
  const row = days.slice(Math.floor(at / 6) * 6, Math.floor(at / 6) * 6 + 6);
  const tile = "flex min-w-0 flex-col items-center rounded-2xl border py-2.5 transition";
  return (
    <div className="grid gap-3">
      <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
        {row.map(({ day, n }) => {
          const d = new Date(`${day}T12:00:00Z`);
          const on = value === day;
          return (
            <button
              key={day}
              type="button"
              disabled={!n && !any}
              onClick={() => (onChange(day), setOpen(false))}
              className={`${tile} ${on ? "border-accent bg-accent text-white" : "border-black/10 bg-white hover:border-accent/60"} ${!n && !on ? "opacity-40" : ""} disabled:cursor-not-allowed disabled:opacity-30`}
            >
              <span className="text-[11px] uppercase tracking-wide opacity-70">{WD[business.lang][d.getUTCDay()]}</span>
              <span className="text-xl font-semibold leading-tight">{d.getUTCDate()}</span>
              <span className="text-[11px] opacity-70">{MON[business.lang][d.getUTCMonth()]}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-label={t("pick.calendar")}
          className={`${tile} ${open ? "border-accent bg-[#efe6fb] text-accent" : "border-accent/30 bg-[#faf7fe] text-accent hover:border-accent"}`}
        >
          <svg viewBox="0 0 24 24" className="mt-1 h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden><rect x="3.5" y="5" width="17" height="15" rx="3" /><path d="M3.5 10h17M8 3v4M16 3v4" /></svg>
          <span className="mt-1 hidden text-[11px] font-semibold sm:block">{t("pick.more")}</span>
        </button>
      </div>
      {open && (
        <MonthCalendar
          value={value}
          today={days[0].day}
          can={(d) => free.has(d)}
          onPick={(d) => (onChange(d), setOpen(false))}
        />
      )}
    </div>
  );
}

export function TimeGrid({ slots, value, onChange }: { slots: Slot[] | null; value: string | null; onChange: (t: string) => void }) {
  if (!slots) return <div className="h-24 animate-pulse rounded-2xl bg-black/5" />;
  if (!slots.length) return <p className="text-sm text-ink/60">{t("pick.dayFull")}</p>;
  return (
    <div className="grid grid-cols-4 gap-2 sm:grid-cols-5">
      {slots.map((s) => (
        <button
          key={s.t}
          type="button"
          onClick={() => onChange(s.t)}
          className={`rounded-xl border py-2.5 text-[15px] font-medium tabular-nums transition ${
            value === s.t ? "border-accent bg-accent text-white" : "border-black/10 bg-white hover:border-accent/60"
          }`}
        >
          {s.t}
        </button>
      ))}
    </div>
  );
}
