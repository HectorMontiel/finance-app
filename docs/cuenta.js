/* Mis Finanzas — de dónde sale tu número: el desglose del dinero libre y la misma gráfica para una sola tarjeta. */
'use strict';

/* Días que enseña la gráfica de una tarjeta: tu periodo de pago; si ahí no la usaste, el último mes con gastos. */
function rangoTj(tj) {
  const h = iso(hoy()), p = +E.aj.pago_monto ? periodo() : { inicio: mesDe(h) + '-01', fin: mesMas(mesDe(h), 1) + '-01' };
  const de = (a, b) => gastos(a, b).filter((m) => m.tj === tj);
  if (de(p.inicio, p.fin).length) return { ...p, actual: true, movs: de(p.inicio, p.fin) };
  const u = E.movs.find((m) => m.tj === tj && esGasto(m)); if (!u) return { ...p, actual: true, movs: [] };
  const k = mesDe(u.f), R = { inicio: k + '-01', fin: mesMas(k, 1) + '-01' }; return { ...R, actual: false, k, movs: de(R.inicio, R.fin) };
}
function barrasTj(tj, R) {
  const h = iso(hoy()), n = difDias(fecha(R.inicio), fecha(R.fin)), dia = {}; for (const m of R.movs) dia[m.f] = (dia[m.f] || 0) + m.m;
  const V = Object.values(dia).sort((a, b) => a - b), med = V.length ? V[Math.floor(V.length / 2)] : 0, tope = Math.max(1, Math.min(V[V.length - 1] || 1, med * 5 || 1));
  return `<div class="franja ${n > 16 ? 'larga' : ''}" role="group" aria-label="Día por día">${Array.from({ length: n }, (_, i) => {
    const f = iso(sumaDias(fecha(R.inicio), i)), v = dia[f] || 0, fut = f > h, d = fecha(f).getDate();
    return `<button class="d ${f === h ? 'hoy' : ''} ${v > med * 2.5 && V.length > 3 ? 'alto' : ''} ${fut ? 'nada' : ''}" data-acc="verDia" data-f="${f}" data-tj="${esc(tj)}" ${v ? '' : 'disabled'} aria-label="${esc(`${cap(fDiaLargo(f))}: ${fmt(v)}`)}"><i style="height:${v ? Math.max(5, Math.min(100, (v / tope) * 100)).toFixed(1) : 2.5}%"></i><span>${n <= 16 || d === 1 || d % 5 === 0 ? d : ''}</span></button>`; }).join('')}</div>`;
}
function hoyDeTarjeta() {
  const tj = E.hoyTj, F = fichaTarjeta(tj), R = rangoTj(tj), g = suma(R.movs), todo = suma(gastos(R.inicio, R.fin)), efe = tj === 'EFECTIVO';
  const kH = mesDe(iso(hoy())), cb = R.actual ? cbDelMes(tj, kH) : 0, cats = agrupar(R.movs, 'cat'), ult = E.movs.filter((m) => m.tj === tj).slice(0, 6), dHoy = suma(R.movs.filter((m) => m.f === iso(hoy())));
  const suyo = (x) => x.replace(/data-acc="verCategoria"/g, `data-acc="movsTarjeta" data-tj="${esc(tj)}"`);
  const et = !R.actual ? `Gastado en ${fMes(R.k)}` : +E.aj.pago_monto ? `Gastado desde tu pago del ${fDia(R.inicio)}` : 'Gastado este mes';
  return `<div class="bolsillo">${efe ? '' : `<button class="bolsillo-t" data-acc="abrirTarjeta" data-tj="${esc(tj)}" aria-label="Abrir ${esc(F.corto)}">${plastico(F)}</button>`}
    <section class="tarjeta heroe"><button class="heroe-b" data-acc="hojaCuenta" data-tj="${esc(tj)}"><span class="etiqueta">${esc(et)}</span><span class="cifra num" data-cuenta>${fmt(g)}</span>
      <span class="detalle"><b>${todo ? Math.round((100 * g) / todo) : 0} %</b> de todo tu gasto${R.actual && dHoy ? ` · ${fmt(dHoy)} hoy` : ''}</span></button>
      ${barrasTj(tj, R)}
      <div class="heroe-pie">${cb ? `<span>Este mes te devolvió <b class="num">${fmt2(cb)}</b></span>` : ''}<button class="ver-de" data-acc="hojaCuenta" data-tj="${esc(tj)}">Ver el desglose ${ic('i-der')}</button></div></section></div>
    ${efe ? '' : bloqueCorte(F) + bloqueLinea(F, true)}
    <div class="rejilla"><div><div class="seccion"><h2>Últimos movimientos</h2><button class="enlace" data-acc="movsTarjeta" data-tj="${esc(tj)}" data-todo="1">Ver todos</button></div>
      <div class="tarjeta plana">${ult.map(filaMov).join('') || vacio('i-lista', 'Sin movimientos', 'con esta tarjeta')}</div></div>
    <div><div class="seccion"><h2>En qué se va</h2></div><div class="tarjeta plana">${suyo(listaCategorias(cats, 'mes', [R.inicio, R.fin]))}</div></div></div>`;
}

/* ── El desglose: la cuenta completa, renglón por renglón ───────────────── */
function hojaCuenta(tj, v) {
  const S = !tj && periodosDelante(1)[0], R = tj ? rangoTj(tj) : { ...periodo(), movs: gastos(S.inicio, S.fin) }, M = R.movs, g = suma(M); E.cta = { tj: tj || '', v: v || (E.cta && E.cta.v) || 'cat' }; if (tj && E.cta.v === 'tj') E.cta.v = 'cat';
  const pago = +E.aj.pago_monto || 0, ahorro = redondo(pago - presupuestoPeriodo()), V = E.cta.v;
  const f = (n, d, m, c, acc) => `<${acc ? `button data-acc="${acc}"` : 'div'} class="cta-f ${c || ''}"><span>${n}${d ? `<small>${d}</small>` : ''}</span><b class="num">${m}</b></${acc ? 'button' : 'div'}>`;
  const cuenta = tj ? '' : `<div class="tarjeta lisa cta">${f('Tu pago', `del ${esc(fDia(S.inicio))}`, fmt(pago), '', 'editarPago')}${ahorro ? f('Lo que quieres ahorrar', `${+E.aj.meta_ahorro} % de tu pago`, `−${fmt(ahorro)}`, '', 'editarPago') : ''}${S.apartado ? f('Lo que apartaste', 'para tus metas', `−${fmt(S.apartado)}`) : ''}${f('Lo que ya gastaste', `${M.length} ${M.length === 1 ? 'movimiento' : 'movimientos'}`, `−${fmt(g)}`)}${S.porCobrar ? f('Cobros que faltan', esc(S.cargos.slice(0, 3).map((c) => c.nombre).join(', ') + (S.cargos.length > 3 ? '…' : '')), `−${fmt(S.porCobrar)}`) : ''}${f(S.libre < 0 ? 'Te pasaste' : 'Te queda libre', '', `${S.libre < 0 ? '−' : ''}${fmt(Math.abs(S.libre))}`, `total ${S.libre < 0 ? 'sube' : 'baja'}`)}</div>`;
  const X = M.filter((m) => m.fmt === 'X'), fx = X.length ? `<p class="texto-2 peq">${fmt(suma(X))} de esto ${X.length === 1 ? 'entró' : 'entraron'} de un archivo que subiste. Si algo no es tuyo, tócalo y quítalo.</p>` : '';
  const T = agrupar(M, 'tj'), op = [['cat', 'En qué'], ...(tj || T.length < 2 ? [] : [['tj', 'Con qué tarjeta']]), ['max', 'Los más grandes']];
  const lista = !M.length ? vacio('i-cartera', 'Sin gastos', 'en estos días') : V === 'max' ? [...M].sort((a, b) => b.m - a.m).slice(0, 12).map(filaMov).join('')
    : V === 'tj' ? T.map((x) => { const F = x.k ? fichaTarjeta(x.k) : null; return `<button class="cat-fila" style="--c:var(--dato)" data-acc="movsTarjeta" data-tj="${esc(x.k || '')}" data-desde="${R.inicio}" data-hasta="${R.fin}" ${x.k ? '' : 'disabled'}><span class="cat-ic">${F && x.k !== 'EFECTIVO' ? miniP(F) : ic('i-cartera')}</span><span class="cuerpo"><span class="arriba"><b>${esc(x.k ? (x.k === 'EFECTIVO' ? 'Efectivo' : F.corto) : 'Sin tarjeta')}</b><span class="monto num">${fmt(x.total)}</span></span><span class="barrita"><i style="width:${((100 * x.total) / T[0].total).toFixed(1)}%"></i></span><span class="abajo"><span>${x.n} ${x.n === 1 ? 'movimiento' : 'movimientos'}</span><span>${Math.round((100 * x.total) / g)} %</span></span></span></button>`; }).join('')
      : listaCategorias(agrupar(M, 'cat'), 'mes', [R.inicio, R.fin]).replace(/data-acc="verCategoria"/g, tj ? `data-acc="movsTarjeta" data-tj="${esc(tj)}"` : 'data-acc="verCategoria"');
  abrirHoja(`${cabHoja(tj ? `${tj === 'EFECTIVO' ? 'Efectivo' : fichaTarjeta(tj).nombre}: ${fmt(g)}` : 'De dónde sale')}${tj ? `<p class="texto-2" style="margin-top:0">${esc(cap(rangoTxt(R.inicio, R.fin)))} · ${M.length} ${M.length === 1 ? 'movimiento' : 'movimientos'}</p>` : cuenta}${fx}
    <div class="seg" style="margin:14px 0 10px">${op.map(([k, n]) => `<button class="${k === V ? 'on' : ''}" data-acc="ctaV" data-v="${k}" aria-pressed="${k === V}">${n}</button>`).join('')}</div><div class="tarjeta plana lisa">${lista}</div>`);
}
const ACC_DESGLOSE = {
  hojaCuenta: (d) => hojaCuenta(d.tj || ''),
  ctaV: (d) => { const h = $('#hoja .hoja') || $('#hoja'), y = h.scrollTop; hojaCuenta(E.cta.tj, d.v); h.scrollTop = y; },
};
