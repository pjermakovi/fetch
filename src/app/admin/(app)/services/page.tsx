/* eslint-disable @next/next/no-img-element */
import { Card, Label, Submit, btnGhost, input } from "@/components/admin/ui";
import { requireOwner } from "@/lib/auth";
import { ADDONS, getSetting, q, SIZES, type Addon, type Prices } from "@/lib/db";
import { PHOTOS } from "@/site/photos";
import { deleteService, saveAddons, saveService } from "../../actions";

type S = { id: number; name: string; description: string; img: string; prices: Prices; duration_min: number; active: boolean; sort: number };

function Fields({ s }: { s?: S }) {
  const one = s ? SIZES.every(([k]) => (s.prices[k] ?? "") === (s.prices.S ?? "")) : false;
  return (
    <div className="grid gap-4">
      <div className="grid gap-3 sm:grid-cols-[1fr_160px]">
        <Label text="Name *"><input name="name" required defaultValue={s?.name} className={input} /></Label>
        <Label text="Takes about (minutes)"><input name="duration" type="number" min={10} step={5} required defaultValue={s?.duration_min ?? 60} className={input} /></Label>
      </div>
      <div>
        <p className="mb-1.5 text-[13px] font-medium text-ink/70">Price by dog size</p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {SIZES.map(([k, l]) => (
            <label key={k} className="grid gap-1 text-[12px] text-ink/55">
              {l}
              <input name={`price_${k}`} defaultValue={s?.prices[k] ?? ""} placeholder="e.g. €45–€50" className={input} />
            </label>
          ))}
        </div>
        <label className="mt-2 flex items-center gap-2 text-sm"><input type="checkbox" name="oneprice" defaultChecked={one} className="h-4 w-4 accent-[var(--accent)]" /> Same price for every size (uses the Small price)</label>
      </div>
      <Label text="Description"><textarea name="description" rows={3} defaultValue={s?.description} className={input} /></Label>
      <div>
        <p className="mb-1.5 text-[13px] font-medium text-ink/70">Photo</p>
        <div className="flex flex-wrap gap-2">
          {PHOTOS.map((p) => (
            <label key={p} className="relative cursor-pointer">
              <input type="radio" name="img" value={p} defaultChecked={(s?.img ?? PHOTOS[0]) === p} className="peer sr-only" />
              <img src={p} alt="" className="h-16 w-16 rounded-xl object-cover opacity-70 ring-accent peer-checked:opacity-100 peer-checked:ring-4" />
            </label>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
        <label className="flex items-center gap-2"><input type="checkbox" name="active" defaultChecked={s?.active ?? true} className="h-4 w-4 accent-[var(--accent)]" /> Show on the website</label>
        <label className="flex items-center gap-2">Order <input name="sort" type="number" defaultValue={s?.sort ?? 0} className={`${input} w-20 py-1.5`} /></label>
      </div>
    </div>
  );
}

export default async function Services() {
  await requireOwner();
  const [list, saved] = await Promise.all([q<S>("select * from services order by sort, id"), getSetting<Addon[]>("addons")]);
  const addons = saved ?? ADDONS;
  const back = "/admin/services";

  return (
    <div className="grid gap-5">
      <div>
        <h1 className="font-sans text-2xl font-semibold">Prices &amp; services</h1>
        <p className="mt-1 text-sm text-ink/60">Changes show on the website straight away. &quot;Takes about&quot; is how long the booking blocks in your calendar.</p>
      </div>

      {list.map((s) => (
        <Card key={s.id}>
          <details>
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3">
              <span className="flex min-w-0 items-center gap-3">
                <img src={s.img} alt="" className="h-11 w-11 shrink-0 rounded-xl object-cover" />
                <span className="min-w-0">
                  <span className={`block truncate font-semibold ${s.active ? "" : "text-ink/40 line-through"}`}>{s.name}</span>
                  <span className="block text-sm text-ink/60 tabular-nums">{s.duration_min} min · {s.prices.S === s.prices.X ? s.prices.S : `${s.prices.S} – ${s.prices.X}`}</span>
                </span>
              </span>
              <span className="shrink-0 text-sm font-medium text-accent">Edit</span>
            </summary>
            <form action={saveService} className="mt-4 grid gap-4">
              <input type="hidden" name="id" value={s.id} />
              <input type="hidden" name="back" value={back} />
              <Fields s={s} />
              <div className="flex gap-2">
                <Submit />
                <button formAction={deleteService} className={btnGhost}>Delete</button>
              </div>
            </form>
          </details>
        </Card>
      ))}

      <Card title="+ New service">
        <details>
          <summary className="cursor-pointer list-none text-sm font-medium text-accent">Add a service ›</summary>
          <form action={saveService} className="mt-4 grid gap-4">
            <input type="hidden" name="back" value={back} />
            <Fields />
            <div><Submit>Add</Submit></div>
          </form>
        </details>
      </Card>

      <Card title="Spa add-ons">
        <form action={saveAddons} className="grid gap-3">
          <input type="hidden" name="back" value={back} />
          <p className="text-sm text-ink/60">Clients can tick these when they book. The group decides where they show on the website.</p>
          {[...addons, { id: "", g: "", name: "", p: 0, desc: "" }].map((a, i) => (
            <div key={a.id || "new"} className="grid gap-2 rounded-2xl bg-black/[0.03] p-3 sm:grid-cols-[1fr_1fr_90px]">
              <input type="hidden" name="id" value={a.id} />
              <input name="name" defaultValue={a.name} placeholder={a.id ? "Name" : "+ New add-on name"} className={input} />
              <input name="g" defaultValue={a.g} placeholder="Group, e.g. Bath & coat" className={input} />
              <input name="p" inputMode="decimal" defaultValue={a.id ? a.p : ""} placeholder="€" className={input} />
              <textarea name="desc" rows={2} defaultValue={a.desc} placeholder="Description" className={`${input} sm:col-span-3`} />
              {a.id && <label className="flex items-center gap-2 text-sm text-ink/60 sm:col-span-3"><input type="checkbox" name="remove" value={i} className="h-4 w-4" /> Remove this add-on</label>}
            </div>
          ))}
          <div><Submit>Save add-ons</Submit></div>
        </form>
      </Card>
    </div>
  );
}
