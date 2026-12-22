// The build supplies files and version. Keep caches separate for sites sharing a Pages origin.
const prefix = "mrane-und-dzedajen:" + self.registration.scope + ":";
const cacheName = prefix + version;

self.addEventListener("install", (event) => {
  const requests = files.map((file) => new Request(file, { cache: "reload" }));
  event.waitUntil(caches.open(cacheName).then((cache) => cache.addAll(requests)));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith(prefix) && key !== cacheName).map((key) => caches.delete(key)))),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET" || !request.url.startsWith(self.registration.scope)) return;

  const url = new URL(request.url);
  if (url.pathname.endsWith("/")) url.pathname += "index.html";
  if (request.mode === "navigate") {
    // Track selection lives in the query string and uses the same game page.
    url.search = "";
    // A fresh page names the current hashed files, so a deploy arrives without waiting for this worker to be replaced.
    event.respondWith(fetch(request).catch(() => caches.match(url, { cacheName })));
    return;
  }

  event.respondWith(caches.match(url, { cacheName }).then((response) => response ?? fetch(request)));
});
