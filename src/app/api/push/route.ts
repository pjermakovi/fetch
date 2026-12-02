import { NextResponse } from "next/server";
import { getStaff } from "@/lib/auth";
import { lastMessage, notify, publicKey, removeSub, saveSub } from "@/lib/push";

export const dynamic = "force-dynamic";

/** GET: public key, or ?ep=<endpoint> → the text for the service worker to show. */
export async function GET(req: Request) {
  const ep = new URL(req.url).searchParams.get("ep");
  if (ep) return NextResponse.json({ body: await lastMessage(ep) });
  return NextResponse.json({ key: await publicKey() });
}

/** POST { action: "sub" | "unsub" | "test", endpoint } – staff only. */
export async function POST(req: Request) {
  const me = await getStaff();
  if (!me) return NextResponse.json({ error: "Not logged in" }, { status: 401 });
  const b = (await req.json().catch(() => ({}))) as { action?: string; endpoint?: string };
  const ep = typeof b.endpoint === "string" && /^https:\/\//.test(b.endpoint) ? b.endpoint.slice(0, 1000) : "";
  if (b.action === "test") return NextResponse.json({ sent: await notify("Test – notifications are working ✓", me.id) });
  if (!ep) return NextResponse.json({ error: "No endpoint" }, { status: 400 });
  if (b.action === "unsub") await removeSub(ep);
  else await saveSub(me.id, ep);
  return NextResponse.json({ ok: true });
}
