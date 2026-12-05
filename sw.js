// Learning Traces – Service Worker (Offline-Hülle + Push)
const CACHE = "learningtraces-v5";
const SHELL = ["./", "index.html", "style.css", "config.js", "imprint.js", "manifest.webmanifest", "icons/icon.svg", "icons/icon-192.png",
  "fonts/newsreader-latin-500-normal.woff2", "fonts/newsreader-latin-400-italic.woff2", "fonts/inter-latin-400-normal.woff2",
  "fonts/inter-latin-600-normal.woff2", "fonts/ibm-plex-mono-latin-500-normal.woff2"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin || url.pathname.includes("admin")) return;
  // Netzwerk zuerst, damit Updates sofort ankommen; offline aus dem Cache
  e.respondWith(fetch(e.request).then((r) => {
    const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});

self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data.json(); } catch { d = { title: "Learning Traces", body: e.data?.text() || "Neue Abfrage" }; }
  e.waitUntil(self.registration.showNotification(d.title || "Learning Traces", {
    body: d.body || "Es wartet eine neue Abfrage auf dich.",
    tag: d.tag, icon: d.icon || "icons/icon-192.png", badge: "icons/badge-96.png", data: { url: d.url || "./" },
  }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const target = new URL(e.notification.data?.url || "./", self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
    for (const c of list) if (c.url.startsWith(self.registration.scope) && "focus" in c) { c.navigate(target); return c.focus(); }
    return self.clients.openWindow(target);
  }));
});
