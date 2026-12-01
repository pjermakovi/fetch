import Link from "next/link";
import { redirect } from "next/navigation";
import { Label, Submit, input } from "@/components/admin/ui";
import { getStaff } from "@/lib/auth";
import { login } from "../actions";

export default async function Login({ searchParams }: { searchParams: Promise<{ err?: string }> }) {
  if (await getStaff()) redirect("/admin");
  const { err } = await searchParams;
  return (
    <main className="grid min-h-svh place-items-center px-5">
      <form action={login} className="w-full max-w-sm rounded-[28px] bg-white p-7 shadow-sm">
        <p className="text-center text-2xl font-extrabold tracking-[0.14em]">FETCHING</p>
        <h1 className="mt-2 text-center font-sans text-xl font-semibold">Log in</h1>
        <div className="mt-6 grid gap-4">
          <Label text="Email"><input name="email" type="email" required autoComplete="username" className={input} /></Label>
          <Label text="Password"><input name="password" type="password" required autoComplete="current-password" className={input} /></Label>
          {err && <p className="text-sm font-medium text-red-600">Wrong email or password.</p>}
          <Submit>Log in</Submit>
        </div>
        <p className="mt-5 text-center text-xs text-ink/45">Forgot your password? Ask Povilas to reset it.</p>
        <Link href="/" className="mt-3 block text-center text-xs text-ink/45 hover:text-ink">← Back to the website</Link>
      </form>
    </main>
  );
}
