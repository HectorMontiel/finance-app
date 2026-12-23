// Mis Finanzas — funciona sin red con lo último que bajó.
const V = 'mf-19';
const BASE = ['./', 'index.html', 'app.css?v=19', 'tarjetas.js?v=19', 'explorar.js?v=19', 'asesor.js?v=19', 'conectar.js?v=19', 'plan.js?v=19', 'grupos.js?v=19', 'demo.js?v=19', 'entrar.js?v=19', 'importar.js?v=19', 'fuentes/funnel.woff2', 'app.js?v=19', 'vendor/supabase.js?v=19', 'icono.svg?v=19', 'icono-180.png?v=19', 'manifest.webmanifest', 'instalar.html', 'instalar.js?v=19'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(V).then((c) => c.addAll(BASE.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== V && k !== 'mf-compartido').map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  // Android «Compartir»: el texto se queda en el teléfono y la app lo recoge al abrir.
  if (e.request.method === 'POST' && url.origin === location.origin && url.pathname.endsWith('/compartir')) {
    e.respondWith((async () => {
      const d = await e.request.formData(), t = [d.get('titulo'), d.get('texto')].filter((x) => typeof x === 'string' && x).join('\n').slice(0, 2000);
      await (await caches.open('mf-compartido')).put('texto', new Response(t));
      return Response.redirect('./?abrir=pegar', 303);
    })());
    return;
  }
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.searchParams.has('z') || url.pathname.endsWith('.shortcut')) return;
  const red = url.pathname.includes('/datos/') || e.request.mode === 'navigate';
  if (red) {
    // Primero la red (datos frescos); sin red, la última copia.
    const clave = new Request(url.origin + url.pathname);
    e.respondWith(fetch(e.request.url, { cache: 'no-cache', credentials: 'same-origin' }).then((r) => {
      if (r.ok) { const c = r.clone(); caches.open(V).then((ca) => ca.put(clave, c)); }
      return r;
    }).catch(() => caches.match(clave).then((r) => r || caches.match('index.html'))));
    return;
  }
  e.respondWith(caches.match(e.request).then((r) => r || fetch(e.request).then((resp) => {
    if (resp.ok) { const c = resp.clone(); caches.open(V).then((ca) => ca.put(e.request, c)); }
    return resp;
  })));
});
