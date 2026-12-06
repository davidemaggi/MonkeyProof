import type { APIRoute } from "astro";

/*
 * Service worker, emitted as /sw.js at build time so every release gets a new
 * VERSION (and therefore a fresh shell cache and an update for installed apps).
 *
 * Strategies:
 * - Pages (navigations and ClientRouter fetches): network first, fall back to
 *   the cached copy, then to /offline/. Every page you read is kept, so it can
 *   be re-read without a connection.
 * - /_astro/* (content-hashed CSS, JS, fonts, optimized images): cache first.
 * - Other same-origin static files: stale-while-revalidate.
 * - Cross-origin requests (Umami, remote audio), /pagefind/, /audio/, range
 *   requests and non-GET requests are left to the network untouched.
 *
 * Pages and assets live in stable caches that survive releases (old pages keep
 * pointing at their own hashed assets), trimmed to a maximum number of entries.
 */
const VERSION = Date.now().toString(36);

const sw = `/* MonkeyProof service worker, build ${VERSION} */
const VERSION = "${VERSION}";
const SHELL = "mp-shell-" + VERSION;
const PAGES = "mp-pages";
const ASSETS = "mp-assets";
const OFFLINE_URL = "/offline/";
const SHELL_URLS = ["/", OFFLINE_URL, "/site.webmanifest", "/banana.svg", "/icon-192.png"];
const LIMITS = { [PAGES]: 60, [ASSETS]: 250 };
const BYPASS = /^\\/(?:pagefind|audio)\\//;

self.addEventListener("install", event => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL);
      await cache.addAll(SHELL_URLS);
      // Also keep the hashed CSS/JS the shell pages need, so /offline/ is styled.
      const assets = await caches.open(ASSETS);
      for (const url of ["/", OFFLINE_URL]) {
        const res = await cache.match(url);
        if (!res) continue;
        const html = await res.text();
        const refs = new Set(html.match(/\\/_astro\\/[^"'()\\s]+/g) || []);
        await Promise.all([...refs].map(ref => assets.add(ref).catch(() => {})));
      }
      await self.skipWaiting();
    })()
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter(key => key.startsWith("mp-shell-") && key !== SHELL).map(key => caches.delete(key))
      );
      if (self.registration.navigationPreload) {
        await self.registration.navigationPreload.enable();
      }
      await self.clients.claim();
    })()
  );
});

self.addEventListener("fetch", event => {
  const { request } = event;
  if (request.method !== "GET" || request.headers.has("range")) return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (BYPASS.test(url.pathname) || url.pathname === "/sw.js") return;

  if (isPage(request, url)) {
    event.respondWith(page(event, url));
  } else if (url.pathname.startsWith("/_astro/")) {
    event.respondWith(cacheFirst(event, request));
  } else {
    event.respondWith(staleWhileRevalidate(event, request));
  }
});

// ClientRouter fetches pages with plain fetch(), so detect pages by path too.
function isPage(request, url) {
  if (request.mode === "navigate") return true;
  const last = url.pathname.split("/").pop();
  return !last.includes(".") && !request.headers.get("accept")?.startsWith("image/");
}

// One cache entry per page, whatever the query string or trailing slash.
function pageKey(url) {
  const path = url.pathname.endsWith("/") ? url.pathname : url.pathname + "/";
  return url.origin + path;
}

async function page(event, url) {
  const key = pageKey(url);
  try {
    const res = (await event.preloadResponse) || (await fetch(event.request));
    const type = res.headers.get("content-type") || "";
    if (res.ok && type.includes("text/html")) {
      const copy = res.clone();
      event.waitUntil(put(PAGES, key, copy));
    }
    return res;
  } catch {
    const cached = (await caches.match(key)) || (await caches.match(OFFLINE_URL));
    return cached || new Response("You are offline.", { status: 503, headers: { "content-type": "text/plain" } });
  }
}

async function cacheFirst(event, request) {
  const cached = await caches.match(request);
  if (cached) return cached;
  const res = await fetch(request);
  if (res.ok) {
    const copy = res.clone();
    event.waitUntil(put(ASSETS, request, copy));
  }
  return res;
}

async function staleWhileRevalidate(event, request) {
  const cached = await caches.match(request);
  const network = fetch(request)
    .then(res => {
      if (res.ok) return put(ASSETS, request, res.clone()).then(() => res);
      return res;
    })
    .catch(() => cached || Response.error());
  if (cached) {
    event.waitUntil(network.catch(() => {}));
    return cached;
  }
  return network;
}

async function put(name, key, res) {
  const cache = await caches.open(name);
  await cache.delete(key);
  await cache.put(key, res);
  const limit = LIMITS[name];
  if (!limit) return;
  // Keys come back in insertion order; re-putting moves an entry to the end.
  const keys = await cache.keys();
  await Promise.all(keys.slice(0, Math.max(0, keys.length - limit)).map(k => cache.delete(k)));
}
`;

export const GET: APIRoute = () =>
  new Response(sw, {
    headers: { "Content-Type": "text/javascript; charset=utf-8" },
  });
