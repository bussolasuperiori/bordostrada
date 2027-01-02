// Rete prima, copia salvata se manca: così gli aggiornamenti arrivano subito e l'app si apre anche senza rete.
const N = 'bordostrada-10', MIEI = ['./', 'app.js', 'servizi.js', 'coach.js', 'config.js', 'stile.css', 'leaflet.js', 'leaflet.css', 'manifest.webmanifest', 'icone/icona.svg', 'font/inter-latin-wght-normal.woff2', 'font/space-grotesk-latin-wght-normal.woff2'];
addEventListener('install', e => e.waitUntil(caches.open(N).then(c => c.addAll(MIEI)).then(() => skipWaiting())));
addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('bordostrada-') && x !== N).map(x => caches.delete(x)))).then(() => clients.claim())));
addEventListener('fetch', e => {
  const u = new URL(e.request.url), lib = u.href.startsWith('https://www.gstatic.com/firebasejs/');
  if (e.request.method !== 'GET' || (u.origin !== location.origin && !lib)) return;
  const salva = r => { if (r.ok) { const c = r.clone(); e.waitUntil(caches.open(N).then(x => x.put(e.request, c))); } return r; };
  e.respondWith(lib ? caches.match(e.request).then(c => c || fetch(e.request).then(salva)) : fetch(e.request, {cache: 'no-cache'}).then(salva).catch(async () => (await caches.match(e.request, {ignoreSearch: true})) || (e.request.mode === 'navigate' ? caches.match('./') : Response.error())));
});
