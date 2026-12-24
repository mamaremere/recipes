// Keeps the app's own files on the phone, so it opens with no signal.
//
// It only ever answers requests for files under its own folder. Requests to
// Supabase and YouTube pass straight through, so no data is cached here: the
// list and the recipes are kept by the app itself.

const CACHE = 'retete-shell-v1'
const MAX_FILES = 40
const PAGE_WAIT_MS = 3000

self.addEventListener('install', (event) => {
  // The page that installs the worker fetched its files before the worker
  // existed, so they are fetched once more here. Without this the app would
  // only open with no signal from its second visit on.
  event.waitUntil(storeTheApp().catch(() => {}))
  // A new version takes over at once. Its page is fetched from the network
  // first, so an open app is never left running against missing files.
  self.skipWaiting()
})

/** Stores the page and every file of its own that it names. */
async function storeTheApp() {
  const scope = new URL(self.registration.scope)
  const cache = await caches.open(CACHE)
  const page = await fetch(scope.href, { cache: 'no-cache' })
  if (!page.ok) return
  await cache.put(scope.href, page.clone())
  const named = [...(await page.text()).matchAll(/(?:src|href)="([^"]+)"/g)].map((match) => new URL(match[1], scope))
  const own = named.filter((url) => url.origin === scope.origin && url.pathname.startsWith(scope.pathname))
  await Promise.all(
    own.map(async (url) => {
      const response = await fetch(url.href)
      if (response.ok) await cache.put(url.href, response)
    }),
  )
}

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) {
        if (name !== CACHE) await caches.delete(name)
      }
      await self.clients.claim()
    })(),
  )
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  const scope = new URL(self.registration.scope)
  if (url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return

  if (request.mode === 'navigate') {
    event.respondWith(pageFromNetworkFirst(event, scope.href))
  } else if (url.pathname.includes('/assets/')) {
    // Built files carry a hash of their content in their name: once fetched, never stale.
    event.respondWith(fileFromCacheFirst(request))
  } else {
    event.respondWith(fileFromNetworkFirst(request))
  }
})

/**
 * The page itself: the newest one when the network answers in time, the last
 * one seen when it does not. A weak signal counts as none: nobody should wait
 * at a shelf for a page that is already on the phone.
 */
async function pageFromNetworkFirst(event, pageUrl) {
  const cache = await caches.open(CACHE)
  const fresh = fetch(event.request).then(async (response) => {
    // Stored under the bare address, so a return from sign-in (?code=…) finds it too.
    if (response.ok) await cache.put(pageUrl, response.clone())
    return response
  })
  const cached = await stored(cache, pageUrl)
  if (!cached) return fresh

  // The fetch goes on after the answer, so the next opening has the newest page.
  event.waitUntil(fresh.catch(() => {}))
  const tooSlow = new Promise((resolve) => setTimeout(() => resolve(cached), PAGE_WAIT_MS))
  return Promise.race([fresh.catch(() => cached), tooSlow])
}

async function fileFromCacheFirst(request) {
  const cache = await caches.open(CACHE)
  const cached = await stored(cache, request.url)
  if (cached) return cached
  const response = await fetch(request)
  if (response.ok) {
    await cache.put(request, response.clone())
    await trim(cache)
  }
  return response
}

async function fileFromNetworkFirst(request) {
  const cache = await caches.open(CACHE)
  try {
    const response = await fetch(request)
    if (response.ok) await cache.put(request, response.clone())
    return response
  } catch (error) {
    const cached = await stored(cache, request.url)
    if (cached) return cached
    throw error
  }
}

/**
 * Looks a file up by its address alone. Servers mark responses as varying by
 * request header (Origin, Accept-Encoding), and the page's own requests for its
 * script and stylesheet then miss a copy that was stored by a plain fetch.
 */
function stored(cache, url) {
  return cache.match(url, { ignoreVary: true })
}

/** Files of old versions are dropped, oldest first, once there are too many. */
async function trim(cache) {
  const keys = await cache.keys()
  for (const key of keys.slice(0, Math.max(0, keys.length - MAX_FILES))) await cache.delete(key)
}
