const CACHE = 'forge-0.6.7';
const CORE = ['./', './index.html', './manifest.json', './icon-192.png', './icon-512.png', './icon-maskable-512.png'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
/* Forge-secours partage le même domaine : on ne nettoie que les anciens caches de Forge. */
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => /^forge-0\./.test(k) && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
const local = r => caches.open(CACHE).then(c => c.match(r, { ignoreSearch: true }).then(x => x || c.match('./index.html')));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== self.location.origin) return;
  const nav = e.request.mode === 'navigate';
  const net = fetch(nav ? new Request(e.request.url, { cache: 'no-cache', credentials: 'same-origin' }) : e.request).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(nav ? './index.html' : e.request, copy)); }
    return res;
  });
  if (!nav) { e.respondWith(net.catch(() => local(e.request))); return; }
  /* Réseau lent en salle : au bout de 3 s, on ouvre la copie du téléphone. */
  e.respondWith(new Promise((ok, ko) => {
    let done = false; const give = r => { if (!done && r) { done = true; ok(r); } };
    const t = setTimeout(() => local(e.request).then(give), 3000);
    net.then(r => { clearTimeout(t); give(r); }).catch(() => local(e.request).then(r => r ? give(r) : ko(new Error('hors ligne'))));
  }));
});
