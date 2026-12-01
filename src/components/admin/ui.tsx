"use client";
import { useFormStatus } from "react-dom";

export const input =
  "w-full min-w-0 rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-[16px] outline-none transition focus:border-accent focus:ring-4 focus:ring-[color:var(--accent)]/15";
export const btn = "inline-flex items-center justify-center rounded-full bg-accent px-5 py-2.5 text-[15px] font-semibold text-white transition hover:opacity-90 disabled:opacity-50";
export const btnGhost = "inline-flex items-center justify-center rounded-full border border-black/15 px-4 py-2 text-[14px] font-medium transition hover:border-black/40";

export function Submit({ children = "Save", className = btn, confirm }: { children?: React.ReactNode; className?: string; confirm?: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      disabled={pending}
      className={className}
      onClick={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
    >
      {pending ? "Saugoma…" : children}
    </button>
  );
}

export function Card({ title, children, className = "" }: { title?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={`rounded-3xl bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,.04)] sm:p-6 ${className}`}>
      {title && <h2 className="mb-4 font-sans text-lg font-semibold tracking-tight">{title}</h2>}
      {children}
    </section>
  );
}

export function Label({ text, children, className = "" }: { text: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={`grid gap-1.5 text-[13px] font-medium text-ink/70 ${className}`}>
      {text}
      {children}
    </label>
  );
}
