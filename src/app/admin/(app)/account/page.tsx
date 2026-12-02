import { Card, Label, Submit, input } from "@/components/admin/ui";
import { requireStaff } from "@/lib/auth";
import { mailConfigured } from "@/lib/mail";
import { changePassword } from "../../actions";
import PushToggle from "@/components/admin/PushToggle";

export default async function Account() {
  const me = await requireStaff();
  return (
    <div className="grid max-w-xl gap-5">
      <h1 className="font-sans text-2xl font-semibold">Account</h1>
      <Card>
        <p className="text-lg font-semibold">{me.name}</p>
        <p className="text-ink/60">{me.email}</p>
        <p className="mt-1 text-sm text-ink/50">{me.role === "owner" ? "Owner" : "Groomer"}</p>
        {me.role === "owner" && !mailConfigured() && (
          <p className="mt-4 rounded-2xl bg-amber-50 p-3 text-sm text-amber-900">Emails are not being sent yet (email is not set up).</p>
        )}
      </Card>
      <Card title="Booking notifications">
        <PushToggle full />
      </Card>
      <Card title="Change password">
        <form action={changePassword} className="grid gap-3">
          <input type="hidden" name="back" value="/admin/account" />
          <Label text="Current password"><input name="current" type="password" required autoComplete="current-password" className={input} /></Label>
          <Label text="New password (at least 8 characters)"><input name="password" type="password" required minLength={8} autoComplete="new-password" className={input} /></Label>
          <div><Submit>Change</Submit></div>
        </form>
      </Card>
    </div>
  );
}
