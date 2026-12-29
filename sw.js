// Keeps a copy of the app in the browser so that it opens when the OpenEtude server cannot be reached.
// Every request goes to the server first (so a running server always supplies the newest files); the stored copy
// is only used when that fails. Profile data is never stored here — see js/db.js for how progress is kept offline.
// Each edition keeps its own copy: the classroom edition loads this file as sw.js?edition=classroom (see js/app.js).
const CACHE = new URL(self.location.href).searchParams.get('edition') === 'classroom' ? 'music-tutor-classroom-v1' : 'music-tutor-v1';
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(async c => {
  const html = await (await fetch('./')).text();
  const files = ['./', ...[...html.matchAll(/(?:src|href)="((?:js|css)\/[^"]+)"/g)].map(m => m[1])];
  await Promise.all(files.map(f => fetch(f).then(r => (r.ok ? c.put(f.split('?')[0] === './' ? './' : f.split('?')[0], r) : null)).catch(() => null)));
})); });
// The other edition's copy, if it was used at this address before, goes: its files have the same names.
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('music-tutor') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  const key = url.pathname === '/' || url.pathname.endsWith('/index.html') ? './' : url.pathname.replace(/^\//, '');
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(key, copy)); } return r; })
    .catch(() => caches.open(CACHE).then(c => c.match(key)).then(r => r || new Response('OpenEtude is offline and this file has not been stored yet.', { status: 503 }))));
});
