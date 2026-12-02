// Background Sync for the offline outbox. Loaded by /sw.js.
// The outbox can only be replayed by a signed-in page for the right business, so the
// worker wakes open pages; with none open it rejects so the browser retries later.
async function wakeClients() {
  const list = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  if (!list.length) throw new Error("No open app window yet; retry later");
  list.forEach((c) => c.postMessage({ type: "replay-outbox" }));
}
self.addEventListener("sync", (e) => { if (e.tag === "outbox-replay") e.waitUntil(wakeClients()); });
self.addEventListener("periodicsync", (e) => { if (e.tag === "outbox-replay") e.waitUntil(wakeClients().catch(() => {})); });
