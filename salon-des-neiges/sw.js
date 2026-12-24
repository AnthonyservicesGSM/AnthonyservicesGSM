/* Hors ligne : la page d'abord par le réseau, les fichiers numérotés depuis la mémoire. Rien d'autre que ce dossier. */
const BOX = 'salon-des-neiges-1', HOME = new URL('./', self.registration.scope).href;
const fixed = (u) => u.pathname.includes('/salon-des-neiges/app/') || u.pathname.startsWith(new URL('app/', HOME).pathname) || u.searchParams.has('v');
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => { for (const k of await caches.keys()) if (k.startsWith('salon-des-neiges-') && k !== BOX) await caches.delete(k); await self.clients.claim(); })()));
const keep = async (key, r) => { if (r.ok && r.status === 200) { const c = r.clone(); await (await caches.open(BOX)).put(key, c).catch(() => {}); } return r; };
const late = (ms) => new Promise((_, no) => setTimeout(() => no(new Error('lent')), ms));
self.addEventListener('fetch', (e) => {
  const q = e.request, u = new URL(q.url);
  if (q.method !== 'GET' || !u.href.startsWith(HOME) || q.headers.has('range')) return;
  if (q.mode === 'navigate') {
    const net = fetch(q.url, { cache: 'no-cache' }).then((r) => keep(HOME, r));
    net.catch(() => {});
    e.respondWith(Promise.race([net, late(6000)]).catch(async () => (await caches.match(HOME)) ?? net));
  } else if (fixed(u)) e.respondWith(caches.match(q).then((r) => r ?? fetch(q).then((n) => keep(q, n))));
  else e.respondWith(fetch(q).then((r) => keep(q, r)).catch(async () => (await caches.match(q)) ?? Response.error()));
});
/* la page dit ce qui a servi : on complète la mémoire, puis on jette les anciennes versions */
self.addEventListener('message', (e) => {
  const list = e.data?.used; if (!Array.isArray(list)) return;
  e.waitUntil((async () => {
    const c = await caches.open(BOX), want = new Set(list.filter((u) => typeof u === 'string' && u.startsWith(HOME)));
    if (!(await c.match(HOME))) await c.add(new Request(HOME, { cache: 'no-cache' })).catch(() => {});
    for (const u of want) if (!(await c.match(u))) await c.add(u).catch(() => {});
    const names = new Set([...want].map((u) => new URL(u).pathname));
    for (const r of await c.keys()) { const u = new URL(r.url); if (!want.has(r.url) && ((u.searchParams.has('v') && names.has(u.pathname)) || (u.pathname.startsWith(new URL('app/', HOME).pathname) && !/test-panel/.test(u.pathname)))) await c.delete(r); }
  })());
});
