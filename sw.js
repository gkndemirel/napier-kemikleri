// Çevrimdışı çalışma: sayfa ve yazı tipleri ilk açılışta saklanır.
// Sayfa önce internetten istenir (güncel kalsın), olmazsa saklanan kopya açılır.
const CACHE = 'napier-v1'
const FILES = ['./', './index.html', './manifest.webmanifest', './icon-180.png', './icon-512.png']
const FONTS = 'https://fonts.googleapis.com/css2?family=Alegreya:wght@500;700&family=Alegreya+Sans:wght@400;500;700&display=swap'

async function saveFonts(cache) {
  const res = await fetch(FONTS, { mode: 'cors' })
  if (!res.ok) return
  const css = await res.clone().text()
  await cache.put(FONTS, res)
  const urls = [...new Set([...css.matchAll(/url\((https:\/\/fonts\.gstatic\.com\/[^)]+)\)/g)].map(m => m[1]))]
  await Promise.allSettled(urls.map(u => cache.add(new Request(u, { mode: 'cors' }))))
}

self.addEventListener('install', e => e.waitUntil((async () => {
  const cache = await caches.open(CACHE)
  await cache.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))
  await saveFonts(cache).catch(() => {}) // yazı tipi inmezse sayfa yine çalışır
  await self.skipWaiting()
})()))

self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('napier-') && k !== CACHE) await caches.delete(k)
  await self.clients.claim()
})()))

async function page(req) {
  const cache = await caches.open(CACHE)
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 4000)
  try {
    const res = await fetch(req.url, { signal: stop.signal, cache: 'no-cache' })
    if (!res.ok) throw new Error(res.status)
    await cache.put('./index.html', res.clone())
    return res
  } catch {
    return (await cache.match('./index.html')) || Response.error()
  } finally { clearTimeout(timer) }
}

self.addEventListener('fetch', e => {
  const req = e.request
  if (req.method !== 'GET') return
  if (req.mode === 'navigate') return e.respondWith(page(req))
  e.respondWith(caches.open(CACHE).then(c => c.match(req.url)).then(hit => hit || fetch(req)))
})
