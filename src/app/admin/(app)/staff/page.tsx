import { Card, Label, Submit, input } from "@/components/admin/ui";
import { requireOwner } from "@/lib/auth";
import { q } from "@/lib/db";
import { saveStaff, saveStaffOff } from "../../actions";

type S = { id: number; name: string; email: string; phone: string; role: string; bookable: boolean; active: boolean; sort: number; password_hash: string };

function Fields({ s, self }: { s?: S; self?: boolean }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Label text="Name *"><input name="name" required defaultValue={s?.name} className={input} /></Label>
      <Label text="Email *"><input name="email" type="email" required defaultValue={s?.email} className={input} /></Label>
      <Label text="Mobile (texts about new bookings)"><input name="phone" type="tel" defaultValue={s?.phone} placeholder="+353…" className={input} /></Label>
      <Label text={s ? "New password" : "Password * (at least 8 characters)"}>
        <input name="password" type="text" minLength={8} autoComplete="off" required={!s} className={input} />
      </Label>
      <Label text="Access">
        <select name="role" defaultValue={s?.role ?? "staff"} disabled={self} className={input}>
          <option value="staff">Groomer – sees the calendar, can add bookings</option>
          <option value="owner">Owner – can change everything</option>
        </select>
      </Label>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm sm:col-span-2">
        <label className="flex items-center gap-2"><input type="checkbox" name="bookable" defaultChecked={s?.bookable ?? true} className="h-4 w-4 accent-[var(--accent)]" /> Takes bookings</label>
        {!self && <label className="flex items-center gap-2"><input type="checkbox" name="active" defaultChecked={s?.active ?? true} className="h-4 w-4 accent-[var(--accent)]" /> Active</label>}
        <label className="flex items-center gap-2">Order <input name="sort" type="number" defaultValue={s?.sort ?? 0} className={`${input} w-20 py-1.5`} /></label>
      </div>
    </div>
  );
}

export default async function StaffPage() {
  const me = await requireOwner();
  const [list, services, offRows] = await Promise.all([
    q<S>("select * from staff order by active desc, sort, id"),
    q<{ id: number; name: string }>("select id, name from services where active order by sort, id"),
    q<{ staff_id: number; service_id: number }>("select staff_id, service_id from staff_service_off"),
  ]);
  const back = "/admin/staff";
  const many = list.filter((s) => s.active && s.bookable).length > 1;
  return (
    <div className="grid gap-5">
      <div>
        <h1 className="font-sans text-2xl font-semibold">Team</h1>
        <p className="mt-1 text-sm text-ink/60">Everyone logs in with their own email and password. When you hire a groomer, add them here and clients can choose who to book with.</p>
      </div>
      {list.map((s) => (
        <Card key={s.id} className={s.active ? "" : "opacity-60"}>
          <details>
            <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2">
              <span className="text-lg font-semibold">{s.name} {s.id === me.id && <span className="text-sm font-normal text-ink/50">(you)</span>}</span>
              <span className="text-sm text-ink/60">
                {s.role === "owner" ? "Owner" : "Groomer"}
                {s.bookable && " · takes bookings"}
                {!s.active && " · off"}
              </span>
            </summary>
            <form action={saveStaff} className="mt-4 grid gap-4">
              <input type="hidden" name="id" value={s.id} />
              <input type="hidden" name="back" value={back} />
              <Fields s={s} self={s.id === me.id} />
              <div><Submit /></div>
            </form>
          </details>
          {many && s.bookable && s.active && (
            <details className="mt-3 border-t border-black/5 pt-3">
              <summary className="cursor-pointer list-none text-sm font-medium text-accent">
                Services {s.name} doesn&apos;t do ({offRows.filter((o) => o.staff_id === s.id).length}) ›
              </summary>
              <form action={saveStaffOff} className="mt-3 grid gap-3">
                <input type="hidden" name="id" value={s.id} />
                <input type="hidden" name="back" value={back} />
                <div className="grid gap-x-4 gap-y-1.5 sm:grid-cols-2">
                  {services.map((v) => (
                    <label key={v.id} className="flex items-center gap-2 text-[15px]">
                      <input type="checkbox" name="off" value={v.id} defaultChecked={offRows.some((o) => o.staff_id === s.id && o.service_id === v.id)} className="h-4 w-4 accent-[var(--accent)]" />
                      {v.name}
                    </label>
                  ))}
                </div>
                <div><Submit /></div>
              </form>
            </details>
          )}
        </Card>
      ))}
      <Card title="+ Add a groomer">
        <form action={saveStaff} className="grid gap-4">
          <input type="hidden" name="back" value={back} />
          <Fields />
          <div><Submit>Add</Submit></div>
        </form>
      </Card>
    </div>
  );
}
