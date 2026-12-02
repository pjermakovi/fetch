"use client";
import { useEffect, useState } from "react";

type St = "loading" | "unsupported" | "ios" | "off" | "on" | "denied";

const toKey = (s: string) => {
  const b = atob((s + "=".repeat((4 - (s.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
};
const post = (body: object) => fetch("/api/push", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

/** "Turn on notifications" – banner (default) or a full card with a test button. */
export default function PushToggle({ full = false }: { full?: boolean }) {
  const [st, setSt] = useState<St>("loading");
  const [msg, setMsg] = useState("");

  useEffect(() => {
    (async () => {
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        setSt(/iPhone|iPad|iPod/.test(navigator.userAgent) ? "ios" : "unsupported");
        return;
      }
      const reg = await navigator.serviceWorker.register("/sw.js");
      if (Notification.permission === "denied") return setSt("denied");
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        post({ action: "sub", endpoint: sub.endpoint });
        setSt("on");
      } else setSt("off");
    })().catch(() => setSt("unsupported"));
  }, []);

  async function turnOn() {
    setMsg("");
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") return setSt(perm === "denied" ? "denied" : "off");
      const reg = await navigator.serviceWorker.ready;
      const { key } = await (await fetch("/api/push")).json();
      const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toKey(key) }));
      await post({ action: "sub", endpoint: sub.endpoint });
      setSt("on");
      await post({ action: "test" });
    } catch {
      setMsg("Couldn't turn them on – please try again.");
    }
  }

  async function test() {
    const r = await (await post({ action: "test" })).json().catch(() => ({}));
    setMsg(r.sent ? "Sent! It should pop up in a few seconds." : "Nothing sent – try turning notifications on again.");
  }

  if (st === "loading" || st === "unsupported") return full ? <p className="text-sm text-ink/60">{st === "loading" ? "…" : "This browser doesn't support notifications."}</p> : null;
  if (!full && st === "on") return null;

  const text =
    st === "on" ? "Notifications are on – you'll get a pop-up for every new booking." :
    st === "ios" ? "To get a pop-up for every new booking: tap Share → “Add to Home Screen”, open Fetching from your home screen and turn notifications on here." :
    st === "denied" ? "Notifications are blocked for this site. Allow them in your phone/browser settings, then come back here." :
    "Get a pop-up on this phone for every new booking.";

  return (
    <div className={full ? "grid gap-3" : "mx-auto mt-4 flex max-w-6xl flex-wrap items-center justify-between gap-3 rounded-2xl bg-white px-4 py-3 text-sm shadow-[0_1px_2px_rgba(0,0,0,.04)]"}>
      <p className="text-ink/75">🔔 {text}</p>
      <div className="flex flex-wrap gap-2">
        {st === "off" && <button onClick={turnOn} className="rounded-full bg-accent px-4 py-2 font-semibold text-white">Turn on notifications</button>}
        {st === "on" && full && <button onClick={test} className="rounded-full border border-black/15 px-4 py-2 font-medium">Send a test</button>}
      </div>
      {msg && <p className="w-full text-sm text-ink/60">{msg}</p>}
    </div>
  );
}
