// Nimmt Meldungen entgegen, auch wenn die Werkstatt geschlossen ist
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
self.addEventListener("push", e => {
  let d = {}; try { d = e.data.json(); } catch { d = { titel: "Werkstatt", text: e.data ? e.data.text() : "" }; }
  e.waitUntil(self.registration.showNotification(d.titel || "Werkstatt", { body: d.text || "", icon: "symbol-192.png", badge: "symbol-192.png", data: { url: d.url || "./" }, vibrate: [120, 60, 120] }));
});
self.addEventListener("notificationclick", e => {
  e.notification.close();
  const url = new URL(e.notification.data?.url || "./", self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(cs => {
    const c = cs.find(x => x.url.startsWith(self.registration.scope));
    return c ? c.navigate(url).then(x => x && x.focus()) : self.clients.openWindow(url);
  }));
});
