self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("push", (e) => {
  e.waitUntil(
    (async () => {
      let body = "Open your calendar to see it.";
      try {
        const sub = await self.registration.pushManager.getSubscription();
        if (sub) {
          const r = await fetch("/api/push?ep=" + encodeURIComponent(sub.endpoint), { cache: "no-store" });
          const j = await r.json();
          if (j.body) body = j.body;
        }
      } catch (_) {}
      const title = body.startsWith("Test") ? "Fetching" : "New booking 🐶";
      await self.registration.showNotification(title, { body, icon: "/icon-192.png", badge: "/icon-192.png", tag: "b" + Date.now() });
    })(),
  );
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((ws) => {
      for (const w of ws) if (w.url.includes("/admin")) return w.focus();
      return self.clients.openWindow("/admin");
    }),
  );
});
