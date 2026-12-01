"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import MonthCalendar from "../booking/MonthCalendar";

/** Calendar button next to the week strip: jump to any day, with the number of visits under each date. */
export default function MonthPicker({ day, today, filter, marks }: { day: string; today: string; filter: string; marks: Record<string, number> }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label="Month calendar"
        className={`grid h-10 w-10 place-items-center rounded-full border transition ${open ? "border-accent bg-accent text-white" : "border-accent/30 bg-white text-accent hover:border-accent"}`}
      >
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden><rect x="3.5" y="5" width="17" height="15" rx="3" /><path d="M3.5 10h17M8 3v4M16 3v4" /></svg>
      </button>
      {open && (
        <div className="col-span-full">
          <MonthCalendar value={day} today={today} marks={marks} onPick={(d) => (setOpen(false), router.push(`/admin?d=${d}&s=${filter}`))} />
        </div>
      )}
    </>
  );
}
