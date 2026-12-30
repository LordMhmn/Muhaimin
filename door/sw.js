/** Stands at the game's own address in the browser of anybody who has been here before. When the server is asleep, or there is no internet, our own waiting page shows instead of the host's. It keeps nothing else, so an update of the game is never held back. */
const KEEP = 'concede-door-@@V@@', PAGE = '/wake.html'; let open = 0;
addEventListener('install', (e) => e.waitUntil(caches.open(KEEP).then((c) => c.add(new Request(PAGE, { cache: 'reload' }))).then(() => skipWaiting())));
addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('concede-door-') && k !== KEEP).map((k) => caches.delete(k)))).then(() => clients.claim())));
// The waiting page says when the server has answered: from then on a slow connection is only slow.
addEventListener('message', (e) => { if (e.data === 'open') open = Date.now(); });
addEventListener('fetch', (e) => {
  const u = new URL(e.request.url); if (e.request.mode !== 'navigate' || e.request.method !== 'GET' || u.origin !== location.origin || /\.\w+$/.test(u.pathname) || /^\/(api|health|ws)\b/.test(u.pathname)) return;
  e.respondWith((async () => {
    const wait = async () => (await caches.match(PAGE)) ?? null, asked = fetch(e.request).then((r) => (r.type === 'opaqueredirect' || r.headers.has('x-concede') ? r : null), () => null);
    const late = Date.now() - open < 60_000 ? new Promise(() => undefined) : new Promise((ok) => setTimeout(ok, 3500, null));
    return (await Promise.race([asked, late])) ?? (await wait()) ?? (await asked) ?? Response.error();
  })());
});
