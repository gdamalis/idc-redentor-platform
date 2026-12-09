/**
 * Zero-dependency, PII-safe Service Worker for the Ministry Admin Panel (ICR-125).
 *
 * Caching invariants (strict deny-by-default):
 * - NEVER intercept or cache non-GET requests, cross-origin requests, `/api` or `/api/*`,
 *   Next.js RSC / Router / Server Action requests, `/sw.js`, `/manifest.webmanifest`,
 *   or requests carrying `Authorization` or `Range` headers.
 * - NEVER cache document navigations (`request.mode === "navigate"`): always network-first,
 *   falling back to the precached public `/offline/{es-AR,en-US}` document only on network failure.
 * - Runtime cache (`idcr-admin-runtime-v1`) stores ONLY same-origin immutable static assets
 *   under `/_next/static/` and `/assets/` whose response is `200`, `type === "basic"`,
 *   not `no-store`/`private`, and not `text/html` or `text/x-component`.
 */

const CACHE_PREFIX = "idcr-admin-";
const PRECACHE_NAME = "idcr-admin-precache-v1";
const RUNTIME_CACHE_NAME = "idcr-admin-runtime-v1";
const ACTIVE_CACHES = new Set([PRECACHE_NAME, RUNTIME_CACHE_NAME]);

const OFFLINE_ES_PATH = "/offline/es-AR";
const OFFLINE_EN_PATH = "/offline/en-US";

const PRECACHE_URLS = [
  OFFLINE_ES_PATH,
  OFFLINE_EN_PATH,
  "/offline-retry.js",
  "/assets/img/icon-192.png",
  "/assets/img/icon-512.png",
  "/assets/img/icon-192-maskable.png",
  "/assets/img/icon-512-maskable.png",
  "/assets/img/apple-touch-icon.png",
];

const PRECACHE_STATIC_ASSETS = new Set([
  "/offline-retry.js",
  "/assets/img/icon-192.png",
  "/assets/img/icon-512.png",
  "/assets/img/icon-192-maskable.png",
  "/assets/img/icon-512-maskable.png",
  "/assets/img/apple-touch-icon.png",
]);

function isNextRscOrActionRequest(request, url) {
  return (
    url.searchParams.has("_rsc") ||
    request.headers.has("RSC") ||
    request.headers.has("Next-Router-State-Tree") ||
    request.headers.has("Next-Router-Prefetch") ||
    request.headers.has("Next-Action")
  );
}

function isStaticAllowlistedPath(pathname) {
  return (
    pathname.startsWith("/_next/static/") || pathname.startsWith("/assets/")
  );
}

function isSafeToCacheResponse(response) {
  if (!response || !response.ok || response.status !== 200) {
    return false;
  }
  if (response.type !== "basic") {
    return false;
  }
  const cacheControl = (
    response.headers.get("cache-control") ?? ""
  ).toLowerCase();
  if (/\b(?:no-store|private)\b/.test(cacheControl)) {
    return false;
  }
  const contentType = (
    response.headers.get("content-type") ?? ""
  ).toLowerCase();
  if (
    contentType.startsWith("text/html") ||
    contentType.startsWith("text/x-component")
  ) {
    return false;
  }
  return true;
}

function resolveOfflinePath(request, url) {
  if (url.pathname === "/en-US" || url.pathname.startsWith("/en-US/")) {
    return OFFLINE_EN_PATH;
  }
  if (url.pathname === "/es-AR" || url.pathname.startsWith("/es-AR/")) {
    return OFFLINE_ES_PATH;
  }
  if (request.referrer) {
    try {
      const refUrl = new URL(request.referrer);
      if (
        refUrl.origin === self.location.origin &&
        (refUrl.pathname === "/en-US" || refUrl.pathname.startsWith("/en-US/"))
      ) {
        return OFFLINE_EN_PATH;
      }
    } catch {
      // Ignore malformed referrer URLs and fall back to default locale.
    }
  }
  return OFFLINE_ES_PATH;
}

async function handleNavigation(request, url) {
  try {
    return await fetch(request);
  } catch {
    const precache = await caches.open(PRECACHE_NAME);
    const preferred = await precache.match(resolveOfflinePath(request, url));
    if (preferred) {
      return preferred;
    }
    return precache.match(OFFLINE_ES_PATH);
  }
}

async function handlePrecachedAsset(request, pathname) {
  const precache = await caches.open(PRECACHE_NAME);
  const cached = await precache.match(pathname);
  if (cached) {
    return cached;
  }
  return fetch(request);
}

async function handleStaticAsset(request) {
  const runtimeCache = await caches.open(RUNTIME_CACHE_NAME);
  const cached = await runtimeCache.match(request);
  if (cached) {
    return cached;
  }

  const response = await fetch(request);
  if (isSafeToCacheResponse(response)) {
    await runtimeCache.put(request, response.clone());
  }
  return response;
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(PRECACHE_NAME);
      for (const assetPath of PRECACHE_URLS) {
        const req = new Request(assetPath, {
          credentials: "omit",
          cache: "reload",
        });
        const response = await fetch(req);
        if (response.ok) {
          await cache.put(assetPath, response);
        }
      }
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter(
            (key) => key.startsWith(CACHE_PREFIX) && !ACTIVE_CACHES.has(key),
          )
          .map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") {
    return;
  }

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) {
    return;
  }

  if (url.pathname === "/api" || url.pathname.startsWith("/api/")) {
    return;
  }

  if (url.pathname === "/sw.js" || url.pathname === "/manifest.webmanifest") {
    return;
  }

  if (isNextRscOrActionRequest(request, url)) {
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(handleNavigation(request, url));
    return;
  }

  if (request.headers.has("Authorization") || request.headers.has("Range")) {
    return;
  }

  if (PRECACHE_STATIC_ASSETS.has(url.pathname)) {
    event.respondWith(handlePrecachedAsset(request, url.pathname));
    return;
  }

  if (isStaticAllowlistedPath(url.pathname)) {
    event.respondWith(handleStaticAsset(request));
  }
});
