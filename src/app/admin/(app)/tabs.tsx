"use client";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

export default function Tabs({ tabs }: { tabs: [string, string][] }) {
  const path = usePathname();
  return (
    <>
      <nav className="no-scrollbar mx-auto flex max-w-6xl gap-1 overflow-x-auto px-3 pb-2">
        {tabs.map(([href, label]) => {
          const on = href === "/admin" ? path === "/admin" : path.startsWith(href);
          return (
            <Link key={href} href={href} className={`shrink-0 rounded-full px-3.5 py-1.5 text-[14px] font-medium transition ${on ? "bg-ink text-white" : "text-ink/60 hover:bg-black/5"}`}>
              {label}
            </Link>
          );
        })}
      </nav>
      <Flash />
    </>
  );
}

/** Shows ?ok= / ?err= from server actions for a few seconds. */
function Flash() {
  const sp = useSearchParams();
  const ok = sp.get("ok"), err = sp.get("err");
  const [shown, setShown] = useState<string | null>(null);
  useEffect(() => {
    if (!ok && !err) return;
    setShown(ok || err);
    const t = setTimeout(() => setShown(null), 3500);
    return () => clearTimeout(t);
  }, [ok, err]);
  if (!shown) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-5 z-50 flex justify-center px-4">
      <p className={`rounded-full px-5 py-3 text-sm font-semibold text-white shadow-lg ${err ? "bg-red-600" : "bg-ink"}`}>{err ? `⚠ ${shown}` : `✓ ${shown}`}</p>
    </div>
  );
}
