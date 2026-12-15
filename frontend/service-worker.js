const CACHE_NAME = "pacoca-manager-shell-v1";
const APP_SHELL = ["./offline.html", "./manifest.webmanifest", "./images/favicon.png", "./images/icon-192.png", "./images/icon-512.png", "./css/identidade-visual.css", "./js/pwa.js"];
self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(APP_SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) return;
  const url = new URL(request.url);
  if (url.pathname.endsWith(".html") && !url.pathname.endsWith("offline.html")) return;
  event.respondWith(fetch(request).catch(() => caches.match(request).then(hit => hit || caches.match("./offline.html"))));
});
self.addEventListener("push", event => {
  let payload = {};
  try { payload = event.data ? event.data.json() : {}; } catch (_) { payload = { body: event.data?.text() || "Você tem pendências para conferir." }; }
  event.waitUntil(self.registration.showNotification(payload.title || "Paçoca Manager", {
    body: payload.body || "Há clientes com valores pendentes.",
    icon: "./images/icon-192.png", badge: "./images/icon-192.png",
    tag: payload.tag || "pacoca-pendencias", renotify: false,
    data: { url: payload.url || "./clientes.html" }
  }));
});
self.addEventListener("notificationclick", event => {
  event.notification.close();
  const destination = new URL(event.notification.data?.url || "clientes.html", self.registration.scope).href;
  event.waitUntil(clients.matchAll({ type: "window", includeUncontrolled: true }).then(list => {
    for (const client of list) if (client.url.startsWith(self.location.origin) && "focus" in client) return client.navigate(destination).then(c => c.focus());
    return clients.openWindow(destination);
  }));
});
