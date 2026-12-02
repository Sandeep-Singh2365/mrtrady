// Push handlers, imported into the offline service worker (public/sw.js).
self.addEventListener("push", (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch { d = { title: "Mr Trady", body: event.data && event.data.text() }; }
  event.waitUntil(self.registration.showNotification(d.title || "Mr Trady", { body: d.body || "", icon: "/icon-192.png", badge: "/icon-192.png", data: { link: d.link || "/dashboard" } }));
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.link || "/dashboard", self.location.origin).href;
  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const c of all) if ("focus" in c) { await c.navigate(url); return c.focus(); }
    return self.clients.openWindow(url);
  })());
});
