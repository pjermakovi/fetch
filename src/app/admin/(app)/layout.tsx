import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { logout } from "../actions";
import Tabs from "./tabs";
import PushToggle from "@/components/admin/PushToggle";

export default async function AdminApp({ children }: { children: React.ReactNode }) {
  const me = await requireStaff();
  const tabs: [string, string][] = [["/admin", "Bookings"], ["/admin/schedule", "Working days"]];
  if (me.role === "owner")
    tabs.push(["/admin/services", "Prices & services"], ["/admin/staff", "Team"]);
  tabs.push(["/admin/account", "Account"]);
  return (
    <>
      <header className="sticky top-0 z-30 border-b border-black/5 bg-white/90 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4">
          <Link href="/admin" className="flex items-center gap-2">
            <span className="flex flex-col leading-none"><b className="text-[19px] tracking-[0.14em]">FETCHING</b><small className="mt-0.5 text-[8px] tracking-[0.3em] text-ink/45">DOG GROOMING</small></span>
            <span className="hidden text-xs text-ink/40 sm:inline">admin</span>
          </Link>
          <div className="flex items-center gap-3 text-sm">
            <Link href="/" target="_blank" className="hidden text-ink/50 hover:text-ink sm:inline">Website ↗</Link>
            <span className="text-ink/60">{me.name}</span>
            <form action={logout}><button className="text-ink/50 hover:text-ink">Log out</button></form>
          </div>
        </div>
        <Tabs tabs={tabs} />
      </header>
      <div className="px-4"><PushToggle /></div>
      <main className="mx-auto max-w-6xl px-4 py-6 pb-24">{children}</main>
    </>
  );
}
