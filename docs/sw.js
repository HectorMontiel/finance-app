// Mis Finanzas — funciona sin red con lo último que bajó.
const V = 'mf-42';
const BASE = ['./', 'index.html', 'arranque.js?v=42', 'app.css?v=42', 'tarjetas.js?v=42', 'cartera.js?v=42', 'linea.js?v=42', 'extras.js?v=42', 'informe.js?v=42', 'explorar.js?v=42', 'asesor.js?v=42', 'conectar.js?v=42', 'plan.js?v=42', 'grupos.js?v=42', 'demo.js?v=42', 'entrar.js?v=42', 'importar.js?v=42', 'estado.js?v=42', 'lector.js?v=42', 'creditos.js?v=42', 'flujo.js?v=42', 'clave.js?v=42', 'historial.js?v=42', 'fiscal.js?v=42', 'camara.js?v=42', 'facturas.js?v=42', 'robot.js?v=42', 'cuenta.js?v=42', 'fuentes/funnel.woff2', 'app.js?v=42', 'vendor/supabase.js?v=42', 'icono.svg?v=42', 'icono-180.png?v=42', 'manifest.webmanifest', 'instalar.html', 'instalar.js?v=42'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(V).then((c) => c.addAll(BASE.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== V && k !== 'mf-compartido' && k !== 'mf-datos').map((k) => caches.delete(k)))).then(() => self.clients.claim()));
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

// Recordatorios: el texto llega cifrado y sólo este aparato lo puede abrir.
self.addEventListener('push', (e) => {
  let d = {}; try { d = e.data.json(); } catch { /* aviso vacío */ }
  e.waitUntil(self.registration.showNotification(d.t || 'Mis Finanzas', { body: d.c || '', icon: 'icono-192.png', badge: 'icono-192.png', tag: d.tag || 'recordatorio', lang: 'es-MX' }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((L) => (L[0] ? L[0].focus() : self.clients.openWindow('./?abrir=plan'))));
});
