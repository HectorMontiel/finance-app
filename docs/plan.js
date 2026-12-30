/* Mis Finanzas — Plan: lo que viene, meses sin intereses, apartados, «¿Me alcanza?» y la semana.
   Se carga antes que app.js: aquí sólo hay funciones. */
'use strict';

const redondo = (v) => Math.round(v * 100) / 100;
const numero = (s) => parseFloat(String(s || '').replace(/[$,\s]/g, '')) || 0;
const MSI = [3, 6, 9, 12, 18, 24];
const palabraPago = () => ({ quincenal: 'quincena', mensual: 'mes', catorcenal: 'catorcena' }[E.aj.frecuencia] || 'quincena');
const palabraPagos = (n) => (n === 1 ? palabraPago() : ({ quincena: 'quincenas', mes: 'meses', catorcena: 'catorcenas' })[palabraPago()]);
function sumaMeses(f, n) {
  const d = fecha(f), k = mesMas(mesDe(f), n), [y, m] = k.split('-').map(Number);
  return `${k}-${pad(Math.min(d.getDate(), new Date(y, m, 0).getDate()))}`;
}

/* ── Meses sin intereses: una compra se reparte en sus mensualidades ────── */
function repartirMsi(m, n) {
  const cuota = Math.floor((m.m / n) * 100) / 100;
  return Array.from({ length: n }, (_, i) => ({ ...m, id: i ? `${m.id}#${i}` : m.id, f: i ? sumaMeses(m.f, i) : m.f, h: i ? '' : m.h,
    m: i === n - 1 ? redondo(m.m - cuota * (n - 1)) : cuota, revisar: i ? false : m.revisar, extra: i ? { ...(m.extra || {}), cb: 0 } : m.extra,
    msi: { i: i + 1, n, total: m.m, base: m.id } }));
}
function planesMsi() {
  const h = iso(hoy()), P = new Map();
  for (const m of [...E.movs, ...E.msiFut].filter((x) => x.msi)) {
    const p = P.get(m.msi.base) || { id: m.msi.base, nombre: m.nombre, cat: m.cat, tj: m.tj, n: m.msi.n, total: m.msi.total, van: 0, falta: 0, fin: m.f, cuota: m.m };
    if (m.f <= h) p.van++; else p.falta += m.m;
    if (m.f > p.fin) p.fin = m.f;
    if (m.msi.i === 1) p.cuota = m.m;
    P.set(m.msi.base, p);
  }
  return [...P.values()].filter((p) => p.van < p.n).sort((a, b) => a.fin.localeCompare(b.fin));
}

/* ── Lo que viene ───────────────────────────────────────────────────────── */
function recurrentes() {
  if (E.rec) return E.rec;
  const k = mesDe(iso(hoy())), quitados = E.aj.sinRec || {};
  const solos = pagosRecurrentes().filter((r) => !quitados[r.g]).map((r) => {
    const ms = E.movs.filter((m) => m.g === r.g && esGasto(m));
    return { g: r.g, credito: ms[0].credito, nombre: r.nombre, cat: r.cat, monto: ms[0].m, dia: Math.round(mediana(ms.map((m) => fecha(m.f).getDate()))), ya: ms.some((m) => mesDe(m.f) === k) };
  });
  // Un pago fijo tuyo se da por hecho si este mes ya salió un gasto de ese monto cerca de su día.
  const fijos = (E.aj.fijos || []).map((x) => ({ fijo: x.id, nombre: x.n, cat: x.cat || 'servicios', monto: x.monto, dia: x.dia,
    ya: E.movs.some((m) => esGasto(m) && mesDe(m.f) === k && Math.abs(m.m - x.monto) <= Math.max(5, x.monto * 0.02) && Math.abs(fecha(m.f).getDate() - x.dia) <= 7) }));
  return (E.rec = [...solos, ...fijos]);
}
/* Cobros esperados en [desde, hasta). Nunca antes de hoy. */
function cargosPrevistos(desde, hasta) {
  const h = iso(hoy()), kH = mesDe(h), out = [];
  if (desde < h) desde = h;
  for (const r of recurrentes()) {
    if (r.credito) continue; // los créditos llevan su propia cuenta
    for (let k = mesDe(desde); k <= mesDe(hasta); k = mesMas(k, 1)) {
      if (k === kH && r.ya) continue;
      const [y, m] = k.split('-').map(Number);
      let f = `${k}-${pad(Math.min(r.dia, new Date(y, m, 0).getDate()))}`, tarde = false;
      if (f < h) { if (k !== kH || difDias(fecha(f), hoy()) > 5) continue; f = h; tarde = true; } // pudo atrasarse unos días
      if (f >= desde && f < hasta) out.push({ ...r, f, tarde });
    }
  }
  for (const m of E.msiFut) if (m.f >= desde && m.f < hasta) out.push({ id: m.msi.base, nombre: m.nombre, cat: m.cat, monto: m.m, f: m.f, msi: m.msi });
  out.push(...pagosDeuda(desde, hasta));
  return out.sort((a, b) => a.f.localeCompare(b.f));
}
const sumaMonto = (a) => redondo(a.reduce((s, x) => s + x.monto, 0));

/* Apartados: una meta se junta en partes iguales, una por pago. */
function lugarMeta(x, inicio) { return x.desde > inicio ? -1 : pagosEntre(x.desde, iso(sumaDias(fecha(inicio), 1))).length - 1; }
const apartadoEn = (inicio) => redondo((E.aj.metas || []).reduce((s, x) => { const i = lugarMeta(x, inicio); return i >= 0 && i < x.partes ? s + x.monto / x.partes : s; }, 0));

function periodosDelante(n) {
  const p = periodo();
  const cortes = [p.inicio, p.fin, ...pagosEntre(iso(sumaDias(fecha(p.fin), 1)), iso(sumaDias(fecha(p.fin), n * 32)))].slice(0, n + 1);
  const presu = presupuestoPeriodo();
  return cortes.slice(0, -1).map((inicio, i) => {
    const fin = cortes[i + 1], cargos = cargosPrevistos(inicio, fin), gastado = i ? 0 : suma(gastos(inicio, fin));
    const porCobrar = sumaMonto(cargos), apartado = apartadoEn(inicio);
    return { inicio, fin, cargos, gastado, porCobrar, apartado, presu, dias: i ? difDias(fecha(inicio), fecha(fin)) : p.faltan, libre: redondo(presu - gastado - porCobrar - apartado) };
  });
}
/* Lo que sueles gastar al día sin contar cobros fijos ni mensualidades: la semana de en medio de las últimas 8. */
function gastoDiarioNormal() {
  const fijos = new Set(recurrentes().map((r) => r.g)), h = hoy(), sem = [];
  for (let i = 1; i <= 8; i++) sem.push(suma(gastos(iso(sumaDias(h, -7 * i)), iso(sumaDias(h, -7 * (i - 1)))).filter((m) => !fijos.has(m.g) && !m.msi)));
  return mediana(sem) / 7 || 0;
}

/* ── Franja del periodo (la firma de la app): cada barra es un día ──────── */
function franja(S) {
  const p = periodo(), h = iso(hoy()), ritmo = S.presu / p.dias || 1;
  const porDia = {}; for (const m of gastos(p.inicio, p.fin)) porDia[m.f] = (porDia[m.f] || 0) + m.m;
  const tope = Math.max(ritmo * 1.5, Math.min(ritmo * 2.6, Math.max(0, ...Object.values(porDia))));
  const cargos = {}; for (const c of S.cargos) (cargos[c.f] = cargos[c.f] || []).push(c);
  const diario = Math.max(0, S.libre) / S.dias;
  const celdas = Array.from({ length: p.dias }, (_, i) => {
    const f = iso(sumaDias(fecha(p.inicio), i)), v = porDia[f] || 0, fut = f > h, d = fecha(f).getDate(), c = cargos[f];
    const alto = Math.min(1, (fut ? diario : v) / tope) * 100;
    const eti = p.dias <= 16 ? d : f === h || (d % 5 === 0 && Math.abs(difDias(fecha(f), hoy())) > 2) ? d : '';
    const que = `${cap(fDiaLargo(f))}: ${fut ? 'por venir' : `gastaste ${fmt(v)}`}${c ? `; se cobra ${c.map((x) => `${x.nombre} ${fmt(x.monto)}`).join(', ')}` : ''}`;
    return `<button class="d ${f === h ? 'hoy' : fut ? 'fut' : ''} ${!fut && v > ritmo * 1.6 ? 'alto' : ''}" data-acc="verDia" data-f="${f}" aria-label="${esc(que)}">${c ? '<u></u>' : ''}<i style="height:${Math.max(fut || v ? 5 : 2.5, alto).toFixed(1)}%"></i><span>${eti}</span></button>`;
  }).join('');
  return `<div class="franja ${p.dias > 16 ? 'larga' : ''}" role="group" aria-label="Tu ${palabraPago()} día por día"><em style="bottom:calc(20px + (100% - 32px) * ${(ritmo / tope).toFixed(3)})"></em>${celdas}<span class="cobro"><i>${ic('i-cartera')}</i><span>${fecha(p.fin).getDate()}</span></span></div>`;
}
/* Lo que te queda, siempre en positivo: primero tu dinero libre, luego lo que ibas a ahorrar. `falta` es lo que ya no cabe en este pago. */
function loQueQueda(x) {
  const aho = Math.max(0, redondo((+E.aj.pago_monto || 0) - x.presu)), uso = Math.max(0, -x.libre);
  return { n: Math.max(0, redondo(x.libre >= 0 ? x.libre : aho - uso)), uso: Math.min(uso, aho), aho, falta: Math.max(0, redondo(uso - aho)) };
}
const notaQueda = (Q) => (Q.falta ? `Lo que falta por cobrarse pasa tu pago por ${fmt(Q.falta)}` : Q.uso ? `Ya usas ${fmt(Q.uso)} de los ${fmt(Q.aho)} que querías ahorrar` : '');
function heroe() {
  const S = periodosDelante(1)[0], p = periodo(), Q = loQueQueda(S), porDia = Q.n / S.dias;
  const partes = [S.porCobrar ? `${fmt(S.porCobrar)} de cobros que faltan` : '', S.apartado ? `${fmt(S.apartado)} que apartaste` : ''].filter(Boolean).join(' y ');
  return `<section class="tarjeta heroe">
    <button class="heroe-b" data-acc="hojaCuenta"><span class="etiqueta">${S.libre >= 0 ? 'Libre' : 'Te queda'} hasta tu pago del ${esc(fDia(p.fin))}</span>
    <span class="cifra num" data-cuenta>${fmt(Q.n)}</span>
    <span class="detalle">${Q.n > 0 ? `<b>${fmt(porDia)} al día</b> · ` : ''}${p.faltan === 1 ? 'mañana cobras' : `faltan ${p.faltan} días`}</span></button>
    ${franja(S)}
    <div class="heroe-pie">${notaQueda(Q) ? `<span>${notaQueda(Q)}</span>` : ''}<span>Llevas <b class="num">${fmt(S.gastado)}</b> de ${fmt(Q.uso ? +E.aj.pago_monto : S.presu)}</span>${partes ? `<span>Ya resté ${partes}</span>` : ''}<button class="ver-de" data-acc="hojaCuenta">Ver de dónde sale ${ic('i-der')}</button></div>
  </section>`;
}

/* ── Pantalla «Plan» ────────────────────────────────────────────────────── */
const rangoTxt = (a, b) => { const x = fecha(a), y = sumaDias(fecha(b), -1); return `${x.getDate()} ${MESES[x.getMonth()]} – ${y.getDate()} ${MESES[y.getMonth()]}`; };
function pagosDeTarjeta(hasta) {
  const h = iso(hoy());
  return [...new Set([...Object.keys(E.aj.cortes || {}), ...tjAvisadas().filter((t) => fichaBanco(t).corte)])].map((tj) => ({ tj, c: cicloTarjeta(tj) })).filter((x) => x.c && x.c.aPagar > 0 && x.c.fechaPago >= h && x.c.fechaPago < hasta)
    .map((x) => ({ tj: x.tj, f: x.c.fechaPago, monto: x.c.aPagar }));
}
function filaCargo(c) {
  const cat = CATS[c.cat] || CATS.otros;
  const acc = c.credito ? `data-acc="verCredito" data-g="${esc(c.credito)}"` : c.msi ? `data-acc="detalle" data-id="${esc(c.id)}"` : c.fijo ? `data-acc="editarFijo" data-id="${esc(c.fijo)}"` : `data-acc="hojaCargo" data-g="${esc(c.g)}"`;
  const que = c.credito ? `Crédito${c.van < 600 ? ` · ${c.van === 1 ? 'último pago' : `faltan ${c.van} pagos`}` : ''}` : c.msi ? `Mensualidad ${c.msi.i} de ${c.msi.n}` : c.tarde ? 'Ya debía llegar' : c.fijo ? 'Pago fijo' : 'Se repite cada mes';
  return `<button class="fila" ${acc}><span class="cat-ic" style="--c:${cat.c}">${ic('c-' + c.cat)}</span>
    <span class="cuerpo"><span class="t1">${esc(c.nombre)}</span><span class="t2">${esc(cap(fDia(c.f)))} · ${que}</span></span><span class="monto num">${fmt(c.monto)}</span></button>`;
}
function vistaPlan() {
  const V = [['pagos', 'Pagos'], ['meses', 'A meses'], ['metas', 'Apartados'], ['grupos', 'Grupos']], v = V.some(([k]) => k === E.planV) ? E.planV : 'pagos';
  const cab = `<header class="encabezado"><div><h1>Plan</h1><div class="sub">${{ pagos: 'Lo que ya está comprometido y lo que te queda', meses: 'Lo que debes, mes por mes', metas: 'Lo que juntas poco a poco', grupos: 'Lo que divides con otros' }[v]}</div></div></header>
  <div class="seg secciones" role="group" aria-label="Secciones del plan">${V.map(([k, n]) => `<button class="${k === v ? 'on' : ''}" data-acc="planV" data-v="${k}" aria-pressed="${k === v}">${n}</button>`).join('')}</div>`;
  if (v === 'meses') return cab + planMeses();
  if (v === 'grupos') return cab + seccionGrupos();
  if (!+E.aj.pago_monto) return `${cab}<div class="tarjeta">${vacio('i-calendario', 'Dime cuánto y cuándo te pagan', 'Con eso armo tus próximas quincenas')}<button class="btn primario ancho" data-acc="editarPago">Poner mi pago</button></div>`;
  const P = periodosDelante(4), metas = E.aj.metas || [], ahorro = +E.aj.pago_monto - P[0].presu, base = +E.aj.pago_monto;
  const pct = (v) => `${Math.max(0, Math.min(100, (v / base) * 100)).toFixed(1)}%`;
  const ver = E.planTodo ? P : P.slice(0, 2), hayCargos = ver.some((x) => x.cargos.length);
  const pagos = pagosDeTarjeta(ver[ver.length - 1].fin);
  if (v === 'metas') return `${cab}
  <div class="seccion"><h2>Apartados</h2><button class="enlace" data-acc="nuevaMeta">Agregar</button></div>
  ${metas.length ? `<div class="tarjeta plana">${metas.map((x) => { const van = Math.max(0, Math.min(x.partes, lugarMeta(x, periodo().inicio) + 1)); return `<button class="cat-fila" style="--c:var(--bien)" data-acc="editarMeta" data-id="${esc(x.id)}"><span class="cat-ic">${ic(van >= x.partes ? 'i-check' : 'i-cartera')}</span><span class="cuerpo"><span class="arriba"><b>${esc(x.n)}</b><span class="monto num">${fmt(x.monto)}</span></span><span class="barrita"><i style="width:${((van / x.partes) * 100).toFixed(1)}%"></i></span><span class="abajo"><span>${van >= x.partes ? 'Completo' : `${fmt(x.monto / x.partes)} por ${palabraPago()}`}</span><span>${van ? `llevas ${fmt((x.monto / x.partes) * van)}` : `empieza el ${esc(fDia(x.desde))}`}</span></span></span></button>`; }).join('')}</div>`
    : '<div class="tarjeta texto-2 peq">Junta para algo en partes: lo resto de tu dinero libre en cada pago. La app sólo lleva la cuenta; el dinero lo guardas tú.</div>'}`;
  return `${cab}
  <button class="asesor-btn" data-acc="alcanza"><span class="ic">${ic('i-chispa')}</span><span><b>¿Me alcanza?</b><small>Pon el precio, de contado o a meses, antes de comprar</small></span>${ic('i-der')}</button>
  <div class="seccion"><h2>Tus próximos pagos</h2></div>
  <div class="tarjeta periodos">${P.map((x, i) => `<div class="per"><div class="arriba"><b>${i ? esc(cap(rangoTxt(x.inicio, x.fin))) : 'Ahora'}</b><span><b class="num">${fmt(loQueQueda(x).n)}</b> ${x.libre < 0 ? 'te quedan' : 'libres'}</span></div>
      <div class="pila" role="img" aria-label="Gastado ${fmt(x.gastado)}, comprometido ${fmt(x.porCobrar)}, ahorro y apartados ${fmt(ahorro + x.apartado)}, libre ${fmt(x.libre)}"><i class="pg" style="width:${pct(x.gastado)}"></i><i class="pc" style="width:${pct(x.porCobrar)}"></i><i class="pa" style="width:${pct(ahorro + x.apartado)}"></i></div>
      <small>${x.libre > 0 ? `${fmt(x.libre / x.dias)} al día` : notaQueda(loQueQueda(x)) || 'justo'}${x.porCobrar ? ` · ${fmt(x.porCobrar)} comprometidos` : ''}</small></div>`).join('')}
    <div class="leyenda"><span><i class="pg"></i>Gastado</span><span><i class="pc"></i>Comprometido</span><span><i class="pa"></i>Ahorro y apartados</span><span><i class="pl"></i>Libre</span></div></div>
  <div class="rejilla"><div>
  <div class="seccion"><h2>Lo que viene</h2><button class="enlace" data-acc="nuevoFijo">Agregar pago fijo</button></div>
  ${hayCargos || pagos.length ? ver.map((x, i) => { const pt = pagos.filter((t) => t.f >= x.inicio && t.f < x.fin); return `${i ? `<div class="dia cobras"><span>${ic('i-cartera')}${esc(cap(fDia(x.inicio)))} · cobras</span><span>${fmt(base)}</span></div>` : ''}
    <div class="tarjeta plana">${pt.map((t) => `<button class="fila" data-acc="abrirTarjeta" data-tj="${esc(t.tj)}"><span class="cat-ic" style="--c:var(--dato)">${ic('i-tarjeta')}</span><span class="cuerpo"><span class="t1">Paga tu ${esc(fichaTarjeta(t.tj).nombre)}</span><span class="t2">A más tardar el ${esc(fDia(t.f))} · ya contado en tus gastos</span></span><span class="monto num fuera-s">${fmt(t.monto)}</span></button>`).join('')}${x.cargos.map(filaCargo).join('') || (pt.length ? '' : '<p class="texto-3 peq centro" style="margin:14px">Nada comprometido</p>')}</div>`; }).join('')
    + `<button class="btn ancho" style="margin-top:12px" data-acc="planTodo">${E.planTodo ? 'Ver menos' : 'Ver más adelante'}</button>`
    : `<div class="tarjeta">${vacio('i-calendario', 'Aún no veo cobros que se repitan', 'Aparecen solos después de tres meses. Si pagas renta o colegiatura, agrégala.')}</div>`}
  </div></div>`;
}

/* ── Pagos fijos, apartados y compras a meses ───────────────────────────── */
function hojaFijo(id) {
  const x = (E.aj.fijos || []).find((y) => y.id === id) || { n: '', monto: '', dia: 1, cat: 'servicios' };
  E.edCat = x.cat;
  abrirHoja(`${cabHoja(id ? 'Pago fijo' : 'Agregar pago fijo')}
    <label class="campo"><span>¿Qué es?</span><input id="fiN" value="${esc(x.n)}" placeholder="Ej. renta, colegiatura" maxlength="40" autocomplete="off"></label>
    <div class="dos"><label class="campo"><span>Cuánto</span><input id="fiM" inputmode="decimal" value="${x.monto}" placeholder="$0" autocomplete="off"></label>
      <label class="campo"><span>Día del mes</span><input id="fiD" inputmode="numeric" value="${x.dia}" autocomplete="off"></label></div>
    <h4>Categoría</h4>${rejillaCats(['servicios', 'suscripciones', 'salud', 'transporte', 'compras', 'super', 'entretenimiento', 'transferencias'], x.cat, 'edCat')}
    <button class="btn primario ancho" style="margin-top:18px" data-acc="guardarFijo" data-id="${esc(id || '')}">Guardar</button>
    ${id ? `<button class="btn ancho peligro" style="margin-top:8px" data-acc="borrarFijo" data-id="${esc(id)}">Ya no lo pago</button>` : ''}`);
}
function hojaMeta(id, pre = {}) {
  const x = (E.aj.metas || []).find((y) => y.id === id) || { n: '', monto: '', partes: 4, ...pre };
  abrirHoja(`${cabHoja(id ? 'Apartado' : 'Apartar para algo')}
    <label class="campo"><span>¿Para qué?</span><input id="meN" value="${esc(x.n)}" placeholder="Ej. viaje, regalo, llantas" maxlength="40" autocomplete="off"></label>
    <div class="dos"><label class="campo"><span>Cuánto necesitas</span><input id="meM" inputmode="decimal" value="${x.monto}" placeholder="$0" autocomplete="off"></label>
      <label class="campo"><span>En cuántas ${palabraPagos(2)}</span><input id="meP" inputmode="numeric" value="${x.partes}" autocomplete="off"></label></div>
    <p class="texto-3 peq" style="margin:0 2px 16px">Empieza en tu próximo pago. La app lo resta de tu dinero libre; tú guardas el dinero donde quieras.</p>
    <button class="btn primario ancho" data-acc="guardarMeta" data-id="${esc(id || '')}">Guardar</button>
    ${id ? `<button class="btn ancho peligro" style="margin-top:8px" data-acc="borrarMeta" data-id="${esc(id)}">Quitar apartado</button>` : ''}`);
}
/* Bloque del detalle: sólo compras con tarjeta que valga la pena repartir. */
function bloqueMsi(m) {
  if (m.tipo !== 'compra' || m.tj === 'EFECTIVO' || m.trozo) return '';
  const total = m.msi ? m.msi.total : m.m;
  if (!m.msi && total < 300) return '';
  const n = m.msi ? m.msi.n : 1;
  return `<h4>¿Fue a meses sin intereses?</h4><div class="chips" style="flex-wrap:wrap;margin:0;padding:0">${[1, ...MSI].map((x) => `<button class="chip ${x === n ? 'on' : ''}" data-acc="ponerMsi" data-id="${esc(m.id)}" data-n="${x}">${x === 1 ? 'No' : x}</button>`).join('')}</div>
    ${m.msi ? `<p class="texto-2 peq" style="margin:8px 2px 0">${fmt2(total)} en ${n} pagos de ${fmt2(m.m)}. Cada uno cuenta en su mes.</p>` : ''}`;
}

/* ── ¿Me alcanza? ───────────────────────────────────────────────────────── */
function evaluarCompra(monto, n) {
  const P = periodosDelante(8), diario = gastoDiarioNormal(), h = iso(hoy());
  const cuota = monto / n, fechas = Array.from({ length: n }, (_, i) => (i ? sumaMeses(h, i) : h));
  const R = P.map((x) => { const pago = cuota * fechas.filter((f) => f >= x.inicio && f < x.fin).length; return { ...x, pago, queda: x.libre - pago, vida: diario * x.dias }; });
  const toca = R.filter((x) => x.pago);
  const nivel = toca.every((x) => x.queda >= x.vida) ? 'si' : toca.every((x) => x.queda >= 0) ? 'justo' : 'no';
  const peor = toca.reduce((a, x) => (x.queda - x.vida < a.queda - a.vida ? x : a));
  return { P, R, cuota, nivel, diario, peor, ahora: R[0] };
}
function salidas(monto, n, V) {
  const out = [];
  const j = V.P.findIndex((x, i) => i && x.libre - monto >= V.diario * x.dias);
  if (j > 0) out.push({ t: `Espera a tu pago del ${fDia(V.P[j].inicio)}`, s: 'Ahí sí cabe completo, de contado.' });
  const sobra = mediana(V.P.slice(1).map((x) => x.libre - V.diario * x.dias));
  if (sobra > 0) { const partes = Math.max(2, Math.ceil(monto / (sobra * 0.7))); if (partes <= 12 && !(j === 1)) out.push({ t: `Apártalo en ${partes} ${palabraPagos(partes)}`, s: `${fmt(monto / partes)} de cada pago, sin deberle a nadie.`, acc: 'apartarCompra', d: `data-m="${monto}" data-p="${partes}"` }); }
  if (n === 1) { const k = MSI.find((x) => evaluarCompra(monto, x).nivel === 'si'); if (k) out.push({ t: `A ${k} meses sin intereses sí cabe`, s: `${fmt(monto / k)} al mes, si la tienda los ofrece.`, acc: 'alMeses', d: `data-n="${k}"` }); }
  return out;
}
function hojaAlcanza() {
  if (!+E.aj.pago_monto) { hojaPago(); avisar('Primero dime cuánto te pagan'); return; }
  E.al = { n: 1 };
  abrirHoja(`${cabHoja('¿Me alcanza?')}
    <label class="precio"><span>$</span><input id="alM" inputmode="decimal" placeholder="0" autocomplete="off" aria-label="Precio"></label>
    <label class="campo"><input id="alQ" placeholder="¿Qué es? (opcional: tenis, cena, vuelo…)" maxlength="60" autocomplete="off" aria-label="Qué vas a comprar"></label>
    <div class="seg meses" role="group" aria-label="Forma de pago">${[1, ...MSI].map((x) => `<button class="${x === 1 ? 'on' : ''}" data-acc="alMeses" data-n="${x}">${x === 1 ? 'Contado' : x}</button>`).join('')}</div>
    <div id="alR" aria-live="polite"><p class="texto-3 peq centro" style="margin:22px 8px">Reviso tu dinero libre, lo que falta por cobrarse y lo que sueles gastar.</p></div>`);
  setTimeout(() => $('#alM') && $('#alM').focus(), 250);
}
function pintarAlcanza() {
  const c = $('#alR'); if (!c) return;
  const monto = numero($('#alM').value), n = E.al.n;
  if (!(monto > 0)) { c.innerHTML = '<p class="texto-3 peq centro" style="margin:22px 8px">Escribe el precio.</p>'; return; }
  const V = evaluarCompra(monto, n), a = V.ahora, horas = monto * horaPorPeso(), q = $('#alQ').value.trim();
  const alDia = Math.max(0, a.libre) / a.dias, luego = Math.max(0, a.queda) / a.dias;
  const giro = q ? giroDeTexto(q) : null, tj = giro && recomendar(giro, monto)[0];
  const T = { si: ['Sí te alcanza', n === 1 ? `Te quedan ${fmt(a.queda)} para ${a.dias === 1 ? 'mañana' : `los ${a.dias} días que faltan`}.` : `Serían ${fmt(V.cuota)} al mes y sigues con margen.`],
    justo: ['Te alcanza, pero justo', n === 1 ? `Te quedarían ${fmt(luego)} al día y sueles gastar ${fmt(V.diario)}.` : `En la ${palabraPago()} más apretada te quedarían ${fmt(V.peor.queda)}.`],
    no: ['Por ahora no te alcanza', n === 1 ? `Te faltan ${fmt(-a.queda)} para no pasarte antes de tu pago.` : `Hay ${palabraPagos(2)} en las que te faltarían ${fmt(-V.peor.queda)}.`] }[V.nivel];
  if (palabraPago() === 'mes') T[1] = T[1].replace('En la mes', 'En el mes').replace('más apretada', 'más apretado').replace('en las que', 'en los que');
  const base = Math.max(a.presu, a.gastado + a.porCobrar + a.apartado + a.pago), w = (v) => `${((v / base) * 100).toFixed(1)}%`;
  c.innerHTML = `<div class="dictamen ${V.nivel}"><b>${T[0]}</b><p>${T[1]}</p>
      <div class="pila"><i class="pg" style="width:${w(a.gastado)}"></i><i class="pc" style="width:${w(a.porCobrar + a.apartado)}"></i><i class="pn" style="width:${w(a.pago)}"></i></div>
      <div class="leyenda"><span><i class="pg"></i>Gastado</span><span><i class="pc"></i>Comprometido</span><span><i class="pn"></i>Esta compra</span><span><i class="pl"></i>Libre</span></div></div>
    <div class="datos">
      <div><span>Para gastar al día</span><b class="num">${fmt(alDia)} → ${fmt(luego)}</b></div>
      ${horas >= 1 ? `<div><span>Te cuesta</span><b>${horasTxt(horas)}</b></div>` : ''}
      ${tj && tj.tasa > 0 ? `<div><span>Paga con</span><b>${esc(tj.F.nombre)} · te regresa ${fmt(tj.gana)}</b></div>` : ''}</div>
    ${V.nivel === 'si' ? '' : salidas(monto, n, V).map((s) => (s.acc ? `<button class="salida" data-acc="${s.acc}" ${s.d}>` : '<div class="salida">') + `<span><b>${esc(s.t)}</b><small>${esc(s.s)}</small></span>${s.acc ? ic('i-der') + '</button>' : '</div>'}`).join('')}
    <p class="texto-3 peq" style="margin:14px 2px 0">Es una cuenta con tu pago, tus gastos registrados y los cobros que se repiten. No conoce el saldo de tu banco.</p>`;
}

/* ── Tu semana ──────────────────────────────────────────────────────────── */
function laminasSemana() {
  const h = hoy(), ini = iso(sumaDias(h, -7)), fin = iso(h), S = gastos(ini, fin), total = suma(S);
  if (S.length < 3) return [];
  const sem = Array.from({ length: 8 }, (_, i) => gastos(iso(sumaDias(h, -7 * (i + 2))), iso(sumaDias(h, -7 * (i + 1)))));
  const normal = mediana(sem.map(suma)), dif = total - normal, hist = normal > 0;
  const dias = Array.from({ length: 7 }, (_, i) => { const f = iso(sumaDias(h, i - 7)); return { f, v: suma(S.filter((m) => m.f === f)) }; }), maxD = Math.max(1, ...dias.map((d) => d.v));
  const cero = dias.filter((d) => !d.v).length;
  const L = [{ t: 'Tu semana', g: fmt(total), s: hist ? (Math.abs(dif) < normal * 0.08 ? 'Casi igual que una semana normal tuya.' : `${fmt(Math.abs(dif))} ${dif > 0 ? 'más' : 'menos'} que una semana normal tuya.`) : `${S.length} gastos en 7 días.`,
    x: `<div class="sem-barras">${dias.map((d) => `<span><i style="height:${Math.max(2, (d.v / maxD) * 100).toFixed(0)}%"></i>${DIAS[fecha(d.f).getDay()]}</span>`).join('')}</div>` }];
  const cats = agrupar(S, 'cat').map((c) => ({ ...c, d: c.total - sem.reduce((a, w) => a + suma(w.filter((m) => m.cat === c.k)), 0) / 8 })).sort((a, b) => b.d - a.d);
  if (hist && cats[0].d > 80) L.push({ t: 'Lo que más subió', g: CATS[cats[0].k].n, s: `${fmt(cats[0].total)} en la semana: ${fmt(cats[0].d)} más que de costumbre.`, x: cats[0].movs.sort((a, b) => b.m - a.m).slice(0, 3).map((m) => `<div class="sem-fila"><span>${esc(m.nombre)}</span><b>${fmt(m.m)}</b></div>`).join('') });
  const top = agrupar(S, 'g').sort((a, b) => b.n - a.n)[0];
  if (top.n >= 3) L.push({ t: 'Tu lugar de la semana', g: esc(top.movs[0].nombre), s: `Fuiste ${top.n} veces y dejaste ${fmt(top.total)}.` });
  if (cero) L.push({ t: 'Días sin gastar', g: String(cero), s: cero >= 3 ? 'Muy buen ritmo. Son los que más ayudan a llegar al pago.' : 'Uno más a la semana ya se nota al final del mes.' });
  const viene = cargosPrevistos(fin, iso(sumaDias(h, 7)));
  L.push(viene.length ? { t: 'Esta semana se cobra', g: fmt(sumaMonto(viene)), s: 'Ya está restado de tu dinero libre.', x: viene.slice(0, 4).map((c) => `<div class="sem-fila"><span>${esc(c.nombre)}<small>${esc(fDia(c.f))}</small></span><b>${fmt(c.monto)}</b></div>`).join('') } : { t: 'Esta semana', g: 'Sin cobros', s: 'No veo cargos que se repitan en los próximos 7 días.' });
  if (+E.aj.pago_monto) { const s = periodosDelante(1)[0], p = periodo(); L.push({ t: 'Para llegar bien', g: s.libre > 0 ? `${fmt(s.libre / s.dias)} al día` : 'Sólo lo necesario', s: s.libre > 0 ? `Con eso llegas a tu pago del ${fDia(p.fin)} sin pasarte.` : `Ya usaste lo de esta ${palabraPago()}. Cobras el ${fDia(p.fin)}.` }); }
  return L;
}
let semanaT = null;
function abrirSemana() {
  E.sem = { L: laminasSemana(), i: 0 };
  if (!E.sem.L.length) return;
  const d = document.createElement('div');
  d.id = 'semana'; d.className = 'semana'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', 'Tu semana'); d.tabIndex = -1;
  document.body.append(d); document.documentElement.style.overflow = 'hidden';
  pintarSemana(); d.focus();
}
function pintarSemana() {
  const { L, i } = E.sem, x = L[i], d = $('#semana');
  clearTimeout(semanaT);
  d.innerHTML = `<div class="sem-prog">${L.map((_, j) => `<i class="${j < i ? 'ya' : j === i ? 'va' : ''}"></i>`).join('')}</div>
    <button class="sem-x" data-acc="cerrarSemana" aria-label="Cerrar">${ic('i-x')}</button>
    <button class="sem-lado izq" data-acc="semanaMover" data-d="-1" aria-label="Anterior"></button><button class="sem-lado der" data-acc="semanaMover" data-d="1" aria-label="Siguiente"></button>
    <div class="sem-cuerpo"><h2>${x.t}</h2><div class="g">${x.g}</div><p>${esc(x.s)}</p>${x.x || ''}</div><small class="sem-n">${i + 1} de ${L.length}</small>`;
  if (!quieto()) semanaT = setTimeout(() => moverSemana(1), 7000);
}
function moverSemana(n) {
  const i = E.sem.i + n;
  if (i >= E.sem.L.length) { cerrarSemana(); return; }
  E.sem.i = Math.max(0, i); pintarSemana();
}
function cerrarSemana() {
  clearTimeout(semanaT); const d = $('#semana'); if (d) d.remove();
  document.documentElement.style.overflow = '';
  guardar('mf_semana', iso(hoy()));
}
function botonSemana() {
  const vista = leer('mf_semana');
  if (vista && difDias(fecha(vista), hoy()) < 5) return '';
  return laminasSemana().length ? `<button class="llamado semana-btn" data-acc="verSemana"><span class="ic">${ic('i-grafica')}</span><span><b>Tu semana en 30 segundos</b><span>Qué subió, qué se cobra y cómo llegar al pago</span></span>${ic('i-der')}</button>` : '';
}

const conDeshacer = (txt, f) => { const antes = JSON.stringify(E.aj); f(); guardarAjustes(); preparar(); cerrarHojaSinGuardar(); repintar(); avisar(txt, () => { E.aj = JSON.parse(antes); guardarAjustes(); preparar(); repintar(); }); };
const ACC_PLAN = {
  planTodo: () => { E.planTodo = !E.planTodo; repintar(); },
  edCat: (d, b) => { E.edCat = d.cat; b.parentElement.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); },
  nuevoFijo: () => hojaFijo(), editarFijo: (d) => hojaFijo(d.id),
  guardarFijo: (d) => {
    const n = $('#fiN').value.trim(), monto = redondo(numero($('#fiM').value)), dia = Math.min(31, Math.max(1, Math.round(numero($('#fiD').value)) || 1));
    if (!n || !(monto > 0)) { avisar('Falta el nombre o el monto'); return; }
    conDeshacer('Guardado', () => { const x = { id: d.id || 'f' + Date.now(), n, monto, dia, cat: E.edCat }; E.aj.fijos = [...(E.aj.fijos || []).filter((y) => y.id !== x.id), x]; });
  },
  borrarFijo: (d) => conDeshacer('Quitado', () => { E.aj.fijos = E.aj.fijos.filter((x) => x.id !== d.id); }),
  hojaCargo: (d) => {
    const r = recurrentes().find((x) => x.g === d.g); if (!r) return;
    abrirHoja(`${cabHoja(r.nombre)}<p class="texto-2" style="margin-top:0">Lo pones casi igual cada mes: ${fmt2(r.monto)}, alrededor del día ${r.dia}. Por eso lo resto de tu dinero libre antes de que se cobre.</p>
      <button class="btn primario ancho" data-acc="fichaComercio" data-g="${esc(r.g)}">Ver sus cobros</button><button class="btn ancho" style="margin-top:8px" data-acc="noRecurre" data-g="${esc(r.g)}">Ya no lo pago</button>`);
  },
  noRecurre: (d) => conDeshacer('Ya no lo esperaré', () => { E.aj.sinRec = { ...(E.aj.sinRec || {}), [d.g]: 1 }; }),
  nuevaMeta: () => hojaMeta(), editarMeta: (d) => hojaMeta(d.id),
  apartarCompra: (d) => { const n = $('#alQ').value.trim(); hojaMeta(null, { n: cap(n), monto: +d.m, partes: +d.p }); },
  guardarMeta: (d) => {
    const n = $('#meN').value.trim(), monto = redondo(numero($('#meM').value)), partes = Math.min(60, Math.max(1, Math.round(numero($('#meP').value)) || 1));
    if (!n || !(monto > 0)) { avisar('Falta el nombre o el monto'); return; }
    conDeshacer('Guardado', () => { const v = (E.aj.metas || []).find((x) => x.id === d.id), x = { id: d.id || 'a' + Date.now(), n, monto, partes, desde: v ? v.desde : periodo().fin }; E.aj.metas = [...(E.aj.metas || []).filter((y) => y.id !== x.id), x]; });
  },
  borrarMeta: (d) => conDeshacer('Apartado quitado', () => { E.aj.metas = E.aj.metas.filter((x) => x.id !== d.id); }),
  nuevoMsi: () => hojaManual({ desc: '', cat: 'compras', msi: true }),
  ponerMsi: (d) => {
    const c = { ...(E.aj.cambios[d.id] || {}) }; if (+d.n > 1) c.msi = +d.n; else delete c.msi;
    if (Object.keys(c).length) E.aj.cambios[d.id] = c; else delete E.aj.cambios[d.id];
    guardarAjustes(); preparar(); repintar(); hojaDetalle(d.id); avisar(+d.n > 1 ? `Repartido en ${d.n} meses` : 'Cuenta completo');
  },
  alcanza: hojaAlcanza,
  alMeses: (d) => { E.al.n = +d.n; document.querySelectorAll('.meses button').forEach((x) => x.classList.toggle('on', x.dataset.n === d.n)); pintarAlcanza(); },
  verSemana: abrirSemana, cerrarSemana: () => { cerrarSemana(); repintar(); }, semanaMover: (d) => moverSemana(+d.d),
};
/* La cifra grande se acomoda y se separa con comas mientras se escribe. */
function acomodarPrecio(i) {
  if (i.selectionStart === i.value.length) { const [a, ...d] = i.value.replace(/[^\d.]/g, '').split('.'); i.value = (a ? Number(a.slice(0, 9)).toLocaleString('es-MX') : d.length ? '0' : '') + (d.length ? '.' + d.join('').slice(0, 2) : ''); }
  i.style.width = `${Math.max(1.2, i.value.replace(/[.,]/g, '').length * 1.02 + (i.value.match(/[.,]/g) || []).length * 0.42)}ch`;
}
document.addEventListener('input', (e) => { if (e.target.closest && e.target.closest('.precio')) acomodarPrecio(e.target); }, true);
document.addEventListener('input', (e) => { if (e.target.id === 'alM' || e.target.id === 'alQ') { clearTimeout(E.tal); E.tal = setTimeout(pintarAlcanza, 120); } });
document.addEventListener('keydown', (e) => {
  if (!document.getElementById('semana')) return;
  if (e.key === 'Escape') ACC_PLAN.cerrarSemana(); else if (e.key === 'ArrowRight') moverSemana(1); else if (e.key === 'ArrowLeft') moverSemana(-1);
});
