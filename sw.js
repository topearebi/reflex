/**
 * sw.js — offline support.
 *
 * Code and the document are network-first, cache-as-fallback: the document has
 * no version query, and ES module imports are unversioned, so a cache-first
 * copy would run stale code (or break module linking) after a deploy. Static
 * media is cache-first but matched on its exact URL, so an older `?v=` entry
 * can never answer a newer request. The cache still opens the app offline.
 */

const CACHE_NAME = "reflex-v57";
const CACHE = CACHE_NAME;
// index.html asks for `?v=N`; derive N from the cache name so the precache
// holds the same URLs the app requests (offline needs the versioned copies).
const VERSION = CACHE_NAME.replace(/^reflex-v/, "");
const CORE = [
  "./",
  "./index.html",
  "./404.html",
  "./manifest.webmanifest",
  "./css/app.css",
  "./js/app.js",
  "./js/state.js",
  "./js/engine.js",
  "./js/normalizer.js",
  "./js/cloze.js",
  "./js/audio.js",
  "./js/routes.js",
  "./js/importer.js",
  "./js/github-sync.js",
  "./js/cloud-sync.js",
  "./js/media-store.js",
  "./js/review-pacing.js",
  "./data/manifest.json",
  "./vendor/ui-themes/js/theme-init.js",
  "./vendor/ui-themes/themes/all.css",
  "./vendor/ui-themes/tokens/contract.css",
  "./vendor/ui-themes/tokens/core.css",
  "./vendor/ui-themes/themes/manifest.json",
  "./vendor/ui-themes/js/resolve.js",
  "./vendor/ui-themes/js/theme-engine.js",
  "./vendor/ui-themes/js/appearance.js",
  "./data/bilingual-cloze.json",
  "./assets/icons/icon.svg",
  "./assets/icons/icon-192.png",
  "./assets/icons/icon-512.png",
  "./assets/audio/test-sample.opus"
];
// index.html loads these with a release query. Cached under the versioned URL
// (the unversioned entries above still serve 404.html offline).
const VERSIONED_CORE = [`./css/app.css?v=${VERSION}`, `./js/app.js?v=${VERSION}`];

// Everything that carries app logic or content: served fresh when online so a
// deploy is picked up on the next load, and from the cache only when offline.
const CODE_PATH = /\.(?:m?js|css|json|webmanifest)$/;

function isNetworkFirst(request, url) {
  if (request.mode === "navigate") return true;
  if (request.destination === "script" || request.destination === "style" || request.destination === "worker") return true;
  return CODE_PATH.test(url.pathname);
}

async function precacheThemeTokens(cache) {
  try {
    const res = await cache.match("./vendor/ui-themes/themes/manifest.json");
    if (!res) return;
    const manifest = await res.json();
    const tokens = (manifest.themes || [])
      .map((theme) => theme.assets && theme.assets.tokens)
      .filter(Boolean);
    if (tokens.length) {
      await cache.addAll(tokens.map((path) => "./vendor/ui-themes/" + path));
    }
  } catch {
    /* Non-fatal: the engine still loads tokens on demand when online. */
  }
}

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      // Add individually so one missing file can't block installation
      const urls = [...CORE, ...VERSIONED_CORE];
      await Promise.all(urls.map((url) => cache.add(new Request(url, { cache: "reload" })).catch(() => {})));
      await precacheThemeTokens(cache);
      // Pre-cache deck files listed in the manifest
      try {
        const manifest = await (await fetch("./data/manifest.json", { cache: "reload" })).json();
        await Promise.all(manifest.decks.map((d) => cache.add(new Request(d.file, { cache: "reload" })).catch(() => {})));
      } catch {
        /* offline during install — decks get cached on first use */
      }
    })()
  );
});

// The first worker that is network-first for code and reloads on
// controllerchange. A cache older than this was written by a pre-fix worker
// whose pages never reload themselves.
const FIXED_SW_VERSION = 44;

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      const legacy = keys.some((key) => {
        const m = /^reflex-v(\d+)$/.exec(key);
        return m && Number(m[1]) < FIXED_SW_VERSION;
      });
      await Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)));
      await self.clients.claim();
      if (legacy) {
        // Pre-fix pages have no controllerchange reload, so navigate them once
        // to pick this app up. Not awaited: the navigation is fetched only after
        // activation completes, so awaiting it here would deadlock activation.
        const clients = await self.clients.matchAll({ type: "window" });
        for (const client of clients) client.navigate(client.url).catch(() => null);
      }
    })()
  );
});

/** The cached copy for a request: exact URL, plus the document for a navigation. */
async function cacheMatch(request, cache) {
  const hit = await cache.match(request);
  if (hit) return hit;
  if (request.mode === "navigate") return (await cache.match("./index.html")) || (await cache.match("./")) || null;
  return null;
}

/** Fresh when online; the cache is only the offline (or server-error) fallback. */
async function networkFirst(request, cache, event) {
  try {
    const res = await fetch(request.url, { cache: "no-cache", credentials: "same-origin", redirect: request.redirect });
    if (res && res.type === "opaqueredirect") return res; // a navigation redirect: hand it back untouched
    if (res && res.ok && !res.redirected) {
      event.waitUntil(cache.put(request, res.clone()).catch(() => {}));
      return res;
    }
    // A server error falls back to the cache; a 4xx is propagated, not masked.
    return (!res || res.status >= 500) ? (await cacheMatch(request, cache)) || res || Response.error() : res;
  } catch {
    return (await cacheMatch(request, cache)) || Response.error();
  }
}

/** Cache-first against the exact URL, revalidating in the background. */
async function cacheFirst(request, cache, event) {
  const cached = await cache.match(request); // exact match: an older `?v=` never answers a newer request
  const network = fetch(request)
    .then(async (res) => {
      if (res && res.ok) { try { await cache.put(request, res.clone()); } catch { /* quota */ } }
      return res;
    })
    .catch(() => null);
  if (cached) {
    event.waitUntil(network);
    return cached;
  }
  return (await network) || Response.error();
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return; // GitHub API etc. go straight to network

  event.respondWith(
    caches.open(CACHE).then((cache) =>
      isNetworkFirst(request, url) ? networkFirst(request, cache, event) : cacheFirst(request, cache, event)
    )
  );
});
