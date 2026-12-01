import { randomBytes } from "node:crypto";

/* eslint-disable @typescript-eslint/no-explicit-any */
export type Row = Record<string, any>;
export interface Q {
  query<T = Row>(text: string, params?: unknown[]): Promise<T[]>;
  exec(text: string): Promise<void>;
}
interface Driver extends Q {
  tx<T>(fn: (q: Q) => Promise<T>): Promise<T>;
}

/**
 * Production: Postgres from DATABASE_URL (Neon / Supabase / any).
 * Local development without DATABASE_URL: an embedded Postgres (PGlite) in .data/.
 */
async function connect(): Promise<Driver> {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (url) {
    const postgres = (await import("postgres")).default;
    const sql = postgres(url, { max: 3, prepare: false, idle_timeout: 20, onnotice: () => {} });
    const wrap = (s: any): Q => ({
      query: (t, p = []) => s.unsafe(t, p as any[]),
      exec: async (t) => void (await s.unsafe(t)),
    });
    return { ...wrap(sql), tx: (fn) => sql.begin((t) => fn(wrap(t))) as any };
  }
  if (process.env.VERCEL) throw new Error("DATABASE_URL is not set");
  const { PGlite } = await import("@electric-sql/pglite");
  const dir = process.env.PGLITE_DIR || ".data/pglite";
  await (await import("node:fs/promises")).mkdir(dir, { recursive: true });
  const db = new PGlite(dir);
  const wrap = (s: any): Q => ({
    query: async (t, p = []) => (await s.query(t, p)).rows,
    exec: async (t) => void (await s.exec(t)),
  });
  return { ...wrap(db), tx: (fn) => db.transaction((t) => fn(wrap(t))) };
}

const g = globalThis as unknown as { __db?: Promise<Driver> };

export function db(): Promise<Driver> {
  g.__db ??= connect()
    .then(async (d) => {
      await migrate(d);
      return d;
    })
    .catch((e) => {
      g.__db = undefined;
      throw e;
    });
  return g.__db;
}

export const q = async <T = Row>(text: string, params?: unknown[]) => (await db()).query<T>(text, params);
export const tx = async <T>(fn: (q: Q) => Promise<T>) => (await db()).tx(fn);
export const token = () => randomBytes(18).toString("base64url");
/** Postgres array literal, so both drivers accept it as a plain text parameter. */
export const arr = (ids: number[]) => `{${ids.map(Number).join(",")}}`;

const SCHEMA = `
create table if not exists staff (
  id serial primary key,
  name text not null,
  email text not null unique,
  password_hash text not null default '',
  role text not null default 'staff',
  bookable boolean not null default true,
  active boolean not null default true,
  sort int not null default 0,
  phone text not null default '',
  schedule_until date,
  created_at timestamptz not null default now()
);
create table if not exists schedule (
  id serial primary key,
  staff_id int not null references staff(id) on delete cascade,
  weekday int not null,
  start_min int not null,
  end_min int not null
);
create table if not exists schedule_exception (
  id serial primary key,
  staff_id int not null references staff(id) on delete cascade,
  day date not null,
  start_min int,
  end_min int,
  note text not null default ''
);
create index if not exists schedule_exception_day on schedule_exception (staff_id, day);
create table if not exists services (
  id serial primary key,
  name text not null,
  description text not null default '',
  img text not null default '',
  prices jsonb not null default '{}',
  duration_min int not null default 60,
  active boolean not null default true,
  sort int not null default 0
);
create table if not exists bookings (
  id serial primary key,
  staff_id int not null references staff(id) on delete cascade,
  service_id int references services(id) on delete set null,
  service_name text not null default '',
  start_at timestamptz not null,
  end_at timestamptz not null,
  customer_name text not null default '',
  phone text not null default '',
  email text not null default '',
  pet text not null default '',
  notes text not null default '',
  source text not null default 'web',
  status text not null default 'booked',
  token text not null unique,
  reminded boolean not null default false,
  lang text not null default 'en',
  created_by int,
  created_at timestamptz not null default now()
);
create index if not exists bookings_time on bookings (staff_id, start_at);
create table if not exists settings (
  key text primary key,
  value jsonb not null
);
create table if not exists staff_service_off (
  staff_id int not null references staff(id) on delete cascade,
  service_id int not null references services(id) on delete cascade,
  primary key (staff_id, service_id)
);
create table if not exists staff_service_dur (
  staff_id int not null references staff(id) on delete cascade,
  service_id int not null references services(id) on delete cascade,
  duration_min int not null,
  primary key (staff_id, service_id)
);
`;

async function migrate(d: Driver) {
  const [{ ok }] = await d.query<{ ok: string | null }>("select to_regclass('public.staff_service_dur')::text as ok");
  if (!ok)
    await d.tx(async (t) => {
      await t.query("select pg_advisory_xact_lock(424242)");
      await t.exec(SCHEMA);
      const seeded = await t.query("select 1 from settings where key = 'seeded'");
      if (!seeded.length) await seed(t);
    });
}

/** Sizes in the order the site shows them. */
export const SIZES = [["S", "Small"], ["M", "Medium"], ["L", "Large"], ["X", "Extra large"]] as const;
export type Prices = Partial<Record<"S" | "M" | "L" | "X", string>>;
export type Addon = { id: string; g: string; name: string; p: number; desc: string };

const R = (S: string, M: string, L: string, X: string): Prices => ({ S, M, L, X });
const F = (v: string): Prices => ({ S: v, M: v, L: v, X: v });

/** Edie's menu (Instagram, Jan 15 post). Times: deshedding up to 2 h, tidy up and spa packages 1 h. */
const SERVICES: [string, number, string, string, Prices][] = [
  ["Full groom", 120, "/img/b02bb35fcf.jpg", "A warm bath with premium shampoo, complete blow dry, thorough brushing and a customised haircut to suit your dog's breed and style. Nail trim, ear clean and sanitary trim.", R("€45–€50", "€50–€60", "€60–€70", "€80–€100")],
  ["Tidy up", 60, "/img/a9d769342b.jpg", "A refreshing bath and blow dry, a tidy up trim around the face, feet and sanitary areas. Brush out, ear clean and nail trim.", R("€30–€40", "€35–€45", "€45–€50", "€50–€60")],
  ["Deshedding", 120, "/img/4c82f4c157.jpg", "De-shedding shampoo, conditioner and professional tools to safely remove loose undercoat. Less shedding at home, healthier skin and fur. Ear clean and pawdicure.", R("€45–€55", "€55–€65", "€65–€75", "€75–€85")],
  ["Puppy's first groom", 60, "/img/10295b8975.jpg", "A gentle intro to grooming with treats and praise. Blueberry facial, puppy shampoo, pawdicure and a tidy up around the face, paws and sanitary areas. Vaccinations must be complete.", F("€50")],
  ["Senior Serenity", 60, "/img/eebc887a16.jpg", "Designed for older dogs: soothing mud bath, refreshing facial and a tidy up tailored to their comfort, on a non-slip mat. Finished with a deluxe pawdicure and a snooze in the cozy corner.", F("from €60")],
  ["Flat Nosed Friends", 60, "/img/8cc13537b8.jpg", "Coconut shampoo and deep condition, a good deshed or tidy up, a deep folds cleanse, paw scrub and shea butter for paws and nose.", F("from €55")],
  ["Snow White", 60, "/img/6c0d609fe0.jpg", "A brightening treatment for white coats: whitening shampoo, targeted tear-stain treatment, blueberry facial, fluff dry, tidy up and pawdicure.", F("from €60")],
  ["Pawdicure", 10, "/img/e5408877bf.jpg", "Nail trim and file, tidy between the toes, shea paw butter and cuticle oil.", F("€8")],
];
export const ADDONS: Addon[] = [
  { id: "aroma", g: "Bath & coat", name: "Aromatherapy bath", p: 8, desc: "A deluxe massage with lavender and chamomile shampoo, a lavender scented heated towel wrap and a chill out session in the cozy corner." },
  { id: "mud", g: "Bath & coat", name: "Mineral mud bath", p: 8, desc: "A nourishing, mineral rich clay bath with vitamin E. Cleans and soothes irritated, itchy skin." },
  { id: "milk", g: "Bath & coat", name: "Milk bath", p: 8, desc: "A deep soak in a warm milk bath with soothing manuka honey, leaving the coat silky soft." },
  { id: "keratin", g: "Bath & coat", name: "Deep keratin treatment", p: 8, desc: "An intensive full body condition so the coat is ready to shine. Choose coconut, argan oil or oatmeal." },
  { id: "facial", g: "Bath & coat", name: "Facial", p: 4, desc: "A relaxing facial treatment. Choose a blueberry facial or foaming cucumber." },
  { id: "teeth", g: "Bath & coat", name: "Teeth cleaning", p: 8, desc: "A thorough brushing with pet friendly tools to break down plaque, finished with a breath freshening spray." },
  { id: "fizz", g: "Paws & claws", name: "Paw fizz bath bomb", p: 6, desc: "A paw soak that deep cleans and helps fight fungus and bacteria. Tea tree helps stop paw licking." },
  { id: "scrub", g: "Paws & claws", name: "Oatmeal paw scrub", p: 4, desc: "A gentle, hypoallergenic oatmeal scrub for itchy, irritated paws, finished with a moisturising balm." },
  { id: "polish", g: "Paws & claws", name: "Nail polish", p: 6, desc: "A pop of colour with non-toxic, water based Warren London polish. Nail trim included." },
];

async function seed(t: Q) {
  for (const [i, [name, mins, img, desc, prices]] of SERVICES.entries())
    await t.query("insert into services (name, duration_min, img, description, prices, sort) values ($1, $2, $3, $4, $5::text::jsonb, $6)", [name, mins, img, desc, JSON.stringify(prices), i]);
  await t.query("insert into settings (key, value) values ('addons', $1::text::jsonb)", [JSON.stringify(ADDONS)]);
  await t.query("insert into settings (key, value) values ('seeded', 'true'::jsonb)");
}

export async function getSetting<T>(key: string): Promise<T | null> {
  const [r] = await q<{ value: T }>("select value from settings where key = $1", [key]);
  const v = r?.value ?? null;
  if (typeof v === "string" && /^\s*[[{]/.test(v)) try { return JSON.parse(v) as T; } catch {}
  return v;
}
export async function setSetting(key: string, value: unknown) {
  await q("insert into settings (key, value) values ($1, $2::text::jsonb) on conflict (key) do update set value = excluded.value", [key, JSON.stringify(value)]);
}
