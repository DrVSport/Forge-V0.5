const CACHE = 'forge-0.8.0';
const CORE = ['./manifest.json', './icon-192.png', './icon-512.png', './icon-maskable-512.png'];
/* Les voix de la méditation ne changent pas d'une version à l'autre : rangées à part, téléchargées une seule fois. */
const VOIX = 'forge-voix-1', isVox = p => /\/voix-[fm]-\w+\.mp3$/.test(p);
const PAGE = './index.html', VER = './version-copie';
/* La page n'est gardée que si c'est bien Forge (jamais une page d'erreur ou un portail wifi). */
async function keep(res) {
  const m = /APP_VERSION = '([\d.]+)'/.exec(await res.clone().text()); if (!m) return null;
  const c = await caches.open(CACHE); await c.put(PAGE, res); await c.put(VER, new Response(m[1])); return m[1];
}
self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const r = await fetch(new Request(PAGE, { cache: 'reload' })); if (!r.ok || !await keep(r)) throw new Error('page');
    const c = await caches.open(CACHE); await Promise.all(CORE.map(async u => { try { const x = await fetch(new Request(u, { cache: 'reload' })); if (x.ok) await c.put(u, x); } catch (err) { } }));
    await self.skipWaiting();
  })());
});
/* Forge-secours partage le même domaine : on ne nettoie que les anciens caches de Forge. */
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => /^forge-0\./.test(k) && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('message', e => {
  if (!e.data || e.data.forge !== 'v?' || !e.source) return;
  e.waitUntil(caches.open(CACHE).then(c => c.match(VER)).then(r => r && r.text()).then(v => v && e.source.postMessage({ forge: 'v', v })));
});
const local = r => caches.open(CACHE).then(c => c.match(r, { ignoreSearch: true }));
/* Va voir en ligne si la page a changé, et la garde pour la prochaine ouverture. */
async function fresh(old) {
  const r = await fetch(new Request(PAGE, { cache: 'no-cache', credentials: 'same-origin' })); if (!r.ok) return r;
  const a = old && old.headers.get('etag'), b = r.headers.get('etag'); if (!a || a !== b) await keep(r.clone()); return r;
}
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== self.location.origin) return;
  if (isVox(u.pathname)) { e.respondWith(caches.open(VOIX).then(async c => { const x = await c.match(u.pathname); if (x) return x; const r = await fetch(new Request(u.pathname)); if (r.status === 200) await c.put(u.pathname, r.clone()); return r; })); return; }
  if (e.request.mode !== 'navigate') { e.respondWith(local(e.request).then(x => x || fetch(e.request))); return; }
  if (!/(\/|\/index\.html)$/.test(u.pathname)) return;
  const copy = local(PAGE), net = copy.then(fresh); e.waitUntil(net.catch(() => { }));
  e.respondWith(copy.then(c => {
    if (!c) return net; if (!u.searchParams.has('v')) return c;
    /* Lien avec ?v= : la version en ligne d'abord, la copie au bout de 4 s. */
    return Promise.race([net.then(r => r.ok ? r : c), new Promise(ok => setTimeout(() => ok(c), 4000))]).catch(() => c);
  }));
});
