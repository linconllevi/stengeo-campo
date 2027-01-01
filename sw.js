// A cada publicação, mude o número da versão aqui e em app.js. Sem isso os celulares não atualizam.
const CACHE = 'stengeo-campo-1.16';
const FILES = ['./', './style.css', './app.js', './schema.js', './especies.js', './storage.js', './photo.js', './zip.js', './voz.js', './config.js', './manifest.webmanifest', './stengeo-logo.png', './app-180.png', './app-192.png', './app-512.png', './app-cheio-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))));
self.addEventListener('message', e => { if (e.data === 'ativar') self.skipWaiting(); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('stengeo-campo-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || !u.href.startsWith(self.registration.scope) || u.href.startsWith(self.registration.scope + 'ambar')) return; // o site da Âmbar não passa pelo app
  e.respondWith(caches.open(CACHE).then(c => c.match(e.request.mode === 'navigate' ? './' : e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
