/* Mis Finanzas — explorar un gasto nivel por nivel (todo → categoría → tipo → lugar → compra), meses,
   separar un ticket en partes y devoluciones. Se carga antes que app.js: aquí sólo hay funciones. */
'use strict';

/* ── Dona: cada arco se toca para entrar ────────────────────────────────── */
function dona(partes, { centro = '', pie = '', acc = '' } = {}) {
  const total = partes.reduce((a, p) => a + p.v, 0);
  if (!(total > 0)) return '';
  const grandes = partes.filter((p) => p.v / total >= 0.025), resto = partes.filter((p) => p.v / total < 0.025).reduce((a, p) => a + p.v, 0);
  const L = resto > 0 ? [...grandes, { v: resto, c: 'var(--sup-3)', n: 'Lo demás' }] : grandes;
  let va = 0;
  const arcos = L.map((p, i) => {
    const l = (p.v / total) * 100, hueco = L.length > 1 ? 0.9 : 0;
    const s = `<circle class="arco" cx="60" cy="60" r="48" pathLength="100" style="--l:${Math.max(0.4, l - hueco).toFixed(2)};--c:${p.c};--i:${i}" stroke-dashoffset="${(-va).toFixed(2)}" ${acc && p.k != null ? `data-acc="${acc}" data-t="${esc(p.t || '')}" data-k="${esc(p.k)}"` : ''}><title>${esc(p.n)}: ${Math.round(l)} %</title></circle>`;
    va += l;
    return s;
  }).join('');
  return `<div class="dona" role="img" aria-label="${esc(L.map((p) => `${p.n} ${Math.round((p.v / total) * 100)} %`).join(', '))}"><svg viewBox="0 0 120 120"><g transform="rotate(-90 60 60)">${arcos}</g></svg><div class="hueco"><b class="num" data-cuenta>${centro}</b><small>${pie}</small></div></div>`;
}

/* ── Tira de meses: se desliza y se toca ────────────────────────────────── */
const mesesHasta = (n) => { const h = mesDe(iso(hoy())), u = E.movs.length ? mesDe(E.movs[E.movs.length - 1].f) : h; const out = []; for (let k = h; out.length < n && (k >= u || out.length < 6); k = mesMas(k, -1)) out.unshift(k); return out; };
function tiraMeses(sel, valorDe, acc) {
  const M = mesesHasta(36), v = M.map(valorDe), max = Math.max(1, ...v);
  return `<div class="tira" role="group" aria-label="Elige un mes">${M.map((k, i) => {
    const m = +k.slice(5) - 1;
    return `<button class="${k === sel ? 'on' : ''}" data-acc="${acc}" data-k="${k}" ${k === sel ? 'aria-current="true"' : ''} aria-label="${esc(cap(fMes(k)))}: ${fmt(v[i])}"><small class="num">${fmtK(v[i])}</small><i style="height:${Math.max(3, (v[i] / max) * 46).toFixed(0)}px"></i><span>${MESES[m]}</span>${m === 0 || !i ? `<em>${k.slice(0, 4)}</em>` : ''}</button>`;
  }).join('')}</div>`;
}
function centrarTiras() { document.querySelectorAll('.tira').forEach((t) => { const b = t.querySelector('.on'); t.scrollLeft = b ? b.offsetLeft - (t.clientWidth - b.offsetWidth) / 2 : t.scrollWidth; }); }
function totalesMes(filtro = esGasto) { const o = {}; for (const m of E.movs) if (filtro(m)) o[mesDe(m.f)] = (o[mesDe(m.f)] || 0) + m.m; return (k) => o[k] || 0; }

/* ── Explorador ─────────────────────────────────────────────────────────── */
const SIN_SUB = 'sin detalle';
const enNodo = (m, ruta) => ruta.every((n) => (n.t === 'cat' ? m.cat === n.k : n.t === 'sub' ? (m.sub || SIN_SUB) === n.k : m.g === n.k));
function abrirExplorar(ruta, desde, hasta, b) {
  E.ex = { ruta, desde, hasta, vuelve: E.vista === 'explorar' ? (E.ex || {}).vuelve || 'inicio' : E.vista, base: ruta.length };
  cerrarHojaSinGuardar();
  const icono = b && b.querySelector && b.querySelector('.cat-ic');
  if (icono) icono.style.viewTransitionName = 'nodo'; // el ícono tocado viaja hasta el encabezado
  ir('explorar');
}
function moverExplorar(dir, cambio, b) {
  const pintar = () => { cambio(); pintarVista('explorar'); };
  if (!document.startViewTransition || quieto() || document.visibilityState !== 'visible') { pintar(); return; }
  const icono = dir === 'der' && b && b.querySelector('.cat-ic');
  if (icono) { document.querySelectorAll('.nodo').forEach((x) => x.classList.remove('nodo')); icono.style.viewTransitionName = 'nodo'; }
  document.documentElement.dataset.dir = dir;
  const t = document.startViewTransition(pintar);
  t.ready.catch(() => {}); t.finished.catch(() => {});
}
function rangoTexto(d, h) {
  if (d.endsWith('-01') && h === mesMas(mesDe(d), 1) + '-01') return cap(fMes(mesDe(d)));
  return `${fDia(d)} – ${fDia(iso(sumaDias(fecha(h), -1)))}`;
}
/* Qué hay dentro de este nivel. Si un nivel tiene una sola cosa, se salta. */
function hijosDe(ms, ruta) {
  const ult = ruta[ruta.length - 1];
  if (!ult) return { t: 'cat', n: 'Por categoría', L: agrupar(ms, 'cat') };
  if (ult.t === 'cat') {
    const L = agrupar(ms.map((m) => ({ ...m, sx: m.sub || SIN_SUB })), 'sx');
    if (L.length > 1) return { t: 'sub', n: 'Qué fue exactamente', L };
  }
  if (ult.t !== 'g') return { t: 'g', n: 'En qué lugares', L: agrupar(ms, 'g') };
  return { t: '', L: [] };
}
function vistaExplorar() {
  const h = iso(hoy()), kH = mesDe(h);
  if (!E.ex) E.ex = { ruta: [], desde: kH + '-01', hasta: mesMas(kH, 1) + '-01', vuelve: 'inicio' };
  const X = E.ex, ruta = X.ruta, ult = ruta[ruta.length - 1];
  const todos = E.movs.filter((m) => esGasto(m) && enNodo(m, ruta)), ms = todos.filter((m) => m.f >= X.desde && m.f < X.hasta);
  const total = suma(ms), H = hijosDe(ms, ruta), nCat = ruta.find((n) => n.t === 'cat'), m0 = ms[0] || todos[0];
  const catK = nCat ? nCat.k : m0 && ult ? m0.cat : null, color = catK ? (CATS[catK] || CATS.otros).c : 'var(--dato)';
  const nombreN = (n) => (n.t === 'cat' ? (CATS[n.k] || CATS.otros).n : n.t === 'sub' ? cap(n.k) : (E.movs.find((m) => m.g === n.k) || { nombre: n.k }).nombre);
  const esMes = X.desde.endsWith('-01') && X.hasta === mesMas(mesDe(X.desde), 1) + '-01', k = esMes ? mesDe(X.desde) : null;
  // Mismo tramo del mes anterior: si el mes va a medias, se compara a medias.
  const kA = k && mesMas(k, -1), finA = k === kH ? iso(sumaDias(fecha(kA + '-01'), hoy().getDate())) : k && k + '-01';
  const antes = k ? suma(todos.filter((m) => m.f >= kA + '-01' && m.f < (finA > k + '-01' ? k + '-01' : finA))) : 0, dif = total - antes;
  const tono = (i, n) => (ruta.length ? `color-mix(in srgb, ${color} ${Math.round(100 - (i / Math.max(1, n - 1)) * 68)}%, var(--sup))` : null);
  const partes = H.L.map((x, i) => ({ v: x.total, k: x.k, t: H.t, n: nombreN({ t: H.t, k: x.k }), c: tono(i, Math.min(9, H.L.length)) || (CATS[x.k] || CATS.otros).c }));
  const compras = ms.filter((m) => m.tipo === 'compra'), dias = new Set(ms.map((m) => m.f)).size, mesTotal = suma(gastos(X.desde, X.hasta)), hp = horaPorPeso();
  const grandes = [...ms].sort((a, b) => b.m - a.m).slice(0, 5);
  const filaHijo = (x, i) => { const n = nombreN({ t: H.t, k: x.k }), mm = x.movs[0], c = H.t === 'cat' ? (CATS[x.k] || CATS.otros).c : partes[i].c;
    return `<button class="cat-fila" style="--c:${c}" data-acc="exEntrar" data-t="${H.t}" data-k="${esc(x.k)}"><span class="cat-ic" style="--c:${H.t === 'cat' ? c : color}">${ic('c-' + (H.t === 'cat' ? x.k : mm.cat))}</span>
      <span class="cuerpo"><span class="arriba"><b>${esc(n)}</b><span class="monto num">${fmt(x.total)}</span></span><span class="barrita"><i style="width:${((x.total / H.L[0].total) * 100).toFixed(1)}%"></i></span>
      <span class="abajo"><span>${vecesTxt(x.n)} · ${fmt(x.total / x.n)} cada una</span><span>${Math.round((x.total / total) * 100)} %</span></span></span>${ic('i-der')}</button>`; };
  return `<header class="encabezado con-volver"><button class="icono-btn" data-acc="exAtras" aria-label="Regresar">${ic('i-izq')}</button>
      ${ult ? `<span class="cat-ic nodo" style="--c:${color}">${ic('c-' + (catK || 'otros'))}</span>` : ''}<div><h1>${esc(ult ? nombreN(ult) : 'Tus gastos')}</h1><div class="sub">${esc(rangoTexto(X.desde, X.hasta))}</div></div></header>
    ${ruta.length ? `<nav class="migas" aria-label="Dónde estás"><button data-acc="exIr" data-n="0">Todo</button>${ruta.map((n, i) => `${ic('i-der')}<button data-acc="exIr" data-n="${i + 1}" ${i === ruta.length - 1 ? 'aria-current="true"' : ''}>${esc(nombreN(n))}</button>`).join('')}</nav>` : ''}
    ${tiraMeses(k, totalesMes((m) => esGasto(m) && enNodo(m, ruta)), 'exMes')}
    ${!ms.length ? `<div class="tarjeta">${vacio('i-calendario', 'Nada en este mes', 'Toca otro mes de arriba')}</div>` : `
    <div class="tarjeta ex-cima">${H.L.length ? dona(partes, { centro: fmt(total), pie: vecesTxt(ms.length), acc: 'exEntrar' }) : `<div class="ex-total"><b class="num" data-cuenta>${fmt(total)}</b><small>${vecesTxt(ms.length)}</small></div>`}
      <div class="datos">
        ${antes ? `<div><span>Contra ${MESES_L[+kA.slice(5) - 1]}${k === kH ? ', al mismo día' : ''}</span><b class="${dif > 0 ? 'sube' : 'baja'} num">${dif > 0 ? '+' : '−'}${fmt(Math.abs(dif))}</b></div>` : ''}
        ${ruta.length ? `<div><span>De todo lo que gastaste</span><b>${((total / mesTotal) * 100).toFixed(total / mesTotal < 0.1 ? 1 : 0)} %</b></div>` : ''}
        ${compras.length > 1 ? `<div><span>Compra normal</span><b class="num">${fmt(mediana(compras.map((m) => m.m)))}</b></div>` : ''}
        <div><span>Días con gasto</span><b>${dias}</b></div>
        ${hp && total * hp >= 1 ? `<div><span>Te costó</span><b>${horasTxt(total * hp)}</b></div>` : ''}</div></div>
    ${H.L.length ? `<div class="seccion"><h2>${H.n}</h2><span class="texto-3 peq">Toca para ver más</span></div><div class="tarjeta plana">${H.L.map(filaHijo).join('')}</div>` : ''}
    ${ult && ult.t === 'g' ? `<div class="seccion"><h2>Cada compra</h2><button class="enlace" data-acc="fichaComercio" data-g="${esc(ult.k)}">Ficha del lugar</button></div><div class="tarjeta plana">${ms.map(filaMov).join('')}</div>`
    : `<div class="seccion"><h2>Las más grandes</h2><button class="enlace" data-acc="exLista">Ver las ${ms.length}</button></div><div class="tarjeta plana">${grandes.map(filaMov).join('')}</div>`}`}`;
}

/* ── Detalle de una compra: cómo se compara ─────────────────────────────── */
function aFondo(m) {
  if (!esGasto(m)) return '';
  const base = m.trozo ? m.trozo.total : m.m, ms = E.movs.filter((x) => x.g === m.g && esGasto(x) && !(x.trozo && x.trozo.i > 1)), k = mesDe(m.f), val = (x) => (x.trozo ? x.trozo.total : x.m);
  const ult = ms.filter((x) => x.f <= m.f || ms.length < 12).slice(0, 12).reverse(), max = Math.max(...ult.map(val), 1);
  const otras = ms.filter((x) => x.id !== m.id).map(val), normal = otras.length >= 2 ? mediana(otras) : 0, r = normal ? base / normal : 0;
  const mes = gastos(k + '-01', mesMas(k, 1) + '-01'), delMes = suma(mes), cat = suma(mes.filter((x) => x.cat === m.cat)), dia = suma(mes.filter((x) => x.f === m.f)), hp = horaPorPeso();
  const n = ms.filter((x) => x.f.slice(0, 4) === m.f.slice(0, 4) && (x.f + (x.h || '')) <= (m.f + (m.h || ''))).length;
  const frase = !normal ? (ms.length === 1 ? 'Es la primera vez que gastas aquí.' : '') : r > 1.25 ? `Gastaste <b>${r >= 2 ? `${r.toFixed(1).replace('.0', '')} veces` : `${Math.round((r - 1) * 100)} % más de`} lo normal</b> aquí (${fmt(normal)}).` : r < 0.75 ? `Gastaste <b>${Math.round((1 - r) * 100)} % menos</b> de lo normal aquí (${fmt(normal)}).` : `Es <b>lo normal</b> para ti aquí (${fmt(normal)}).`;
  return `<h4>A fondo</h4><div class="fondo">
    ${ult.length > 1 ? `<div class="visitas" role="img" aria-label="Tus últimas ${ult.length} compras aquí">${ult.map((x) => `<i class="${x.id === m.id ? 'on' : ''}" style="height:${Math.max(6, (val(x) / max) * 100).toFixed(0)}%" data-tip="${esc(`<b>${esc(fDia(x.f))}</b> · ${fmt(val(x))}`)}"></i>`).join('')}</div>` : ''}
    ${frase ? `<p>${frase}${n > 1 ? ` Es tu compra número ${n} de ${m.f.slice(0, 4)}.` : ''}</p>` : ''}
    <button data-acc="verDia" data-f="${m.f}"><span>Ese día gastaste</span><b class="num">${fmt(dia)}</b>${ic('i-der')}</button>
    <button data-acc="verCategoria" data-cat="${m.cat}" data-desde="${k}-01" data-hasta="${mesMas(k, 1)}-01"><span>${esc((CATS[m.cat] || CATS.otros).n)} en ${MESES_L[+k.slice(5) - 1]}</span><b class="num">${fmt(cat)}</b>${ic('i-der')}</button>
    <div><span>De tu gasto del mes</span><b>${delMes ? ((m.m / delMes) * 100).toFixed(1) : 0} %</b></div>
    ${hp && base * hp >= 1 ? `<div><span>Te costó</span><b>${horasTxt(base * hp)}</b></div>` : ''}</div>`;
}

/* ── Un ticket en varias categorías ─────────────────────────────────────── */
function partirMov(x, T) {
  const L = T.map((t) => ({ ...t })), otros = L.slice(0, -1).reduce((a, t) => a + t.m, 0);
  L[L.length - 1].m = redondo(x.m - otros); // si el monto cambió, la última parte absorbe la diferencia
  if (L.some((t) => !(t.m > 0) || !CATS[t.cat])) return [x];
  return L.map((t, i) => ({ ...x, id: i ? `${x.id}~${i}` : x.id, m: t.m, cat: t.cat, sub: t.cat === x.cat ? x.sub : '', esencial: t.cat === x.cat ? x.esencial : ESENCIAL[t.cat] ?? null,
    revisar: i ? false : x.revisar, extra: i ? { ...(x.extra || {}), cb: 0 } : x.extra, trozo: { i: i + 1, n: L.length, total: x.m, partes: L } }));
}
function hojaTrozos(id) {
  const m = E.movs.find((x) => x.id === id); if (!m) return;
  const total = m.trozo ? m.trozo.total : m.m;
  E.tz = { id, total, L: m.trozo ? m.trozo.partes.map((t) => ({ ...t })) : [{ cat: m.cat, m: redondo(total / 2) }, { cat: m.cat === 'super' ? 'compras' : 'super', m: 0 }] };
  pintarTrozos();
}
function pintarTrozos() {
  const T = E.tz, ultimo = T.L.length - 1;
  T.L[ultimo].m = redondo(T.total - T.L.slice(0, -1).reduce((a, t) => a + t.m, 0));
  const mal = T.L.some((t) => !(t.m > 0));
  abrirHoja(`${cabHoja('Separar en partes')}<p class="texto-2" style="margin:0 2px 12px">Son <b class="num">${fmt2(T.total)}</b>. Di cuánto fue de cada cosa; la última parte es lo que resta.</p>
    <div class="pila alta" id="tzPila"></div>
    ${T.L.map((t, i) => `<div class="trozo" style="--c:${CATS[t.cat].c}"><span class="cat-ic">${ic('c-' + t.cat)}</span><select data-tz="cat" data-i="${i}" aria-label="Categoría de la parte ${i + 1}">${CATS_GASTO.filter((c) => c !== 'propias').map((c) => `<option value="${c}" ${c === t.cat ? 'selected' : ''}>${esc(CATS[c].n)}</option>`).join('')}</select>
      <input data-tz="m" data-i="${i}" inputmode="decimal" value="${i === ultimo ? t.m.toFixed(2) : t.m || ''}" ${i === ultimo ? 'readonly' : ''} aria-label="Monto de la parte ${i + 1}">${T.L.length > 2 && i < ultimo ? `<button class="icono-btn liso" data-acc="tzQuitar" data-i="${i}" aria-label="Quitar esta parte">${ic('i-x')}</button>` : ''}</div>`).join('')}
    ${T.L.length < 6 ? `<button class="btn ancho liso" data-acc="tzMas">${ic('i-mas')}Otra parte</button>` : ''}
    <p class="peq centro" id="tzMal" style="color:var(--critico)" ${mal ? '' : 'hidden'}>Las partes suman más que la compra.</p>
    <button class="btn primario ancho" id="tzListo" data-acc="tzGuardar" ${mal ? 'disabled' : ''}>Guardar</button>
    ${(E.aj.cambios[T.id] || {}).trozos ? '<button class="btn ancho peligro" style="margin-top:8px" data-acc="tzJuntar">Volver a juntarlo</button>' : ''}`);
  pilaTrozos();
}
function pilaTrozos() { const p = $('#tzPila'); if (p) p.innerHTML = E.tz.L.map((t) => `<i style="width:${Math.max(0, (t.m / E.tz.total) * 100).toFixed(1)}%;background:${CATS[t.cat].c}"></i>`).join(''); }
document.addEventListener('input', (e) => {
  const d = e.target.dataset; if (!d || !d.tz || !E.tz) return;
  const L = E.tz.L, u = L.length - 1;
  if (d.tz === 'cat') { L[+d.i].cat = e.target.value; pintarTrozos(); return; }
  L[+d.i].m = redondo(numero(e.target.value)); L[u].m = redondo(E.tz.total - L.slice(0, -1).reduce((a, t) => a + t.m, 0));
  document.querySelector(`input[data-tz="m"][data-i="${u}"]`).value = L[u].m.toFixed(2);
  const mal = L.some((t) => !(t.m > 0)); $('#tzMal').hidden = !mal; $('#tzListo').disabled = mal; pilaTrozos();
});

/* ── Me devolvieron el dinero ───────────────────────────────────────────── */
function hojaDevolucion(id) {
  const m = E.movs.find((x) => x.id === id); if (!m) return;
  const c = E.aj.cambios[id] || {}, total = c.m > 0 ? c.m : m.original;
  abrirHoja(`${cabHoja('Me devolvieron')}<p class="texto-2" style="margin:0 2px 14px">Pagaste <b class="num">${fmt2(total)}</b> en ${esc(m.nombre)}. Lo que te regresaron deja de contar como gasto.</p>
    <label class="campo"><span>Cuánto te devolvieron</span><input id="devM" inputmode="decimal" value="${c.dev || total}" autocomplete="off"></label>
    <button class="btn primario ancho" data-acc="devGuardar" data-id="${esc(id)}" data-t="${total}">Guardar</button>
    ${c.dev ? `<button class="btn ancho" style="margin-top:8px" data-acc="devQuitar" data-id="${esc(id)}">No me devolvieron nada</button>` : ''}`);
}

/* ── Quitar tarjetas ────────────────────────────────────────────────────── */
const tjFuera = (tj) => (E.aj.tjFuera || {})[tj] || 0; // 1 = ya no se muestra · 2 = tampoco cuentan sus gastos
function hojaOrganizar() {
  const vivas = misTarjetas(), viejas = tarjetasViejas().map(fichaTarjeta), fuera = Object.keys(E.aj.tjFuera || {}).map(fichaTarjeta);
  const fila = (F, b, s) => `<div class="fila">${miniP(F)}<span class="cuerpo"><span class="t1">${esc(F.corto)}</span><span class="t2">${esc(s || `${F.banco} · ${F.tipo}`)}</span></span>${b}</div>`;
  const quitar = (F) => `<button class="btn chico peligro" data-acc="${F.externa ? 'borrarExterna' : 'quitarTarjeta'}" data-tj="${esc(F.tj)}">Quitar</button>`;
  abrirHoja(`${cabHoja('Tus tarjetas')}
    ${vivas.length + viejas.length ? `<div class="tarjeta plana lisa">${[...vivas, ...viejas].map((F) => fila(F, quitar(F))).join('')}</div>` : vacio('i-tarjeta', 'No hay tarjetas a la vista', '')}
    ${fuera.length ? `<h4>Quitadas</h4><div class="tarjeta plana lisa">${fuera.map((F) => fila(F, `<button class="btn chico" data-acc="ponerTarjeta" data-tj="${esc(F.tj)}">Poner</button>`, tjFuera(F.tj) === 2 ? 'Sus gastos no se cuentan' : 'Sus gastos sí se cuentan')).join('')}</div>` : ''}
    <button class="btn ancho" style="margin-top:14px" data-acc="agregarExterna">${ic('i-mas')}Agregar una a mano</button>`);
}
function hojaQuitar(tj) {
  const F = fichaTarjeta(tj), ms = E.movs.filter((m) => m.tj === tj && esGasto(m));
  abrirHoja(`${cabHoja(`Quitar ${F.nombre}`)}<div class="previa">${plastico(F, { mini: true })}</div>
    <p class="texto-2 centro">${ms.length ? `Tiene ${ms.length} ${ms.length === 1 ? 'gasto' : 'gastos'} por <b class="num">${fmt(suma(ms))}</b>. ¿Qué hago con ellos?` : 'No tiene gastos.'}</p>
    <button class="salida" data-acc="quitarYa" data-tj="${esc(tj)}" data-v="1"><span><b>Quitarla y conservar sus gastos</b><small>Deja de aparecer y el asesor ya no la recomienda</small></span>${ic('i-der')}</button>
    ${ms.length ? `<button class="salida" data-acc="quitarYa" data-tj="${esc(tj)}" data-v="2"><span><b>Quitarla con todo y gastos</b><small>Tus totales cambian: ya no la cuentan</small></span>${ic('i-der')}</button>` : ''}
    <p class="texto-3 peq centro" style="margin-top:14px">No se borra nada: puedes ponerla otra vez cuando quieras.</p>`);
}

/* ── A meses: cada mes por separado y cada compra con sus cuadros ───────── */
function planMeses() {
  const P = planesMsi(), D = bloqueDeudas(), DH = (E.aj.deudas || []).map((x) => deudaHoy(x)).filter((x) => x.falta), debe = DH.reduce((a, x) => a + x.falta, 0);
  if (!P.length && D) return `<div class="tarjeta ex-cima"><div class="ex-total"><small>Te falta pagar</small><b class="num" data-cuenta>${fmt(debe)}</b>${debe ? `<small>Terminas en ${esc(fMes(mesDe(DH.map((x) => x.fin).sort().pop())))}</small>` : ''}</div></div>${D}<button class="btn ancho" style="margin-top:12px" data-acc="nuevoMsi">Agregar una compra a meses</button>`;
  if (!P.length) return `<div class="tarjeta">${vacio('i-calendario', 'No debes nada a meses', 'Si compraste algo a meses, abre ese movimiento y toca cuántos. Así no cuenta todo de golpe.')}<button class="btn primario ancho" data-acc="nuevoMsi">Agregar una compra a meses</button><button class="btn ancho" style="margin-top:8px" data-acc="nuevaDeuda">Agregar un préstamo</button></div>`;
  const todas = [...E.movs, ...E.msiFut].filter((m) => m.msi), kH = mesDe(iso(hoy())), falta = P.reduce((a, p) => a + p.falta, debe), fin = [P[P.length - 1].fin, ...DH.map((x) => x.fin)].sort().pop(), porMes = {};
  for (const m of todas) if (mesDe(m.f) >= kH) crea(porMes, mesDe(m.f), []).push(m);
  const K = Object.keys(porMes).sort(), max = Math.max(1, ...K.map((k) => suma(porMes[k]))), sel = K.includes(E.msiMes) ? E.msiMes : K[0];
  return `<div class="tarjeta ex-cima"><div class="ex-total"><small>Te falta pagar</small><b class="num" data-cuenta>${fmt(falta)}</b><small>Terminas en ${esc(fMes(mesDe(fin)))}</small></div></div>
    <div class="seccion"><h2>${D ? 'Tus compras a meses' : 'Mes por mes'}</h2></div>
    <div class="tarjeta"><div class="tira fija">${K.map((k) => `<button class="${k === sel ? 'on' : ''}" data-acc="msiMes" data-k="${k}"><small class="num">${fmtK(suma(porMes[k]))}</small><i style="height:${Math.max(4, (suma(porMes[k]) / max) * 60).toFixed(0)}px"></i><span>${MESES[+k.slice(5) - 1]}</span>${k.endsWith('-01') || k === K[0] ? `<em>${k.slice(0, 4)}</em>` : ''}</button>`).join('')}</div>
      <div class="mes-sep"><span>${esc(cap(fMes(sel)))}</span><b class="num">${fmt(suma(porMes[sel]))}</b></div>
      ${porMes[sel].sort((a, b) => a.f.localeCompare(b.f)).map((m) => `<button class="fila sin-orilla" data-acc="detalle" data-id="${esc(m.id)}"><span class="cat-ic" style="--c:${(CATS[m.cat] || CATS.otros).c}">${ic('c-' + m.cat)}</span><span class="cuerpo"><span class="t1">${esc(m.nombre)}</span><span class="t2">${esc(cap(fDia(m.f)))} · pago ${m.msi.i} de ${m.msi.n}${m.f <= iso(hoy()) ? ' · ya contado' : ''}</span></span><span class="monto num">${fmt2(m.m)}</span></button>`).join('')}</div>
    <div class="seccion"><h2>Tus compras</h2><button class="enlace" data-acc="nuevoMsi">Agregar</button></div>
    ${P.map((p) => { const mm = todas.filter((m) => m.msi.base === p.id).sort((a, b) => a.msi.i - b.msi.i), c = (CATS[p.cat] || CATS.otros).c; return `<button class="tarjeta compra-m" style="--c:${c}" data-acc="detalle" data-id="${esc(p.id)}"><span class="arriba"><span class="cat-ic">${ic('c-' + p.cat)}</span><span><b>${esc(p.nombre)}</b><small>${fmt(p.total)} en ${p.n} pagos de ${fmt2(p.cuota)}</small></span></span>
      <span class="cuadros" style="--n:${Math.min(12, p.n)}">${mm.map((m) => `<i class="${m.f <= iso(hoy()) ? 'ya' : m.msi.i === p.van + 1 ? 'sigue' : ''}"><em>${MESES[+m.f.slice(5, 7) - 1]}</em></i>`).join('')}</span>
      <span class="abajo"><span>Van ${p.van} de ${p.n}</span><span>Faltan <b class="num">${fmt(p.falta)}</b></span></span></button>`; }).join('')}
    ${D || '<button class="btn ancho" style="margin-top:12px" data-acc="nuevaDeuda">Agregar un préstamo</button>'}`;
}

/* ── Jalar hacia abajo para actualizar ──────────────────────────────────── */
(() => {
  let y0 = null, dy = 0, el = null;
  document.addEventListener('touchstart', (e) => { y0 = scrollY <= 0 && innerWidth < 980 && ['inicio', 'movimientos', 'tarjetas'].includes(E.vista) && !E.bv && E.datos && $('#hoja').hidden && !e.target.closest('.semana, .carrusel, .tira, input') ? e.touches[0].clientY : null; dy = 0; }, { passive: true });
  document.addEventListener('touchmove', (e) => {
    if (y0 == null) return;
    dy = e.touches[0].clientY - y0;
    if (dy < 12 || scrollY > 0) { if (el) { el.remove(); el = null; } return; }
    if (!el) { el = document.createElement('div'); el.className = 'jala'; el.innerHTML = ic('i-actualizar'); document.body.append(el); }
    const t = Math.min(1, dy / 130); el.style.transform = `translate(-50%, ${t * 62}px) rotate(${t * 270}deg)`; el.style.opacity = t; el.classList.toggle('lista', t >= 1);
  }, { passive: true });
  const fin = () => { if (el) { const ya = el.classList.contains('lista'); el.classList.add('va'); const q = el; el = null; setTimeout(() => q.remove(), ya ? 700 : 200); if (ya) { if (E.demo) avisar('Todo al día'); else ACC.sincronizar(); } } y0 = null; };
  document.addEventListener('touchend', fin); document.addEventListener('touchcancel', fin);
})();

/* Cambia los ajustes de un movimiento y ofrece deshacer. */
function cambiarMov(id, f, txt) {
  const antes = JSON.stringify(E.aj), c = { ...(E.aj.cambios[id] || {}) };
  f(c);
  if (Object.keys(c).length) E.aj.cambios[id] = c; else delete E.aj.cambios[id];
  guardarAjustes(); preparar(); cerrarHojaSinGuardar(); repintar();
  avisar(txt, () => { E.aj = JSON.parse(antes); guardarAjustes(); preparar(); repintar(); });
}
function cambiarFuera(tj, v, txt) {
  const antes = JSON.stringify(E.aj), o = { ...(E.aj.tjFuera || {}) };
  if (v) o[tj] = v; else delete o[tj];
  E.aj.tjFuera = o; guardarAjustes(); preparar(); cerrarHojaSinGuardar(); repintar();
  avisar(txt, () => { E.aj = JSON.parse(antes); guardarAjustes(); preparar(); repintar(); });
}
const ACC_EXPLORAR = {
  explorar: (d) => { const k = mesDe(iso(hoy())); abrirExplorar([], d.desde || k + '-01', d.hasta || mesMas(k, 1) + '-01'); },
  exEntrar: (d, b) => {
    if (E.vista !== 'explorar') { const r = b.closest('[data-desde]'); abrirExplorar([{ t: d.t, k: d.k }], r.dataset.desde, r.dataset.hasta, b); return; }
    moverExplorar('der', () => E.ex.ruta.push({ t: d.t, k: d.k }), b);
  },
  exAtras: () => { if (E.ex.ruta.length > (E.ex.base || 0)) moverExplorar('izq', () => E.ex.ruta.pop()); else ir(E.ex.vuelve || 'inicio'); },
  exIr: (d) => { if (+d.n < E.ex.ruta.length) moverExplorar('izq', () => { E.ex.ruta.length = +d.n; E.ex.base = Math.min(E.ex.base || 0, +d.n); }); },
  exMes: (d) => { const izq = d.k < mesDe(E.ex.desde); moverExplorar(izq ? 'izq' : 'der', () => { E.ex.desde = d.k + '-01'; E.ex.hasta = mesMas(d.k, 1) + '-01'; }); },
  exLista: () => { const n = (t) => (E.ex.ruta.find((x) => x.t === t) || {}).k || null, sub = n('sub'); Object.assign(E.f, { cat: n('cat'), sub: sub === SIN_SUB ? null : sub, g: n('g'), k: null, tj: null, q: '', tipo: 'gastos', desde: E.ex.desde, hasta: E.ex.hasta, todo: false, limite: 120 }); ir('movimientos'); },
  mesIr: (d) => { E.f.mes = d.k; E.f.limite = 120; repintar(); },
  msiMes: (d) => { E.msiMes = d.k; repintar(); },
  planV: (d) => { E.planV = d.v; ir('plan', true); document.querySelector('#app').classList.add('entra'); },
  partes: (d) => hojaTrozos(d.id),
  tzMas: () => { E.tz.L.splice(E.tz.L.length - 1, 0, { cat: 'otros', m: 0 }); pintarTrozos(); },
  tzQuitar: (d) => { E.tz.L.splice(+d.i, 1); pintarTrozos(); },
  tzGuardar: () => { const T = E.tz; cambiarMov(T.id, (c) => { c.trozos = T.L.map((t) => ({ cat: t.cat, m: t.m })); }, `Separado en ${T.L.length} partes`); },
  tzJuntar: () => cambiarMov(E.tz.id, (c) => { delete c.trozos; }, 'Quedó junto'),
  devolucion: (d) => hojaDevolucion(d.id),
  devGuardar: (d) => { const v = redondo(numero($('#devM').value)); if (!(v > 0) || v > +d.t) { avisar('Revisa cuánto te devolvieron'); return; } cambiarMov(d.id, (c) => { c.dev = v; }, `Devolución de ${fmt2(v)}`); },
  devQuitar: (d) => cambiarMov(d.id, (c) => { delete c.dev; }, 'Cuenta completo'),
  organizar: hojaOrganizar,
  quitarTarjeta: (d) => hojaQuitar(d.tj),
  quitarYa: (d) => { E.tj = null; cambiarFuera(d.tj, +d.v, 'Tarjeta quitada'); },
  ponerTarjeta: (d) => cambiarFuera(d.tj, 0, 'Tarjeta de regreso'),
};
