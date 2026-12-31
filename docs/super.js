/* Mis Finanzas — dónde sale más barato el súper, la farmacia y los aparatos. Precios por tienda de «Quién es Quién en los
   Precios» (Profeco), en archivos por municipio: tu lista y tu lugar no salen del teléfono. Se carga antes que app.js. */
'use strict';

const llanoS = (t) => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const medS = (v) => { const s = [...v].sort((a, b) => a - b), i = s.length >> 1; return s.length ? (s.length % 2 ? s[i] : (s[i - 1] + s[i]) / 2) : 0; };
const POR_KM = 2.2; // gasolina de ida o de vuelta, por kilómetro
/* Un producto: [id, producto, presentación, marca, categoría, precio normal en el país, en cuántas tiendas se vio] */
const CORTO = { 'Leche Ultrapasteurizada': 'Leche', 'Carne Pollo': 'Pollo', 'Detergente P/ropa': 'Detergente para ropa', 'Pan de Caja': 'Pan de caja' };
const nomP = (p) => [CORTO[p[1]] || p[1], p[3].split('.')[0]].filter(Boolean).join(' ').replace(/_/g, '-');
const preP = (p) => p[2].replace(/\. No Retornable/i, '').replace(/\.$/, '').replace(/\b(Kg|Gr|Lt|Ml|Mg)\.?(?=\W|$)/g, (x) => x.replace('.', '').toLowerCase());
/* Todas las palabras deben estar; primero lo que empieza igual y lo que más tiendas venden. */
function buscarProd(q, P, max = 30) {
  const T = llanoS(q).split(/[^a-z0-9.]+/).filter(Boolean).map((t) => (t.length > 4 ? t.replace(/([^aeiou])es$|([aeiou])s$/, '$1$2') : t));
  if (!T.length) return [];
  const R = [];
  for (const p of P) {
    const cor = llanoS(CORTO[p[1]] || p[1]), a = ` ${cor} ${llanoS(p[1])}`, todo = `${a} ${llanoS(p[3]).replace(/_/g, ' ')} ${llanoS(p[2])}`;
    if (T.every((t) => todo.includes(' ' + t) || (t.length > 3 && todo.includes(t)))) R.push([(a.startsWith(' ' + T[0]) ? 1000 : 0) + (T.every((t) => a.includes(' ' + t)) ? 500 : 0) + p[6] + (cor === T.join(' ') || cor.replace(/e?s$/, '') === T.join(' ') ? 800 : 0), p]);
  }
  return R.sort((x, y) => y[0] - x[0]).slice(0, max).map((x) => x[1]);
}
/* Las tiendas a tu alcance, con sus precios: pr[id] = [[tienda, precio], …] */
function juntarZonas(Z, lat, lon, tope) {
  const T = [], pr = new Map();
  for (const z of Z) {
    const m = z.t.map(([c, n, dir, la, lo, f]) => { const km = distKm(lat, lon, la, lo) * 1.3; return km <= tope ? T.push({ i: T.length, c, n, dir, la, lo, f, km }) - 1 : -1; });
    for (const [id, v] of Object.entries(z.p)) for (let i = 0; i < v.length; i += 2) if (m[v[i]] >= 0) { let x = pr.get(id); if (!x) pr.set(id, (x = [])); x.push([m[v[i]], v[i + 1]]); }
  }
  return { T, pr };
}
/* Lo que cuesta tu lista en cada tienda. Lo que una tienda no tiene se cuenta al precio normal de tu zona, para que
   ninguna parezca barata sólo porque le faltan cosas; y con menos de la mitad de la lista, ni se enseña. */
function compararLista(L, S) {
  const M = L.map(([id, n]) => { const v = S.pr.get(id) || []; return { id, n, normal: medS(v.map((x) => x[1])), v: new Map(v) }; }).filter((x) => x.normal > 0);
  const normal = M.reduce((a, x) => a + x.normal * x.n, 0), min = Math.max(1, Math.ceil(M.length / 2));
  const R = S.T.map((t) => { let total = 0, tiene = 0; for (const x of M) { const p = x.v.get(t.i); if (p) tiene++; total += (p || x.normal) * x.n; } return { t, total, tiene, costo: total + 2 * POR_KM * t.km }; })
    .filter((r) => r.tiene >= min).sort((a, b) => a.costo - b.costo);
  // Dos tiendas: cada cosa donde esté más barata, si de verdad paga la vuelta extra.
  let par = null;
  const C = R.slice(0, 30);
  if (M.length >= 4) for (let i = 0; i < C.length; i++) for (let j = i + 1; j < C.length; j++) {
    const a = C[i].t, b = C[j].t; let total = 0;
    for (const x of M) total += Math.min(x.v.get(a.i) || x.normal, x.v.get(b.i) || x.normal) * x.n;
    const costo = total + 2 * POR_KM * Math.max(a.km, b.km) + 2 * POR_KM * Math.min(3, Math.min(a.km, b.km));
    if (!par || costo < par.costo) par = { a, b, total, costo };
  }
  if (par && R[0].costo - par.costo < 25) par = null;
  return { M, normal, R, par, sin: L.length - M.length };
}
/* Qué tan cara es cada cadena: el mismo producto contra lo normal de tu zona, promediado en todo lo que venden igual. */
function nivelCadenas(S, minimo = 40) {
  const C = {};
  for (const v of S.pr.values()) {
    if (v.length < 4) continue;
    const m = medS(v.map((x) => x[1])), g = {};
    for (const [t, p] of v) (g[S.T[t].c] = g[S.T[t].c] || []).push(p / m);
    if (Object.keys(g).length < 2) continue;
    for (const [c, L] of Object.entries(g)) (C[c] = C[c] || []).push(L.reduce((a, x) => a + x, 0) / L.length);
  }
  return Object.entries(C).filter(([, L]) => L.length >= minimo).map(([c, L]) => ({ c, r: L.reduce((a, x) => a + x, 0) / L.length - 1, n: L.length })).sort((a, b) => a.r - b.r);
}
/* ¿Es buen precio? Contra lo que cobran hoy cerca de ti. */
function veredictoP(precio, v) {
  const s = v.map((x) => x[1]).sort((a, b) => a - b), q = (p) => s[Math.min(s.length - 1, Math.floor(p * s.length))], m = medS(s);
  if (precio <= s[0]) return { k: 'si', t: 'Muy buen precio', m };
  if (precio <= q(0.3)) return { k: 'si', t: 'Buen precio', m };
  if (precio <= m * 1.03) return { k: 'justo', t: 'Precio normal', m };
  return { k: 'no', t: 'Está caro', m };
}
const MARCAS_S = [['Walmart', /wal ?mart/], ['Bodega Aurrera', /aurrera/], ['Soriana Híper', /soriana/], ['Chedraui', /chedraui/], ['La Comer', /la ?comer/], ['Fresko', /fresko/], ['H-E-B', /\bh ?e ?b\b/], ['Sumesa', /sumesa/], ['Ley', /\bley\b/], ['Oxxo', /\boxxo\b(?! ?gas)/], ['7 Eleven', /(7|seven).?eleven/], ['Farmacia Guadalajara', /farm.*guadalajara/], ['Farmacias del Ahorro', /farm.*ahorro/], ['Benavides', /benavides/], ['Farmacias de Similares', /similares/]];
const cadenaDe = (nombre) => { const t = llanoS(nombre).replace(/[-.*]/g, ' '), x = MARCAS_S.find(([, r]) => r.test(t)); return x ? x[0] : null; };
/* Dónde compras tú y cuánto al mes, de tus últimos 90 días. */
function tusCadenas() {
  const g = {}, d = iso(sumaDias(hoy(), -90));
  for (const m of E.movs) { if (m.f < d) break; const c = esGasto(m) && (m.cat === 'super' || m.cat === 'salud' || m.cat === 'compras') && cadenaDe(`${m.nombre} ${m.c}`); if (c) g[c] = (g[c] || 0) + m.m / 3; }
  return Object.entries(g).map(([c, v]) => ({ c, v })).sort((a, b) => b.v - a.v);
}

/* ── Datos ──────────────────────────────────────────────────────────────── */
const bajaS = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error('precios'); return r.json(); };
async function cargarIndice() { if (!E.suI) E.suI = await bajaS('precios/indice.json'); return E.suI; }
async function cargarSuper() {
  const I = await cargarIndice(), G = lugarGas(), v = `?a=${I.al}`;
  if (!E.suP) { E.suP = await bajaS('precios/productos.json' + v); E.suM = new Map(E.suP.map((p) => [p[0], p])); }
  const k = `${G.lat},${G.lon}`;
  if (!E.su || E.su.k !== k) {
    const lejos = ([, , , a, b, c, d]) => distKm(G.lat, G.lon, Math.min(c, Math.max(a, G.lat)), Math.min(d, Math.max(b, G.lon))) * 1.3;
    let S = null;
    for (const tope of [8, 16, 30]) {
      const Z = I.zonas.map((z) => [lejos(z), z[0]]).filter((z) => z[0] <= tope).sort((a, b) => a[0] - b[0]).slice(0, 9);
      S = juntarZonas(await Promise.all(Z.map((z) => bajaS(`precios/z/${z[1]}.json${v}`))), G.lat, G.lon, tope); S.tope = tope;
      if (S.T.filter((t) => ['Walmart', 'Soriana Híper', 'Bodega Aurrera', 'Chedraui', 'Ley', 'H-E-B', 'La Comer'].includes(t.c)).length >= 4) break;
    }
    E.su = { ...S, k, niv: nivelCadenas(S) };
  }
  return E.su;
}
async function historiaP(id) { if (!E.suH) E.suH = await bajaS(`precios/historia.json?a=${E.suI.al}`); return { meses: E.suH.meses, v: E.suH.p[id] || null }; }

/* ── Tu lista ───────────────────────────────────────────────────────────── */
const lista = () => E.aj.lista || [];
const ponLista = (L) => { E.aj.lista = L.slice(0, 80); guardarAjustes(); };
const enLista = (id) => lista().find((x) => x[0] === id);
const esLibre = (id) => id.startsWith('t:');
const nomL = (id) => { if (esLibre(id)) return id.slice(2); const p = E.suM && E.suM.get(id); return p ? nomP(p) : 'Producto que ya no se mide'; };
function sumarLista(id, d) {
  const L = lista().map((x) => [...x]), x = L.find((y) => y[0] === id);
  if (x) x[1] = Math.min(99, x[1] + d); else if (d > 0) L.push([id, 1]);
  ponLista(L.filter((y) => y[1] > 0));
}
const kmTxt = (k) => (k < 1 ? 'a menos de 1 km' : `a ${k.toFixed(1)} km`);
const sucursal = (t) => { const s = t.n.replace(/\(\d+\)|\bsucursal\b/gi, ' ').replace(/\s+/g, ' ').trim(), r = s.replace(new RegExp('^(' + ['wal ?-?mart( express)?', 'bodega aurrera( express)?', '(mega |mercado )?soriana( hiper| super| mercado)?', 'chedraui( selecto)?', 'h\\.?e\\.?b\\.?', 'la comer', 'farmacias?( guadalajara| del ahorro| benavides| de similares)?'].join('|') + ')\\b\\.?', 'i'), '').trim(); return r.length > 2 ? r : (t.dir.match(/Col\. ([^.]+)/) || [])[1] || t.dir.split('.')[0]; };
const mapaS = (t) => `https://www.google.com/maps/dir/?api=1&destination=${t.la},${t.lo}`;

/* ── Pantalla ───────────────────────────────────────────────────────────── */
function vistaSuper() {
  const G = lugarGas(), cab = `<header class="encabezado con-volver"><button class="icono-btn" data-acc="atras" aria-label="Regresar">${ic('i-izq')}</button><div><h1>Súper más barato</h1><div class="sub">También farmacia, aparatos y papelería</div></div></header>`;
  if (!G) { setTimeout(ciudadesS, 0); return `${cab}<div class="tarjeta su-ini"><span class="ic">${ic('c-super')}</span><h2>¿Dónde compras?</h2><p class="texto-2">Comparo el mismo producto en las tiendas cerca de ti.</p><button class="btn primario ancho" data-acc="gasAqui">${ic('i-buscar')}Usar mi ubicación</button>
    <label class="campo" style="margin-top:14px"><span>O elige tu ciudad</span><select id="suCd"><option value="">Elegir…</option></select></label><p class="texto-3 peq" style="margin:0">Tu lugar y tu lista se quedan en tu teléfono y en tu cuenta.</p></div>`; }
  setTimeout(pintarSuper, 0);
  return `${cab}<label class="buscador">${ic('i-buscar')}<input id="suQ" type="search" placeholder="Leche, paracetamol, licuadora…" autocomplete="off" enterkeyhint="search" aria-label="Buscar un producto" value="${esc(E.suQ || '')}"><button data-acc="suLimpia" aria-label="Borrar búsqueda" ${E.suQ ? '' : 'hidden'}>${ic('i-x')}</button></label>
    <div id="suR" aria-live="polite">${E.su ? cuerpoSuper() : '<p class="texto-3 centro" style="margin:40px 0">Trayendo los precios de tu zona…</p>'}</div>`;
}
async function ciudadesS() {
  try {
    const I = await cargarIndice(), s = $('#suCd'); if (!s) return;
    s.innerHTML = '<option value="">Elegir…</option>' + I.zonas.filter((z) => z[7] >= 8).sort((a, b) => a[2].localeCompare(b[2]) || a[1].localeCompare(b[1])).map((z) => `<option value="${z[0]}">${esc(z[2] === 'Ciudad de México' ? `CDMX, ${z[1]}` : `${z[1]}, ${z[2]}`)}</option>`).join('');
    s.onchange = () => { const z = I.zonas.find((x) => x[0] === s.value); if (z) { guardar('mf_gas', JSON.stringify({ lat: (z[3] + z[5]) / 2, lon: (z[4] + z[6]) / 2, n: z[1] })); repintar(); } };
  } catch { avisar('No pude traer las ciudades. Revisa tu internet.'); }
}
async function pintarSuper() {
  try { await cargarSuper(); } catch { const c = $('#suR'); if (c) c.innerHTML = `${vacio('i-alerta', 'No pude traer los precios', 'Revisa tu internet')}<button class="btn ancho" data-acc="super">Intentar otra vez</button>`; return; }
  const c = $('#suR'); if (c) c.innerHTML = cuerpoSuper();
}
function filaProd(p) {
  const v = E.su.pr.get(p[0]), x = enLista(p[0]), min = v && v.reduce((a, y) => (y[1] < a[1] ? y : a)), t = min && E.su.T[min[0]];
  return `<div class="fila su-p"><button class="cuerpo" data-acc="suVer" data-id="${p[0]}"><span class="t1">${esc(nomP(p))}</span><span class="t2">${esc(preP(p))}</span><span class="t2">${min ? `<b class="baja">${fmt2(min[1])}</b> en ${esc(t.c)}` : 'Sin precio en tu zona'}</span></button>
    ${x ? `<span class="su-n"><button data-acc="suMenos" data-id="${p[0]}" aria-label="Quitar uno">−</button><b>${x[1]}</b><button data-acc="suMas" data-id="${p[0]}" aria-label="Agregar otro">+</button></span>` : `<button class="su-mas" data-acc="suMas" data-id="${p[0]}" aria-label="Agregar ${esc(nomP(p))} a mi lista">${ic('i-mas')}</button>`}</div>`;
}
function cuerpoSuper() {
  const S = E.su, q = (E.suQ || '').trim(), L = lista(), al = fDiaLargo(E.suI.al).replace(/^\S+ /, ''), G = lugarGas();
  const pie = `<button class="enlace mas-p" data-acc="suLugar">${G.n ? `Estás viendo ${esc(G.n)} · cambiar` : 'Cambiar de lugar'}</button><p class="texto-3 peq">Precios que Profeco tomó en tiendas, hasta el ${esc(al)}. Sirven para saber quién vende más barato; el de hoy puede ser otro.</p>`;
  if (!S.T.length) return vacio('c-super', 'Profeco no mide precios cerca de aquí', 'Prueba con la ciudad más cercana') + pie;
  if (q) {
    const R = buscarProd(q, E.suP, 40).sort((a, b) => !!S.pr.get(b[0]) - !!S.pr.get(a[0])).slice(0, 25);
    return `${R.length ? `<div class="tarjeta plana su-lista">${R.map(filaProd).join('')}</div>` : vacio('i-buscar', 'Profeco no mide ese producto', 'Prueba con una palabra más corta')}
      <button class="btn ancho" style="margin-top:12px" data-acc="suTexto">${ic('i-mas')}Anotar «${esc(q.slice(0, 40))}» sin precio</button>${L.length ? `<button class="btn primario ancho" style="margin-top:8px" data-acc="suLimpia">Ver mi lista (${L.length})</button>` : ''}`;
  }
  if (!L.length) return `<div class="tarjeta su-ini"><h2>Arma tu lista</h2><p class="texto-2">Busca arriba lo que vas a comprar y te digo en qué tienda sale más barata toda junta.</p><button class="btn primario ancho" data-acc="suCanasta">${ic('c-super')}Empezar con lo básico</button></div>${cadenasHtml()}${pie}`;
  return `${resumenLista()}<div class="seccion"><h2>Tu lista</h2><button class="enlace" data-acc="suVaciar">Vaciar</button></div><div class="tarjeta plana su-lista">${L.map(([id, n]) => { const p = E.suM.get(id); return p ? filaProd(p) : `<div class="fila su-p"><span class="cuerpo"><span class="t1">${esc(nomL(id))}</span><span class="t2">Sin precio, sólo anotado</span></span><span class="su-n"><button data-acc="suMenos" data-id="${esc(id)}" aria-label="Quitar uno">−</button><b>${n}</b><button data-acc="suMas" data-id="${esc(id)}" aria-label="Agregar otro">+</button></span></div>`; }).join('')}</div>${cadenasHtml()}${pie}`;
}
function giroLista() { const f = lista().filter(([id]) => (E.suM.get(id) || [])[4] === 'Medicamentos').length; return f * 2 > lista().length ? 'farmacias' : 'super'; }
function resumenLista() {
  const X = compararLista(lista().filter(([id]) => !esLibre(id)), E.su), a = X.R[0];
  if (!a) return `<div class="tarjeta">${vacio('c-super', X.M.length ? 'Ninguna tienda cercana tiene la mitad de tu lista' : 'Agrega algo con precio', X.M.length ? 'Toca cada producto para ver dónde está' : 'Búscalo arriba')}</div>`;
  const ah = X.normal - a.total, cara = X.R.reduce((m, r) => Math.max(m, r.total), 0), tj = recomendar(giroLista(), a.total)[0];
  return `<div class="dictamen si su-d"><small>Tu lista sale más barata en</small><b>${esc(a.t.c)}</b><p>${esc(sucursal(a.t))}, ${kmTxt(a.t.km)}</p>
      <div class="su-tot"><span class="num">${fmt(a.total)}</span><span>${ah >= 1 ? `<b class="baja">${fmt(ah)} menos</b> de lo normal` : 'es lo normal en tu zona'}${cara - a.total >= 20 ? `<br>${fmt(cara - a.total)} menos que en la más cara` : ''}</span></div>
      <button class="btn primario ancho" data-acc="suIr" data-t="${a.t.i}">${ic('i-check')}Ir de compras</button></div>
    ${tj && tj.gana >= 1 ? `<p class="su-tj">${miniP(tj.F)}<span>Paga con tu <b>${esc(tj.F.nombre)}</b>: te regresa ${fmt(tj.gana)}</span></p>` : ''}
    ${X.par ? `<button class="llamado toda-l" data-acc="suIr" data-t="${X.par.a.i}" data-u="${X.par.b.i}"><span class="ic">${ic('c-transferencias')}</span><span><b>En dos tiendas ahorras ${fmt(a.costo - X.par.costo)} más</b><span>${esc(X.par.a.c)} y ${esc(X.par.b.c)}, ya contando la vuelta</span></span>${ic('i-der')}</button>` : ''}
    ${X.R.length > 1 ? `<div class="tarjeta plana su-otras">${X.R.filter((r, i, R) => i && R.findIndex((y) => y.t.c === r.t.c) === i).slice(0, 4).map((r) => `<button class="fila" data-acc="suIr" data-t="${r.t.i}"><span class="cuerpo"><span class="t1">${esc(r.t.c)}</span><span class="t2">${kmTxt(r.t.km)} · tiene ${r.tiene} de ${X.M.length}</span></span><span class="monto num">${fmt(r.total)}<small>${r.total > a.total ? `+${fmt(r.total - a.total)}` : 'más lejos'}</small></span></button>`).join('')}</div>` : ''}
    ${X.sin ? `<p class="texto-3 peq">${X.sin} sin precio en tu zona no ${X.sin === 1 ? 'entra' : 'entran'} en la cuenta.</p>` : ''}`;
}
function cadenasHtml() {
  const N = E.su.niv.filter((c) => !/Tradicional|Mercado p|Central de|Mueble|^Farmacia$|Papeler/i.test(c.c)); if (N.length < 3) return '';
  const T = tusCadenas(), mia = T.map((t) => ({ ...t, n: N.find((x) => x.c === t.c) })).find((t) => t.n), SUP = /walmart|aurrera|soriana|chedraui|comer|fresko|h-e-b|ley|sumesa|superisste|neto|aprecio|s mart/i, far = mia && /farm|benavides/i.test(mia.c);
  const G = N.filter((x) => (far ? /farm|benavides|similares/i : SUP).test(x.c)), M = (G.length >= 3 ? G : N).slice(0, 8), mej = M[0], max = Math.max(...M.map((x) => Math.abs(x.r)), 0.01);
  const ah = mia && mia.n.r - mej.r > 0.01 ? mia.v * (1 - (1 + mej.r) / (1 + mia.n.r)) : 0;
  return `<div class="seccion"><h2>${far ? 'Farmacias' : 'Tiendas'} de tu zona</h2><span class="texto-3 peq">contra lo normal</span></div><div class="tarjeta">
    ${mia ? `<p class="texto-2" style="margin:0 0 12px">${ah >= 10 ? `Gastas ${fmt(mia.v)} al mes en ${esc(mia.c)}. Lo mismo en ${esc(mej.c)} te costaría unos <b class="baja">${fmt(ah)} menos</b>.` : `${esc(mia.c)}, donde más compras, ya es de las baratas.`}</p>` : ''}
    <div class="su-cad">${M.map((x) => { const p = Math.round(x.r * 100); return `<div class="${mia && x.c === mia.c ? 'mia' : ''}"><span>${esc(x.c)}</span><i class="${p <= 0 ? 'b' : 'c'}" style="width:${Math.max(3, (Math.abs(x.r) / max) * 100).toFixed(0)}%"></i><b class="num ${p < 0 ? 'baja' : p > 0 ? 'sube' : ''}">${p > 0 ? '+' : p < 0 ? '−' : ''}${Math.abs(p)} %</b></div>`; }).join('')}</div>
    <p class="texto-3 peq" style="margin:12px 0 0">Mismo producto, misma marca y tamaño, en ${E.su.T.length} tiendas a menos de ${E.su.tope} km.</p></div>`;
}
/* Un producto: dónde está más barato, si subió y si el precio que viste es bueno. */
async function hojaProd(id) {
  const p = E.suM.get(id), S = E.su, v = [...(S.pr.get(id) || [])].sort((a, b) => a[1] - b[1] || S.T[a[0]].km - S.T[b[0]].km), x = enLista(id);
  const vistas = new Set(), V = v.filter(([t]) => !vistas.has(S.T[t].c) && vistas.add(S.T[t].c)).slice(0, 5);
  const otras = v.length ? E.suP.filter((o) => o[0] !== id && o[1] === p[1] && o[2] === p[2] && S.pr.get(o[0])).map((o) => ({ o, m: medS(S.pr.get(o[0]).map((y) => y[1])) })).filter((o) => o.m < medS(v.map((y) => y[1])) * 0.93).sort((a, b) => a.m - b.m).slice(0, 3) : [];
  abrirHoja(`${cabHoja(nomP(p))}<p class="texto-2" style="margin-top:-6px">${esc(preP(p))}</p>
    ${v.length ? `<div class="su-mm"><div><small>Más barato</small><b class="num baja">${fmt2(v[0][1])}</b></div><div><small>Lo normal</small><b class="num">${fmt2(medS(v.map((y) => y[1])))}</b></div><div><small>Más caro</small><b class="num">${fmt2(v[v.length - 1][1])}</b></div></div>
    <label class="campo"><span>¿En cuánto lo viste?</span><input id="suM" inputmode="decimal" placeholder="$0.00" autocomplete="off"></label><div id="suV" aria-live="polite"></div>
    <div class="tarjeta plana lisa">${V.map(([t, m]) => `<a class="fila" target="_blank" rel="noopener" href="${mapaS(S.T[t])}"><span class="cuerpo"><span class="t1">${esc(S.T[t].c)}</span><span class="t2">${esc(sucursal(S.T[t]))} · ${kmTxt(S.T[t].km)}</span></span><span class="monto num">${fmt2(m)}</span></a>`).join('')}</div>` : vacio('c-super', 'Sin precio en tu zona', `En el país cuesta cerca de ${fmt2(p[5])}`)}
    ${otras.length ? `<h4>Mismo tamaño, otra marca</h4><div class="tarjeta plana lisa">${otras.map(({ o, m }) => `<button class="fila" data-acc="suVer" data-id="${o[0]}"><span class="cuerpo"><span class="t1">${esc(nomP(o))}</span></span><span class="monto num">${fmt2(m)}</span></button>`).join('')}</div>` : ''}
    <div id="suH"></div>
    <button class="btn primario ancho" style="margin-top:14px" data-acc="suPon" data-id="${id}">${ic(x ? 'i-check' : 'i-mas')}${x ? `En tu lista (${x[1]})` : 'Agregar a mi lista'}</button>`);
  const m = $('#suM'); if (m) m.oninput = () => { const n = numero(m.value), c = $('#suV'); if (!(n > 0)) { c.innerHTML = ''; return; } const r = veredictoP(n, v), dif = n - v[0][1]; c.innerHTML = `<div class="dictamen ${r.k}" style="margin:0 0 14px"><b>${r.t}</b><p style="margin-bottom:0">${dif > 0.5 ? `En ${esc(S.T[v[0][0]].c)}, ${kmTxt(S.T[v[0][0]].km)}, estaba en ${fmt2(v[0][1])}: ${fmt2(dif)} menos.` : 'No vi otro más barato cerca de ti.'}</p></div>`; };
  try {
    const H = await historiaP(id), c = $('#suH'); if (!c || !H.v) return;
    const K = H.meses.map((k, i) => ({ k, v: H.v[i] })).filter((y) => y.v > 0).slice(-8), max = Math.max(...K.map((y) => y.v)), d = K[K.length - 1].v / K[0].v - 1;
    c.innerHTML = `<h4>${Math.abs(d) < 0.03 ? 'Casi no ha cambiado' : `${d > 0 ? 'Subió' : 'Bajó'} ${Math.round(Math.abs(d) * 100)} % desde ${MESES_L[+K[0].k.slice(5) - 1]}`}</h4><div class="seis" style="grid-template-columns:repeat(${K.length},1fr)" role="img" aria-label="Precio normal por mes en el país">${K.map((y, i) => `<span><small class="num">${fmt(y.v)}</small><i class="${i === K.length - 1 ? 'on' : ''}" style="height:${Math.max(3, (y.v / max) * 60).toFixed(0)}px"></i>${MESES[+y.k.slice(5) - 1]}</span>`).join('')}</div>`;
  } catch { /* sin historia */ }
}
/* En la tienda: qué comprar, a cuánto debería estar, y se va tachando. */
const tachados = () => { try { return JSON.parse(leer('mf_tacha') || '{}'); } catch { return {}; } };
function repartoS(t, u) {
  const P = (id, i) => ((E.su.pr.get(id) || []).find((x) => x[0] === i) || [])[1], g = [[], []];
  for (const [id, n] of lista()) { const a = P(id, t), b = u != null ? P(id, u) : null; g[b && (!a || b < a) ? 1 : 0].push({ id, n, p: b && (!a || b < a) ? b : a }); }
  return g;
}
function hojaCompras(t, u) {
  const g = repartoS(t, u), K = tachados(); E.suC = [t, u];
  const blo = (i, L) => { const T = E.su.T[i]; return L.length ? `<div class="su-tn"><span><b>${esc(T.c)}</b><small>${esc(sucursal(T))} · ${kmTxt(T.km)}</small></span><a class="btn chico" target="_blank" rel="noopener" href="${mapaS(T)}">Cómo llegar</a></div>
    <div class="tarjeta plana lisa su-ta">${L.map((x) => { const p = E.suM.get(x.id); return `<button class="fila ${K[x.id] ? 'ya' : ''}" data-acc="suTacha" data-id="${esc(x.id)}" aria-pressed="${!!K[x.id]}"><span class="su-ck">${ic('i-check')}</span><span class="cuerpo"><span class="t1">${x.n > 1 ? `${x.n} × ` : ''}${esc(nomL(x.id))}</span><span class="t2">${p ? esc(preP(p)) : 'Anotado por ti'}</span></span><span class="monto num">${x.p ? fmt2(x.p * x.n) : '<small>sin precio</small>'}</span></button>`; }).join('')}</div>` : ''; };
  const tot = [...g[0], ...g[1]].reduce((a, x) => a + (x.p || 0) * x.n, 0);
  abrirHoja(`${cabHoja('De compras')}${blo(t, g[0])}${u != null ? blo(u, g[1]) : ''}
    <div class="datos"><div><span>Lo que tiene precio</span><b class="num">${fmt(tot)}</b></div></div>
    <button class="btn ancho" data-acc="suManda">${ic('i-enviar')}Mandar la lista</button>`);
}
const ACC_SUPER = {
  super: () => { cerrarHojaSinGuardar(); if (E.vista === 'super') repintar(); else ir('super'); },
  superQ: (d) => { E.suQ = d.q || ''; ACC_SUPER.super(); },
  suMas: (d) => { sumarLista(d.id, 1); $('#suR').innerHTML = cuerpoSuper(); },
  suMenos: (d) => { sumarLista(d.id, -1); $('#suR').innerHTML = cuerpoSuper(); },
  suPon: (d) => { if (!enLista(d.id)) sumarLista(d.id, 1); cerrarHojaSinGuardar(); $('#suR').innerHTML = cuerpoSuper(); avisar('En tu lista'); },
  suVer: (d) => hojaProd(d.id),
  suLimpia: () => { E.suQ = ''; repintar(); },
  suTexto: () => { const t = (E.suQ || '').trim().slice(0, 60); if (t) sumarLista('t:' + t, 1); E.suQ = ''; repintar(); avisar('Anotado en tu lista'); },
  suCanasta: () => { ponLista(E.suI.canasta.filter((id) => E.su.pr.get(id)).map((id) => [id, 1])); $('#suR').innerHTML = cuerpoSuper(); window.scrollTo(0, 0); },
  suVaciar: () => { const antes = lista(); ponLista([]); guardar('mf_tacha', null); repintar(); avisar('Lista vacía', () => { ponLista(antes); repintar(); }); },
  suLugar: () => { guardar('mf_gas', null); E.su = null; E.gas = null; repintar(); window.scrollTo(0, 0); },
  suIr: (d) => hojaCompras(+d.t, d.u ? +d.u : null),
  suTacha: (d, b) => { const K = tachados(); if (K[d.id]) delete K[d.id]; else K[d.id] = 1; guardar('mf_tacha', JSON.stringify(K)); b.classList.toggle('ya', !!K[d.id]); b.setAttribute('aria-pressed', !!K[d.id]); },
  suManda: async () => {
    const [t, u] = E.suC, g = repartoS(t, u), txt = [[t, g[0]], [u, g[1]]].filter(([i, L]) => i != null && L.length).map(([i, L]) => `${E.su.T[i].c}\n${L.map((x) => { const p = E.suM.get(x.id); return `• ${x.n > 1 ? `${x.n} × ` : ''}${nomL(x.id)}${p ? `, ${preP(p)}` : ''}${x.p ? ` (${fmt2(x.p)})` : ''}`; }).join('\n')}`).join('\n\n');
    if (navigator.share) { try { await navigator.share({ text: txt }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    if (await copiarTxt(txt)) avisar('Lista copiada');
  },
};
let suT = 0;
if (typeof document !== 'undefined') document.addEventListener('input', (e) => { if (e.target.id !== 'suQ') return; E.suQ = e.target.value; const x = document.querySelector('[data-acc="suLimpia"]'); if (x) x.hidden = !E.suQ; clearTimeout(suT); suT = setTimeout(() => { const c = $('#suR'); if (c && E.su) c.innerHTML = cuerpoSuper(); }, 140); });
