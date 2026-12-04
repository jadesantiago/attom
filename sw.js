/* Attom service worker: offline cache + notification clicks */
const CACHE = 'attom-v26';
const GIFS = 'attom-gifs'; // exercise demonstrations, kept across app updates so they work offline at the gym
const SHELL = [
  './', './index.html', './styles.css', './manifest.webmanifest',
  './js/icons.js', './js/store.js', './js/ui.js', './js/reminders.js', './js/auth.js', './js/push.js', './js/sync.js', './js/app.js',
  './js/views/hoje.js', './js/views/calendario.js', './js/views/livros.js', './js/views/estudos.js',
  './js/views/foco.js', './js/views/treinos.js', './js/views/compras.js', './js/views/notas.js',
  './js/views/projetos.js', './js/views/metas.js', './js/views/dieta.js', './js/views/ajustes.js',
  './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png', './icons/favicon-64.png', './icons/badge-96.png', './sounds/notificacao.mp3'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE && k !== GIFS).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Cloud sync API: always live, never cached.
  if (url.origin === location.origin && url.pathname.includes('/api/')) return;
  // App files: network first so updates arrive, cache as fallback for offline.
  if (url.origin === location.origin) {
    e.respondWith(
      fetch(req).then(res => {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(req, copy));
        return res;
      }).catch(() => caches.match(req).then(r => r || caches.match('./index.html')))
    );
    return;
  }
  // Exercise GIFs: cache first.
  if (url.host === 'static.exercisedb.dev') {
    e.respondWith(
      caches.open(GIFS).then(c => c.match(req).then(hit => hit || fetch(req).then(res => {
        if (res.ok || res.type === 'opaque') c.put(req, res.clone());
        return res;
      })))
    );
    return;
  }
  // Fonts: cache first.
  if (url.host.includes('fonts.googleapis.com') || url.host.includes('fonts.gstatic.com')) {
    e.respondWith(
      caches.match(req).then(hit => hit || fetch(req).then(res => {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(req, copy));
        return res;
      }))
    );
  }
});

/* ---------- Push: reminders scheduled by the page (js/push.js), sent by /api/push-send ---------- */
const idbGet = k => new Promise(ok => {
  const r = indexedDB.open('attom-push', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('kv');
  r.onsuccess = () => { const q = r.result.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => ok(q.result); q.onerror = () => ok(null); };
  r.onerror = () => ok(null);
});
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

self.addEventListener('push', e => {
  e.waitUntil((async () => {
    let p = {};
    try { p = e.data ? e.data.json() : {}; } catch (err) {}
    let n = { t: 'Lembrete do Attom', b: 'Abra o app para ver', u: './index.html#/hoje', g: p.key || 'attom', v: [200, 100, 200] };
    try {
      const key = await idbGet('aes');
      if (key && p.iv && p.ct) {
        const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(p.iv) }, key, unb64(p.ct));
        n = { ...n, ...JSON.parse(new TextDecoder().decode(plain)) };
      }
    } catch (err) { /* key gone (app data cleared): show the generic text */ }
    // The app is open and on screen: it shows this reminder itself
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (!String(p.key || '').startsWith('test:') && wins.some(c => c.visibilityState === 'visible' && c.focused)) return;
    await self.registration.showNotification(n.t, {
      body: n.b, tag: n.g, renotify: true,
      icon: 'icons/icon-192.png', badge: 'icons/badge-96.png',
      vibrate: n.v && n.v.length ? n.v : undefined, silent: false,
      timestamp: p.at || Date.now(), data: { url: n.u }
    });
  })());
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const target = (e.notification.data && e.notification.data.url) || './index.html#/hoje';
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
      for (const c of list) {
        if ('focus' in c) { c.navigate && c.navigate(target).catch(() => {}); return c.focus(); }
      }
      return self.clients.openWindow(target);
    })
  );
});
