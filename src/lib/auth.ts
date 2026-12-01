import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify, type JWTPayload } from "jose";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { q } from "./db";

export type Staff = { id: number; name: string; email: string; role: "owner" | "staff"; bookable: boolean };

const STAFF_COOKIE = "purpi_staff";
const CUSTOMER_COOKIE = "purpi_client";
const key = () =>
  new TextEncoder().encode(process.env.AUTH_SECRET || process.env.DATABASE_URL || process.env.POSTGRES_URL || "local-dev-secret-local-dev-secret");

export async function sign(payload: JWTPayload, expires: string) {
  return new SignJWT(payload).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime(expires).sign(key());
}
export async function verify<T extends JWTPayload>(t: string | undefined): Promise<T | null> {
  if (!t) return null;
  try {
    return (await jwtVerify(t, key())).payload as T;
  } catch {
    return null;
  }
}

export const hash = (pw: string) => bcrypt.hash(pw, 10);
export const checkPassword = (pw: string, h: string) => (h ? bcrypt.compare(pw, h) : Promise.resolve(false));

const cookieOpts = (days: number) => ({
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: days * 86400,
});

/* ───────── staff (owner + groomers) ───────── */
export async function loginStaff(id: number) {
  (await cookies()).set(STAFF_COOKIE, await sign({ sid: id }, "30d"), cookieOpts(30));
}
export async function logoutStaff() {
  (await cookies()).delete(STAFF_COOKIE);
}
export async function getStaff(): Promise<Staff | null> {
  const p = await verify<{ sid: number }>((await cookies()).get(STAFF_COOKIE)?.value);
  if (!p) return null;
  const [s] = await q<Staff>("select id, name, email, role, bookable from staff where id = $1 and active", [p.sid]);
  return s ?? null;
}
export async function requireStaff() {
  const s = await getStaff();
  if (!s) redirect("/admin/login");
  return s;
}
export async function requireOwner() {
  const s = await requireStaff();
  if (s.role !== "owner") redirect("/admin");
  return s;
}

/* ───────── video customers (passwordless) ───────── */
export async function loginCustomer(id: number) {
  (await cookies()).set(CUSTOMER_COOKIE, await sign({ cid: id }, "180d"), cookieOpts(180));
}
export async function logoutCustomer() {
  (await cookies()).delete(CUSTOMER_COOKIE);
}
export async function getCustomer() {
  const p = await verify<{ cid: number }>((await cookies()).get(CUSTOMER_COOKIE)?.value);
  if (!p) return null;
  const [c] = await q<{ id: number; email: string }>("select id, email from customers where id = $1", [p.cid]);
  return c ?? null;
}
/** One-time login link for a video customer, valid 7 days. */
export const customerLinkToken = (id: number) => sign({ cid: id, purpose: "login" }, "7d");
