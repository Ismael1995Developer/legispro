// Service Worker para cache otimizado
const CACHE_NAME = "adv-karine-v1";
const RUNTIME_CACHE = "adv-karine-runtime";

// Assets para cache no install
const PRECACHE_ASSETS = [
  "/",
  "/servicos",
  "/quem-somos",
  "/contato",
  "/fonts/Lato-Regular_8_11zon.woff2",
  "/fonts/Lato-Bold_3_11zon.woff2",
  "/images/logo-tranparente-e-circular.webp",
];

// Install event - precache assets críticos
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(PRECACHE_ASSETS);
    }),
  );
  self.skipWaiting();
});

// Activate event - limpar caches antigos
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames
          .filter((name) => name !== CACHE_NAME && name !== RUNTIME_CACHE)
          .map((name) => caches.delete(name)),
      );
    }),
  );
  self.clients.claim();
});

// Fetch event - estratégia de cache
self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Apenas cache para same-origin requests
  if (url.origin !== location.origin) {
    return;
  }

  // Strategy: Cache First para assets estáticos
  if (
    request.destination === "image" ||
    request.destination === "font" ||
    request.destination === "style" ||
    request.destination === "script"
  ) {
    event.respondWith(
      caches.match(request).then((cachedResponse) => {
        if (cachedResponse) {
          return cachedResponse;
        }

        return fetch(request).then((response) => {
          // Clone para cache
          const responseToCache = response.clone();

          caches.open(RUNTIME_CACHE).then((cache) => {
            cache.put(request, responseToCache);
          });

          return response;
        });
      }),
    );
    return;
  }

  // Strategy: Network First para páginas HTML
  if (request.destination === "document") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          // Clone e cache
          const responseToCache = response.clone();

          caches.open(RUNTIME_CACHE).then((cache) => {
            cache.put(request, responseToCache);
          });

          return response;
        })
        .catch(() => {
          // Fallback para cache se offline
          return caches.match(request).then((cachedResponse) => {
            return cachedResponse || caches.match("/");
          });
        }),
    );
    return;
  }

  // Strategy: Stale While Revalidate para APIs
  if (url.pathname.startsWith("/api/")) {
    event.respondWith(
      caches.open(RUNTIME_CACHE).then((cache) => {
        return cache.match(request).then((cachedResponse) => {
          const fetchPromise = fetch(request).then((networkResponse) => {
            cache.put(request, networkResponse.clone());
            return networkResponse;
          });

          return cachedResponse || fetchPromise;
        });
      }),
    );
    return;
  }
});
