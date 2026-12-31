// Service worker на busspotburgas.
// Етап 1: прави сайта инсталируем и показва запазена страница без интернет.
// Етап 4: push известия (показване + отваряне на правилната страница).
const CACHE = "busspot-v2";
const OFFLINE = "/offline.html";
const SHARED = "busspot-shared"; // снимки, споделени от галерията (взима ги src/lib/shared-photos.ts)

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((c) => c.addAll([OFFLINE, "/icons/icon-192.png"])).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== SHARED).map((k) => caches.delete(k))))
      .then(() => self.registration.navigationPreload?.enable())
      .then(() => self.clients.claim())
  );
});

/** Снимките от „Сподели → busspot“ остават на телефона и се отваря качването. */
async function share(req) {
  try {
    const files = (await req.formData()).getAll("photos").filter((f) => f.size);
    await caches.delete(SHARED);
    const box = await caches.open(SHARED);
    await Promise.all(files.map((f, i) => box.put("/shared/" + String(i).padStart(3, "0"), new Response(f, { headers: { "content-type": f.type, "x-name": encodeURIComponent(f.name), "x-at": String(Date.now()) } }))));
  } catch {
    // отваряме качването и без снимката
  }
  return Response.redirect("/upload", 303);
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method === "POST" && new URL(req.url).pathname === "/api/share") return event.respondWith(share(req));
  if (req.method !== "GET" || new URL(req.url).origin !== self.location.origin) return;

  // Страници: първо мрежата, без интернет – последната запазена версия или офлайн страницата
  if (req.mode === "navigate") {
    event.respondWith(
      Promise.resolve(event.preloadResponse)
        .then((early) => early || fetch(req))
        .then((res) => {
          const copy = res.clone();
          if (res.ok && !res.headers.has("x-site-closed")) caches.open(CACHE).then((c) => c.put(req, copy));
          return res;
        })
        .catch(() => caches.match(req).then((hit) => hit || caches.match(OFFLINE)))
    );
    return;
  }

  // Статични файлове на Next (с хеш в името) – от кеша, иначе от мрежата
  if (req.url.includes("/_next/static/") || req.url.includes("/icons/")) {
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            const copy = res.clone();
            if (res.ok && !res.headers.has("x-site-closed")) caches.open(CACHE).then((c) => c.put(req, copy));
            return res;
          })
      )
    );
  }
});

// ── Push известия ────────────────────────────────────────────────
self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : "" };
  }
  if (data.badge > 0) event.waitUntil(Promise.resolve(self.navigator.setAppBadge?.(data.badge)).catch(() => {}));
  event.waitUntil(
    self.registration.showNotification(data.title || "busspotburgas", {
      body: data.body || "",
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      data: { url: data.url || "/" },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || "/", self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if (c.url.startsWith(self.location.origin) && "focus" in c) {
          c.navigate(url);
          return c.focus();
        }
      }
      return self.clients.openWindow(url);
    })
  );
});
