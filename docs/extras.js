/* Mis Finanzas — copia en el teléfono, candado, categorías propias, préstamos y recordatorios. Se carga antes que app.js. */
'use strict';

/* ── Copia en el teléfono: la app abre con lo último y lo nuevo llega por detrás ── */
const COPIA = 'mf-datos';
async function guardarCopia() {
  if (E.demo || !E.usuario || !E.datos) return;
  try { await (await caches.open(COPIA)).put('./datos-locales', new Response(JSON.stringify({ uid: E.usuario.id, perfil: E.perfil, movs: E.datos.movs, dicc: Object.values(E.dicc), tel: E.telUltimo, linea: E.lineaLista, benef: E.benef || {} }))); } catch { /* sin espacio: sólo se pierde la rapidez */ }
}
async function leerCopia(uid) {
  try { const r = await (await caches.open(COPIA)).match('./datos-locales'), c = r && await r.json(); return c && c.uid === uid && Array.isArray(c.movs) ? c : null; } catch { return null; }
}
/* Al cerrar sesión no queda nada en este teléfono. */
async function borrarLocal() {
  try { if (conRecordatorios()) { const r = await navigator.serviceWorker.ready, b = await r.pushManager.getSubscription(); if (b) { await sb.from('buzones').delete().eq('endpoint', b.endpoint); await b.unsubscribe(); } } } catch { /* sin red */ }
  try { await caches.delete(COPIA); } catch { /* no había */ }
  try { for (const k of Object.keys(localStorage)) if (/^mf_(aj$|foto_|candado|recordar)/.test(k)) localStorage.removeItem(k); } catch { /* sin almacenamiento */ }
}
/* Sin internet la sesión no se puede renovar, pero la copia sí se puede ver. */
function usuarioLocal() { try { const s = JSON.parse(leer(`sb-${new URL(SUPA_URL).hostname.split('.')[0]}-auth-token`) || 'null'); return (s && s.user) || null; } catch { return null; } }

/* Cambios hechos aquí con datos viejos + cambios hechos en otro aparato: se quedan los dos. */
const esMapa = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
function fusionar(base, mio, suyo) {
  const r = { ...suyo };
  for (const k of new Set([...Object.keys(base || {}), ...Object.keys(mio || {})])) {
    const a = JSON.stringify((base || {})[k]), b = JSON.stringify(mio[k]);
    if (a === b) continue; // aquí no se tocó
    if (esMapa(mio[k]) && esMapa(suyo[k])) r[k] = fusionar(esMapa((base || {})[k]) ? base[k] : {}, mio[k], suyo[k]);
    else if (mio[k] === undefined) delete r[k];
    else r[k] = mio[k];
  }
  return r;
}

/* ── Candado: huella, rostro o PIN del teléfono al abrir ────────────────── */
const datosCandado = () => { try { const c = JSON.parse(leer('mf_candado') || 'null'); return c && E.usuario && c.uid === E.usuario.id ? c : null; } catch { return null; } };
let ocultaDesde = 0;
function cerrarCandado() {
  if (!datosCandado() || $('#candado')) return;
  const d = document.createElement('div');
  d.id = 'candado'; d.className = 'candado'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-label', 'Mis Finanzas está con candado');
  d.innerHTML = `<div><img class="logo" src="icono.svg?v=25" alt=""><h1>Hola${miNombre() ? `, ${esc(miNombre().split(' ')[0])}` : ''}</h1><button class="btn primario ancho" data-acc="abrirCandado">${ic('i-candado')}Abrir con ${LLAVE}</button><p id="cdError" class="texto-2 peq" role="alert"></p><button class="btn ancho liso" data-acc="cerrarSesion">Cerrar sesión</button></div>`;
  document.documentElement.classList.add('con-candado'); document.body.append(d);
}
async function abrirCandado() {
  const c = datosCandado(), quita = () => { document.documentElement.classList.remove('con-candado'); const d = $('#candado'); if (d) d.remove(); };
  if (!c) return quita();
  try {
    await navigator.credentials.get({ publicKey: { challenge: crypto.getRandomValues(new Uint8Array(32)), rpId: location.hostname, allowCredentials: [{ type: 'public-key', id: aBytes(c.id), transports: ['internal'] }], userVerification: 'required', timeout: 60000 } });
    quita();
  } catch { const p = $('#cdError'); if (p) p.textContent = 'No se pudo comprobar. Intenta otra vez.'; }
}
async function ponerCandado() {
  if (datosCandado()) { guardar('mf_candado', null); repintar(); avisar('Candado quitado'); return; }
  if (E.demo) { avisar('Eso funciona con tu cuenta'); return; }
  try {
    const k = await navigator.credentials.create({ publicKey: { challenge: crypto.getRandomValues(new Uint8Array(32)), rp: { name: 'Mis Finanzas', id: location.hostname }, user: { id: crypto.getRandomValues(new Uint8Array(16)), name: 'Candado de este teléfono', displayName: 'Candado de este teléfono' },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }], authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' }, timeout: 60000 } });
    guardar('mf_candado', JSON.stringify({ uid: E.usuario.id, id: aTexto(k.rawId) }));
    repintar(); avisar('Listo: se pedirá al abrir la app');
  } catch (e) { avisar(cancelo(e) ? 'No se puso el candado' : 'Este aparato no tiene huella, rostro o PIN disponible'); }
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') { ocultaDesde = Date.now(); return; }
  if (ocultaDesde && Date.now() - ocultaDesde > 60000) cerrarCandado();
});

/* ── Categorías propias ─────────────────────────────────────────────────── */
let catsBase = null, catsPuestas = '', deFabrica = null;
const deBase = () => (catsBase = catsBase || Object.keys(CATS)), COLORES_CAT = ['#e34948', '#eb6834', '#d99400', '#6b8e23', '#1baf7a', '#0e9bb5', '#2a78d6', '#6250d6', '#e0679a', '#a0662b'];
const FIJAS = ['otros', 'propias', 'ingreso']; // la app las necesita tal cual
/* Se suman a las de siempre con su color y el dibujo que elegiste; así toda la app las trata igual. */
function ponerCats() {
  const base = deBase(), s0 = JSON.stringify([E.aj.cats || [], E.aj.catsN || {}]);
  if (s0 === catsPuestas) return;
  catsPuestas = s0;
  const dib = (k) => document.getElementById('c-' + k);
  if (!deFabrica) deFabrica = Object.fromEntries(base.map((k) => [k, { ...CATS[k], svg: dib(k) ? dib(k).innerHTML : '' }]));
  for (const k of base) {
    const o = FIJAS.includes(k) ? {} : (E.aj.catsN || {})[k] || {}, f = deFabrica[k];
    CATS[k].n = o.n ? String(o.n).slice(0, 24) : f.n; CATS[k].c = esMio(o.c) ? o.c : f.c;
    if (dib(k)) dib(k).innerHTML = (deFabrica[o.ic] || f).svg;
  }
  for (const k of Object.keys(CATS)) if (!base.includes(k)) { delete CATS[k]; const i = CATS_GASTO.indexOf(k); if (i >= 0) CATS_GASTO.splice(i, 1); const s = document.getElementById('c-' + k); if (s) s.remove(); }
  for (const x of E.aj.cats || []) {
    if (!/^x[a-z0-9]{4,20}$/.test(x.id) || !esMio(x.c) || !deBase().includes(x.ic)) continue;
    CATS[x.id] = { n: String(x.n).slice(0, 24), c: x.c };
    CATS_GASTO.splice(CATS_GASTO.indexOf('otros'), 0, x.id);
    const s = document.getElementById('c-' + x.ic).cloneNode(true); s.id = 'c-' + x.id; s.innerHTML = deFabrica[x.ic].svg;
    document.getElementById('c-' + x.ic).after(s);
  }
}
function hojaCat(id, para) {
  const deSiempre = !!id && deBase().includes(id), o = (E.aj.catsN || {})[id] || {};
  const x = deSiempre ? { n: CATS[id].n, c: CATS[id].c, ic: o.ic || id } : (E.aj.cats || []).find((y) => y.id === id) || { n: '', c: COLORES_CAT[(E.aj.cats || []).length % 10], ic: 'compras' };
  E.edCt = { id, c: x.c, ic: x.ic, para };
  abrirHoja(`${cabHoja(id ? 'Editar categoría' : 'Nueva categoría')}
    <label class="campo"><span>Nombre</span><input id="ctN" value="${esc(x.n)}" placeholder="Ej. mascota, hijos, negocio" maxlength="24" autocomplete="off"></label>
    <h4>Dibujo</h4><div class="iconos-ct" id="ctIc">${deBase().filter((k) => !['otros', 'propias'].includes(k)).map((k) => `<button data-acc="ctPon" data-k="ic" data-v="${k}" class="${k === x.ic ? 'on' : ''}" aria-label="${esc(CATS[k].n)}"><svg viewBox="0 0 24 24" aria-hidden="true">${deFabrica[k].svg}</svg></button>`).join('')}</div>
    <h4>Color</h4><div class="colores" id="ctC">${[...(COLORES_CAT.includes(x.c) ? [] : [x.c]), ...COLORES_CAT].map((c) => `<button data-acc="ctPon" data-k="c" data-v="${c}" class="${c === x.c ? 'on' : ''}" style="--p:${c}" aria-label="Color ${c}"></button>`).join('')}</div>
    <button class="btn primario ancho" style="margin-top:20px" data-acc="guardarCat">Guardar</button>
    ${deSiempre ? (Object.keys(o).length ? '<button class="btn ancho liso" data-acc="catOriginal">Volver a la original</button>' : '') : id ? '<button class="btn ancho liso peligro" data-acc="borrarCat">Quitar</button>' : ''}`);
}
function hojaCats() {
  const L = CATS_GASTO.filter((k) => !FIJAS.includes(k)), n = {};
  for (const m of E.movs) n[m.cat] = (n[m.cat] || 0) + 1;
  abrirHoja(`${cabHoja('Categorías')}<p class="texto-2" style="margin-top:0">Toca una para cambiarle el nombre, el color o el dibujo.</p>
    <button class="btn primario ancho" style="margin-bottom:14px" data-acc="nuevaCat">${ic('i-mas')}Nueva categoría</button>
    <div class="tarjeta plana lisa">${L.map((k) => `<button class="fila" data-acc="editarCat" data-id="${esc(k)}"><span class="cat-ic" style="--c:${esc(CATS[k].c)}">${ic('c-' + k)}</span><span class="cuerpo"><span class="t1">${esc(CATS[k].n)}</span><span class="t2">${n[k] || 0} ${n[k] === 1 ? 'movimiento' : 'movimientos'}</span></span>${ic('i-der')}</button>`).join('')}</div>`);
}

/* ── Préstamos: dices cuánto debes hoy y lo demás se cuenta solo ────────── */
const diaEn = (k, dia) => { const [y, m] = k.split('-').map(Number); return `${k}-${pad(Math.min(dia, new Date(y, m, 0).getDate()))}`; };
/* Pagos que ya vencieron desde el día en que se anotó cuánto faltaba. */
function deudaHoy(x, hoyS = iso(hoy())) {
  let falta = x.falta;
  for (let k = mesDe(x.al), i = 0; k <= mesDe(hoyS) && falta > 0 && i < 600; k = mesMas(k, 1), i++) { const f = diaEn(k, x.dia); if (f > x.al && f <= hoyS) falta = redondo(falta - x.cuota); }
  falta = Math.max(0, falta);
  const n = Math.ceil(falta / x.cuota - 1e-9);
  let k = mesDe(hoyS); if (diaEn(k, x.dia) <= hoyS) k = mesMas(k, 1);
  return { falta, pagos: n, sigue: falta ? diaEn(k, x.dia) : null, fin: falta ? diaEn(mesMas(k, n - 1), x.dia) : null };
}
/* Los pagos que vienen; si el banco ya avisa ese mismo cobro cada mes, no se cuenta dos veces. */
function pagosDeuda(desde, hasta) {
  const out = [], R = recurrentes();
  for (const x of E.aj.deudas || []) {
    if (R.some((r) => Math.abs(r.monto - x.cuota) <= Math.max(2, x.cuota * 0.01) && Math.abs(r.dia - x.dia) <= 4)) continue;
    const d = deudaHoy(x);
    for (let i = 0, f = d.sigue, falta = d.falta; i < d.pagos && f < hasta; i++, f = diaEn(mesMas(mesDe(f), 1), x.dia)) { const m = Math.min(x.cuota, falta); falta = redondo(falta - m); if (f >= desde) out.push({ deuda: x.id, nombre: x.n, cat: 'servicios', monto: m, f, van: d.pagos - i }); }
  }
  return out;
}
function bloqueDeudas() {
  const D = (E.aj.deudas || []).map((x) => ({ ...x, ...deudaHoy(x) }));
  if (!D.length) return '';
  return `<div class="seccion"><h2>Préstamos</h2><button class="enlace" data-acc="nuevaDeuda">Agregar</button></div>
    ${D.map((x) => { const pc = x.total ? Math.min(100, ((x.total - x.falta) / x.total) * 100) : 0; return `<button class="tarjeta compra-m" style="--c:var(--dato)" data-acc="editarDeuda" data-id="${esc(x.id)}"><span class="arriba"><span class="cat-ic">${ic('i-cartera')}</span><span><b>${esc(x.n)}</b><small>${x.falta ? `${fmt(x.cuota)} cada mes, el día ${x.dia}` : 'Terminaste de pagar'}</small></span></span>
      <span class="tope" style="height:9px"><i style="width:${pc.toFixed(1)}%"></i></span><span class="abajo"><span>${x.falta ? `${x.pagos} ${x.pagos === 1 ? 'pago' : 'pagos'}, hasta ${esc(fMes(mesDe(x.fin)))}` : ''}</span><span>Faltan <b class="num">${fmt(x.falta)}</b></span></span></button>`; }).join('')}`;
}
function hojaDeuda(id) {
  const x = (E.aj.deudas || []).find((y) => y.id === id);
  abrirHoja(`${cabHoja(x ? x.n : 'Agregar préstamo')}
    <label class="campo"><span>¿Qué es?</span><input id="deN" value="${esc(x ? x.n : '')}" placeholder="Ej. coche, préstamo del banco, mi hermana" maxlength="40" autocomplete="off"></label>
    <label class="campo"><span>¿Cuánto debes hoy?</span><input id="deF" inputmode="decimal" value="${x ? deudaHoy(x).falta : ''}" placeholder="$0" autocomplete="off"></label>
    <div class="dos"><label class="campo"><span>Pagas cada mes</span><input id="deC" inputmode="decimal" value="${x ? x.cuota : ''}" placeholder="$0" autocomplete="off"></label>
      <label class="campo"><span>El día</span><input id="deD" inputmode="numeric" value="${x ? x.dia : ''}" placeholder="15" autocomplete="off"></label></div>
    <p class="texto-3 peq">Cada mes se descuenta solo. Si das un pago extra, entra aquí y corrige cuánto debes.</p>
    <button class="btn primario ancho" data-acc="guardarDeuda" data-id="${esc(id || '')}">Guardar</button>${x ? `<button class="btn ancho liso peligro" data-acc="borrarDeuda" data-id="${esc(id)}">Quitar</button>` : ''}`);
}

/* ── Recordatorios: avisa un día antes, aunque la app esté cerrada ──────── */
const LLAVE_AVISOS = 'BL7hDOfjq_EeOdNCzmD6BwKsyceuEKc9TInvqGULy7Le38rFibFBGNwc1gxLH3ZszLqFCaoia3LZGVLIIeldtWA';
const puedeAvisar = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const conRecordatorios = () => leer('mf_recordar') === '1' && 'Notification' in window && Notification.permission === 'granted';
/* Lo que se va a recordar en los próximos 40 días. Es lo único que se sube para esto. */
function hacerAgenda() {
  const h = iso(hoy()), fin = iso(sumaDias(hoy(), 40)), dias = {};
  const pon = (f, t) => { const a = iso(sumaDias(fecha(f), -1)); if (a >= h) crea(dias, a, []).push(t); };
  for (const c of cargosPrevistos(h, fin)) if (c.f > h) pon(c.f, `${c.nombre} ${fmtMX.format(Math.round(c.monto))}`);
  const P = pagosDeTarjeta(fin).map((x) => ({ a: iso(sumaDias(fecha(x.f), -2)), t: `Paga tu ${fichaTarjeta(x.tj).nombre}`, c: `${fmtMX.format(Math.round(x.monto))}, a más tardar el ${fDia(x.f)}` })).filter((x) => x.a >= h).map((x) => ({ f: x.a, t: x.t, c: x.c }));
  return [...Object.entries(dias).map(([f, L]) => ({ f, t: L.length === 1 ? 'Mañana se cobra' : `Mañana se cobran ${L.length} pagos`, c: L.slice(0, 4).join(' · ').slice(0, 180) })), ...P].sort((a, b) => a.f.localeCompare(b.f)).slice(0, 60);
}
async function subirAgenda() {
  if (E.demo || !conRecordatorios()) return;
  try { const a = hacerAgenda(), s = JSON.stringify(a); if (s === E.agendaSubida) return; const { error } = await sb.from('agendas').upsert({ user_id: E.usuario.id, items: a, actualizado: new Date().toISOString() }); if (!error) E.agendaSubida = s; } catch { /* sin red: la próxima vez */ }
}
async function ponerRecordatorios() {
  if (E.demo) { avisar('Eso funciona con tu cuenta'); return; }
  if (conRecordatorios()) {
    guardar('mf_recordar', null);
    try { const r = await navigator.serviceWorker.ready, s = await r.pushManager.getSubscription(); if (s) { await sb.from('buzones').delete().eq('endpoint', s.endpoint); await s.unsubscribe(); } await sb.from('agendas').delete().eq('user_id', E.usuario.id); } catch { /* ya no estaba */ }
    repintar(); avisar('Ya no te aviso en este aparato'); return;
  }
  if (esIOS() && !esApp()) { avisar('En iPhone, primero ponla en tu pantalla de inicio y actívalo desde ahí'); return; }
  if (!puedeAvisar()) { avisar('Este navegador no permite avisos'); return; }
  if (await Notification.requestPermission() !== 'granted') { avisar('Sin permiso de notificaciones no puedo avisarte'); return; }
  try {
    const r = await navigator.serviceWorker.ready, s = (await r.pushManager.getSubscription()) || await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: aBytes(LLAVE_AVISOS) }), j = s.toJSON();
    const { error } = await sb.from('buzones').upsert({ endpoint: j.endpoint, user_id: E.usuario.id, p256dh: j.keys.p256dh, auth: j.keys.auth });
    if (error) throw error;
    guardar('mf_recordar', '1'); E.agendaSubida = null; await subirAgenda();
    await llamar('recordar', { prueba: true });
    repintar(); avisar('Listo: te acaba de llegar uno de prueba');
  } catch { avisar('No se pudieron activar. Intenta otra vez.'); }
}

const idNuevo = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), (b) => b.toString(16).padStart(2, '0')).join('');
const ACC_EXTRAS = {
  abrirCandado, ponerCandado, ponerRecordatorios,
  misCats: hojaCats,
  nuevaCat: (d) => hojaCat(null, d.id),
  editarCat: (d) => hojaCat(d.id),
  ctPon: (d, b) => { E.edCt[d.k] = d.v; b.parentElement.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); },
  guardarCat: () => {
    const n = $('#ctN').value.trim(), { id, c, ic: dib, para } = E.edCt;
    if (!n) { $('#ctN').focus(); return; }
    if (Object.entries(CATS).some(([k, x]) => k !== id && x.n.toLowerCase() === n.toLowerCase())) { avisar('Ya tienes una con ese nombre'); return; }
    const nid = id || 'x' + idNuevo();
    if (id && deBase().includes(id)) { const f = deFabrica[id], o = {}; if (n !== f.n) o.n = n; if (c !== f.c) o.c = c; if (dib !== id) o.ic = dib; E.aj.catsN = { ...(E.aj.catsN || {}), [id]: o }; if (!Object.keys(o).length) delete E.aj.catsN[id]; } else E.aj.cats = id ? E.aj.cats.map((x) => (x.id === id ? { id, n, c, ic: dib } : x)) : [...(E.aj.cats || []), { id: nid, n, c, ic: dib }];
    guardarAjustes(); preparar();
    if (para) ACC.ponerCat({ id: para, cat: nid }); else { hojaCats(); repintar(); }
  },
  catOriginal: () => { delete E.aj.catsN[E.edCt.id]; guardarAjustes(); preparar(); hojaCats(); repintar(); },
  // Lo que estaba en ella vuelve a la categoría que le había tocado sola.
  borrarCat: () => { const { id } = E.edCt; conDeshacer('Categoría quitada', () => { E.aj.cats = E.aj.cats.filter((x) => x.id !== id); delete E.aj.presupuestos[id]; for (const o of [E.aj.reglas]) for (const k of Object.keys(o)) if (o[k] === id) delete o[k]; for (const c of Object.values(E.aj.cambios)) if (c.cat === id) delete c.cat; for (const m of E.aj.manuales) if (m.cat === id) m.cat = 'otros'; }); },
  nuevaDeuda: () => hojaDeuda(),
  editarDeuda: (d) => hojaDeuda(d.id),
  guardarDeuda: (d) => {
    const n = $('#deN').value.trim(), falta = numero($('#deF').value), cuota = numero($('#deC').value), dia = Math.min(31, Math.max(1, parseInt($('#deD').value, 10) || 0));
    if (!n || !(falta > 0) || !(cuota > 0) || !parseInt($('#deD').value, 10)) { avisar('Falta el nombre, cuánto debes, cuánto pagas o el día'); return; }
    if (falta / cuota > 480) { avisar('Con ese pago tardarías más de 40 años: revisa las cantidades'); return; }
    conDeshacer('Préstamo guardado', () => { const v = (E.aj.deudas || []).find((x) => x.id === d.id), x = { id: d.id || idNuevo(), n, falta, cuota, dia, al: iso(hoy()), total: Math.max(falta, v ? v.total : 0) }; E.aj.deudas = [...(E.aj.deudas || []).filter((y) => y.id !== x.id), x]; });
  },
  borrarDeuda: (d) => conDeshacer('Préstamo quitado', () => { E.aj.deudas = E.aj.deudas.filter((x) => x.id !== d.id); }),
};
