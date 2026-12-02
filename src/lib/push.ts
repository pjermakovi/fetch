import { createECDH, hkdfSync } from "node:crypto";
import { SignJWT, importJWK } from "jose";
import { q } from "./db";

/**
 * Web push without extra packages: empty pushes signed with a VAPID key derived from AUTH_SECRET.
 * The service worker (public/sw.js) fetches the text to show from /api/push?ep=…
 */
const b64u = (b: Buffer) => b.toString("base64url");
let vapid: Promise<{ pub: string; key: Awaited<ReturnType<typeof importJWK>> }> | null = null;

function keys() {
  vapid ??= (async () => {
    const secret = process.env.AUTH_SECRET || process.env.DATABASE_URL || process.env.POSTGRES_URL || "local-dev-secret-local-dev-secret";
    const d = Buffer.from(hkdfSync("sha256", secret, "fetching-vapid", "vapid-p256", 32));
    const ecdh = createECDH("prime256v1");
    ecdh.setPrivateKey(d);
    const pub = ecdh.getPublicKey();
    const key = await importJWK({ kty: "EC", crv: "P-256", d: b64u(d), x: b64u(pub.subarray(1, 33)), y: b64u(pub.subarray(33)) }, "ES256");
    return { pub: b64u(pub), key };
  })();
  return vapid;
}

let ready: Promise<unknown> | null = null;
const ensure = () =>
  (ready ??= q(
    "create table if not exists push_subs (endpoint text primary key, staff_id int not null, last_msg text not null default '', created_at timestamptz not null default now())",
  ).catch((e) => {
    ready = null;
    throw e;
  }));

export async function publicKey() {
  return (await keys()).pub;
}

export async function saveSub(staffId: number, endpoint: string) {
  await ensure();
  await q("insert into push_subs (endpoint, staff_id) values ($1, $2) on conflict (endpoint) do update set staff_id = excluded.staff_id", [endpoint, staffId]);
}

export async function removeSub(endpoint: string) {
  await ensure();
  await q("delete from push_subs where endpoint = $1", [endpoint]);
}

export async function lastMessage(endpoint: string) {
  await ensure();
  const [r] = await q<{ last_msg: string }>("select last_msg from push_subs where endpoint = $1", [endpoint]);
  return r?.last_msg ?? "";
}

async function sendOne(endpoint: string) {
  const { pub, key } = await keys();
  const jwt = await new SignJWT({ sub: "mailto:fetchingdoggrooming@gmail.com" })
    .setProtectedHeader({ alg: "ES256", typ: "JWT" })
    .setAudience(new URL(endpoint).origin)
    .setExpirationTime("12h")
    .sign(key);
  const r = await fetch(endpoint, {
    method: "POST",
    headers: { TTL: "86400", Urgency: "high", Authorization: `vapid t=${jwt}, k=${pub}`, "Content-Length": "0" },
  });
  if (r.status === 404 || r.status === 410) await q("delete from push_subs where endpoint = $1", [endpoint]);
  return r.ok;
}

/** Pop-up on every subscribed phone (staffId given: only that person's devices). Never throws. */
export async function notify(text: string, staffId?: number) {
  try {
    await ensure();
    const rows = staffId
      ? await q<{ endpoint: string }>("update push_subs set last_msg = $1 where staff_id = $2 returning endpoint", [text, staffId])
      : await q<{ endpoint: string }>("update push_subs set last_msg = $1 returning endpoint", [text]);
    const res = await Promise.allSettled(rows.map((r) => sendOne(r.endpoint)));
    return res.filter((x) => x.status === "fulfilled" && x.value).length;
  } catch (e) {
    console.error("[push]", e);
    return 0;
  }
}
