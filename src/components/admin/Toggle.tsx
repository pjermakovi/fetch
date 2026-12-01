"use client";
import { useState } from "react";
import BookingForm from "./BookingForm";
import { btn, btnGhost } from "./ui";

type Props = Omit<React.ComponentProps<typeof BookingForm>, "onDone"> & { label: string; primary?: boolean };

/** A button that opens the booking form in place and closes it after saving. */
export default function BookingToggle({ label, primary, ...form }: Props) {
  const [open, setOpen] = useState(false);
  return (
    <div className={open ? "w-full" : ""}>
      <button type="button" onClick={() => setOpen(!open)} className={primary && !open ? btn : btnGhost}>
        {open ? "Close" : label}
      </button>
      {open && (
        <div className="mt-4 rounded-3xl border border-black/10 bg-white p-4 sm:p-5">
          <BookingForm {...form} onDone={() => setOpen(false)} />
        </div>
      )}
    </div>
  );
}
