import { notFound, redirect } from "next/navigation";
import { Label, Submit, input } from "@/components/admin/ui";
import { q } from "@/lib/db";
import { setupOwner } from "../actions";

/** First run only: create the owner's account. Disappears once an owner exists. */
export default async function Setup({ searchParams }: { searchParams: Promise<{ err?: string; key?: string }> }) {
  const [owner] = await q("select 1 from staff where role = 'owner'");
  if (owner) redirect("/admin/login");
  const { err, key } = await searchParams;
  // only someone with the setup link (SETUP_KEY) can create the first account
  if (!process.env.SETUP_KEY || key !== process.env.SETUP_KEY) notFound();
  return (
    <main className="grid min-h-svh place-items-center px-5 py-10">
      <form action={setupOwner} className="w-full max-w-sm rounded-[28px] bg-white p-7 shadow-sm">
        <input type="hidden" name="key" value={key} />
        <h1 className="font-sans text-xl font-semibold">Create the owner account</h1>
        <p className="mt-2 text-sm text-ink/60">With this account you manage bookings, working days, prices and the team.</p>
        <div className="mt-6 grid gap-4">
          <Label text="Name"><input name="name" required className={input} /></Label>
          <Label text="Email"><input name="email" type="email" required autoComplete="username" className={input} /></Label>
          <Label text="Password (at least 8 characters)"><input name="password" type="password" required minLength={8} autoComplete="new-password" className={input} /></Label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="bookable" defaultChecked className="h-4 w-4 accent-[var(--accent)]" /> I groom too – clients can book with me</label>
          {err && <p className="text-sm font-medium text-red-600">Please check the fields (password at least 8 characters).</p>}
          <Submit>Create</Submit>
        </div>
      </form>
    </main>
  );
}
