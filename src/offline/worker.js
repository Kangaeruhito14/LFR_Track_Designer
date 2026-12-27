/**
 * Lets the site open without a connection. The build puts the list of files in place of the two names
 * below (see build.mjs), so this file does nothing by itself.
 *
 * With a connection, pages always come from the network, so nobody works with an old version.
 * Files under /_astro/ have their contents in their name. They never change and come from the store.
 */
const VERSION = __VERSION__;
/** Everything that is fetched on the first visit. */
const FILES = __FILES__;

const STORE = `trackforge-${VERSION}`;
const NOT_FOUND = '/404.html';
/** A page may take this long to arrive before the stored one is shown. */
const PATIENCE = 4000;
/** After that the connection counts as hanging for a while, and the other files of the page do not wait again. */
const HANGS_FOR = 15_000;
let hangsUntil = 0;

/** `reload` goes past the browser's own cache, which could still hold files of the last version. */
const fresh = (path) => new Request(path, { cache: 'reload' });

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const store = await caches.open(STORE);
    await store.addAll(FILES.filter((path) => path !== NOT_FOUND).map(fresh));
    // Some hosts send this page with status 404, others lead to a different address. Its text is right either way.
    const page = await fetch(fresh(NOT_FOUND));
    await store.put(NOT_FOUND, new Response(await page.blob(), { status: 404, headers: { 'Content-Type': 'text/html; charset=utf-8' } }));
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) if (name.startsWith('trackforge-') && name !== STORE) await caches.delete(name);
    await self.clients.claim();
  })());
});

/** The stored file for an address. What follows the ? or # is for the page itself and does not matter here. */
const stored = (path) => caches.match(path, { cacheName: STORE, ignoreVary: true });

async function storeFirst(request, path) {
  const known = await stored(path);
  if (known) return known;
  const response = await fetch(request);
  const copy = response.clone();
  // When the browser has no room left, the file is simply fetched again next time.
  if (response.status === 200) caches.open(STORE).then((store) => store.put(path, copy)).catch(() => undefined);
  return response;
}

async function networkFirst(request, path) {
  const network = fetch(request).catch(() => null);
  const late = new Promise((resolve) => setTimeout(resolve, Date.now() < hangsUntil ? 0 : PATIENCE, 'late'));
  const first = await Promise.race([network, late]);
  if (first === 'late') hangsUntil = Date.now() + HANGS_FOR;
  else if (first && first.status < 500) return first;
  const page = request.mode === 'navigate';
  const known = (await stored(path)) ?? (page ? await stored(`${path}/`) : undefined);
  return known ?? (await network) ?? (page ? await stored(NOT_FOUND) : undefined) ?? Response.error();
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const { origin, pathname } = new URL(request.url);
  if (request.method !== 'GET' || origin !== self.location.origin) return;
  event.respondWith(pathname.startsWith('/_astro/') ? storeFirst(request, pathname) : networkFirst(request, pathname));
});
