const name = "notionary-board-2";
self.oninstall = (e) =>
  e.waitUntil(
    caches
      .open(name)
      .then((c) =>
        c.addAll([
          "./",
          "./index.html",
          "./app.mjs",
          "./config.mjs",
          "./core.mjs",
          "./questions.mjs",
          "./store.mjs",
          "./style.css",
        ]),
      )
      .then(() => self.skipWaiting()),
  );
self.onactivate = (e) => e.waitUntil(self.clients.claim());
self.onfetch = (e) => {
  if (
    e.request.method === "GET" &&
    e.request.url.startsWith(self.registration.scope)
  )
    e.respondWith(
      fetch(e.request).catch(() =>
        caches.open(name).then((c) => c.match(e.request)),
      ),
    );
};

