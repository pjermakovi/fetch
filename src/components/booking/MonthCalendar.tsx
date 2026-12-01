"use client";
import { useState } from "react";
import { business } from "@/config/business";

const MONTHS = {
  lt: ["Sausis", "Vasaris", "Kovas", "Balandis", "Gegužė", "Birželis", "Liepa", "Rugpjūtis", "Rugsėjis", "Spalis", "Lapkritis", "Gruodis"],
  en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
};
const WD = { lt: ["Pr", "An", "Tr", "Kt", "Pn", "Št", "Sk"], en: ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"] };

const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;

/**
 * A month at a glance: pick any day without scrolling through a long strip.
 * `can(day)` – may the day be picked; `marks[day]` – a small number under the date (e.g. visits that day).
 */
export default function MonthCalendar({ value, onPick, can = () => true, marks, today }: {
  value: string | null;
  onPick: (day: string) => void;
  can?: (day: string) => boolean;
  marks?: Record<string, number>;
  today: string;
}) {
  const start = value ?? today;
  const [ym, setYm] = useState<[number, number]>([Number(start.slice(0, 4)), Number(start.slice(5, 7)) - 1]);
  const [y, m] = ym;
  const lang = business.lang;
  const first = new Date(Date.UTC(y, m, 1));
  const lead = (first.getUTCDay() + 6) % 7; // Monday first
  const count = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const shift = (k: number) => setYm(([yy, mm]) => [yy + Math.floor((mm + k) / 12), (((mm + k) % 12) + 12) % 12]);
  const nav = "grid h-9 w-9 place-items-center rounded-full text-lg text-ink/70 transition hover:bg-[#efe6fb] hover:text-[#5a2d82]";

  return (
    <div className="mx-auto w-full max-w-[360px] rounded-[22px] border border-[#5a2d82]/15 bg-[#faf7fe] p-3 sm:p-4">
      <div className="mb-2 flex items-center justify-between">
        <button type="button" onClick={() => shift(-1)} className={nav} aria-label="Previous month">‹</button>
        <p className="font-bold text-[#2a1442]">{MONTHS[lang][m]} {y}</p>
        <button type="button" onClick={() => shift(1)} className={nav} aria-label="Next month">›</button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center">
        {WD[lang].map((w) => (
          <span key={w} className="pb-1 text-[11px] font-semibold uppercase tracking-wide text-[#5a2d82]/60">{w}</span>
        ))}
        {Array.from({ length: lead }, (_, i) => <span key={`x${i}`} />)}
        {Array.from({ length: count }, (_, i) => {
          const day = ymd(y, m, i + 1);
          const on = day === value;
          const ok = can(day);
          const mark = marks?.[day];
          return (
            <button
              key={day}
              type="button"
              disabled={!ok}
              onClick={() => onPick(day)}
              className={`relative flex aspect-square flex-col items-center justify-center rounded-xl text-[15px] font-semibold transition ${
                on ? "bg-[#5a2d82] text-white shadow-md" : ok ? "bg-white text-ink hover:bg-[#efe6fb] hover:text-[#5a2d82]" : "text-ink/25"
              } ${day === today && !on ? "ring-2 ring-[#5a2d82]/40" : ""}`}
            >
              {i + 1}
              {mark ? <span className={`text-[10px] font-medium leading-none ${on ? "text-white/80" : "text-[#5a2d82]"}`}>{mark}</span> : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}
