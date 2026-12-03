"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { staffBooking } from "@/app/admin/actions";
import { DayStrip, TimeGrid, useSlots } from "../booking/Picker";
import { Label, btn, input } from "./ui";

type Svc = { id: number; name: string; category: string; duration_min: number };
type Existing = { id: number; service_id: number | null; staff_id: number; day: string; time: string; duration?: number; customer_name: string; phone: string; email: string; pet: string; notes: string };

/** New booking (phone call) or moving an existing one. */
export default function BookingForm({ services, staff, me, existing, onDone }: { services: Svc[]; staff: { id: number; name: string }[]; me: number; existing?: Existing; onDone?: () => void }) {
  const router = useRouter();
  const [service, setService] = useState<number>(existing?.service_id ?? services[0]?.id ?? 0);
  const [who, setWho] = useState<number>(existing?.staff_id ?? (staff.some((s) => s.id === me) ? me : staff[0]?.id ?? 0));
  const [manual, setManual] = useState(Boolean(existing));
  const [mDay, setMDay] = useState(existing?.day ?? "");
  const [mTime, setMTime] = useState(existing?.time ?? "");
  const [time, setTime] = useState<string | null>(null);
  // one-off length in minutes ("90"); empty = the service's usual time
  const [mins, setMins] = useState(existing?.duration ? String(existing.duration) : "");
  const durMin = Math.round((Number(mins) || 0) / 5) * 5;
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const { days, day, setDay, slots } = useSlots(manual ? null : service, String(who), undefined, true, durMin);

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const get = (k: string) => String(f.get(k) ?? "");
    const d = manual ? mDay : day ?? "";
    const t = manual ? mTime : time ?? "";
    setError(null);
    start(async () => {
      const r = await staffBooking({
        id: existing?.id,
        serviceId: service,
        staffId: who,
        day: d,
        time: t,
        force: manual,
        name: get("name"),
        phone: get("phone"),
        email: get("email"),
        pet: get("pet"),
        notes: get("notes"),
        notify: f.get("notify") === "on",
        duration: durMin || undefined,
      });
      if (r.error) return setError(r.error);
      router.refresh();
      onDone?.();
    });
  };

  return (
    <form onSubmit={submit} className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Label text="Service">
          <select value={service} onChange={(e) => (setService(Number(e.target.value)), setTime(null))} className={input}>
            {services.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.duration_min} min)</option>)}
          </select>
        </Label>
        <Label text="Groomer">
          <select value={who} onChange={(e) => (setWho(Number(e.target.value)), setTime(null))} className={input}>
            {staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </Label>
      </div>

      <Label text="Length this time, minutes (empty = usual)">
        <input
          inputMode="numeric"
          value={mins}
          onChange={(e) => (setMins(e.target.value), setTime(null))}
          placeholder={`${services.find((s) => s.id === service)?.duration_min ?? 60} (e.g. 30 – nails only)`}
          className={`${input} max-w-xs`}
        />
      </Label>

      <div className="grid gap-2">
        <div className="flex items-center justify-between">
          <p className="text-[13px] font-medium text-ink/70">Time</p>
          <label className="flex items-center gap-2 text-[13px]">
            <input type="checkbox" checked={manual} onChange={(e) => setManual(e.target.checked)} className="h-4 w-4 accent-[var(--accent)]" />
            Enter time by hand
          </label>
        </div>
        {manual ? (
          <div className="grid grid-cols-2 gap-3">
            <input type="date" value={mDay} onChange={(e) => setMDay(e.target.value)} required className={input} />
            <input type="time" step={300} value={mTime} onChange={(e) => setMTime(e.target.value)} required className={input} />
            <p className="col-span-2 text-xs text-ink/50">You can also book outside working hours.</p>
          </div>
        ) : (
          <>
            <DayStrip any days={days} value={day} onChange={(d) => (setDay(d), setTime(null))} />
            {day && slots && slots.length === 0 ? (
              // closed or full day: entering existing clients must still be possible
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#faf7fe] px-4 py-3 text-sm">
                <span className="text-ink/60">No free times this day (day off or full).</span>
                <button type="button" onClick={() => (setManual(true), setMDay(day))} className="rounded-full bg-accent px-4 py-2 font-semibold text-white">Enter a time for this day</button>
              </div>
            ) : (
              day && <TimeGrid slots={slots} value={time} onChange={setTime} />
            )}
          </>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Label text="Client name *"><input name="name" required defaultValue={existing?.customer_name} className={input} /></Label>
        <Label text="Phone *"><input name="phone" type="tel" required minLength={6} defaultValue={existing?.phone} className={input} /></Label>
        <Label text="Email"><input name="email" type="email" defaultValue={existing?.email} className={input} /></Label>
        <Label text="Dog"><input name="pet" defaultValue={existing?.pet} placeholder="Name, breed" className={input} /></Label>
        <Label text="Notes" className="sm:col-span-2"><textarea name="notes" rows={2} defaultValue={existing?.notes} className={input} /></Label>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="notify" defaultChecked className="h-4 w-4 accent-[var(--accent)]" />
        Email the client a confirmation (if there is an email)
      </label>
      {error && <p className="text-sm font-medium text-red-600">{error}</p>}
      <button disabled={pending} className={btn}>{pending ? "Saving…" : existing ? "Save changes" : "Book"}</button>
    </form>
  );
}
