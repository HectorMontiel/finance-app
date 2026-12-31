/* Mis Finanzas — ordenar, ver cada día, desglosar y decir qué cambió. También: ¿fue uno o fueron dos cobros? */
'use strict';

/* ── Ordenar ────────────────────────────────────────────────────────────── */
const ORDENES = [['', 'Recientes'], ['mayor', 'Mayor a menor'], ['menor', 'Menor a mayor']];
const segOrden = (v, acc) => `<div class="seg orden" role="group" aria-label="Ordenar">${ORDENES.map(([k, n]) => `<button class="${(v || '') === k ? 'on' : ''}" data-acc="${acc}" data-v="${k}" aria-pressed="${(v || '') === k}">${n}</button>`).join('')}</div>`;
const ordenar = (L, o) => (o ? [...L].sort((a, b) => (o === 'mayor' ? b.m - a.m : a.m - b.m) || (b.f + (b.h || '')).localeCompare(a.f + (a.h || ''))) : L);
const porDiaDe = (L) => { const t = {}; for (const m of L) if (esGasto(m)) t[m.f] = (t[m.f] || 0) + m.m; return t; };
/* Al ordenar por monto se pierde el día: va en el renglón, con lo que gastaste ese día. */
const filaConDia = (m, t) => filaMov(m).replace('class="fila"', 'class="fila larga"').replace(/(<span class="t2">)[\s\S]*?(<\/span><\/span>)/, (_, a, b) => `${a}${m.revisar ? '<b style="color:var(--aviso)">Por confirmar</b> · ' : ''}${esc(cap(fDia(m.f)))}${t[m.f] > m.m + 0.5 ? ` · ese día ${fmt(t[m.f])}` : ''}${b}`);
const cabDia = (f, total, tj) => `<button class="dia" data-acc="verDia" data-f="${f}" ${tj ? `data-tj="${esc(tj)}"` : ''} aria-label="${esc(`Ver el ${fDiaLargo(f)}`)}"><span>${esc(cap(fDiaLargo(f)))}</span><span>${total ? fmt(total) : ''}${ic('i-der')}</span></button>`;
function listaOrdenada(L, o, tj, tope) {
  const t = porDiaDe(L), V = ordenar(L, o).slice(0, tope || 1e4); if (o) return `<div class="tarjeta plana" style="margin-top:8px">${V.map((m) => filaConDia(m, t)).join('')}</div>`;
  let h = '', d = ''; for (const m of V) { if (m.f !== d) { h += `${d ? '</div>' : ''}${cabDia(m.f, t[m.f], tj)}<div class="tarjeta plana">`; d = m.f; } h += filaMov(m); } return h + (d ? '</div>' : '');
}

/* ── Desglose: en qué, dónde, qué días y de qué tamaño ──────────────────── */
const TAMANOS = [['Hasta $100', 0, 100], ['$100 a $300', 100, 300], ['$300 a $1,000', 300, 1000], ['Más de $1,000', 1000, Infinity]];
function filasDesglose(ms, v, R, tj) {
  const total = suma(ms) || 1, barra = (x) => `<span class="barrita"><i style="width:${Math.min(100, (100 * x) / total).toFixed(1)}%"></i></span>`, veces = (n) => `${n} ${n === 1 ? 'vez' : 'veces'}`;
  const fila = (c, i, n, t, det, attr) => `<${attr ? `button ${attr}` : 'div'} class="cat-fila" style="--c:${c}"><span class="cat-ic chico">${ic(i)}</span><span class="cuerpo"><span class="arriba"><b>${esc(n)}</b><span class="monto num">${fmt(t)}</span></span>${barra(t)}<small class="det">${esc(det)}</small></span></${attr ? 'button' : 'div'}>`;
  const pct = (x) => `${Math.round((100 * x) / total)} %`;
  if (v === 'dias') {
    const D = [0, 0, 0, 0, 0, 0, 0], N = [0, 0, 0, 0, 0, 0, 0]; for (const m of ms) { const d = fecha(m.f).getDay(); D[d] += m.m; N[d]++; }
    return [1, 2, 3, 4, 5, 6, 0].filter((d) => N[d]).map((d) => fila('var(--dato)', 'i-calendario', cap(new Date(2024, 0, 7 + d).toLocaleDateString('es-MX', { weekday: 'long' })), D[d], `${pct(D[d])} · ${N[d]} ${N[d] === 1 ? 'compra' : 'compras'}`)).join('');
  }
  if (v === 'tam') return TAMANOS.map(([n, a, b]) => { const L = ms.filter((m) => m.m > a && m.m <= b), t = suma(L); return L.length ? fila('var(--dato)', 'i-cartera', n, t, `${pct(t)} · ${L.length} ${L.length === 1 ? 'compra' : 'compras'}`) : ''; }).join('');
  if (v === 'com') return agrupar(ms, 'g').slice(0, 12).map((x) => { const m = x.movs[0]; return fila((CATS[m.cat] || CATS.otros).c, `c-${m.cat}`, m.nombre, x.total, `${pct(x.total)} · ${veces(x.n)}${x.n > 1 ? ` de ${fmt(x.total / x.n)}` : ''}`, `data-acc="fichaComercio" data-g="${esc(x.k)}"`); }).join('');
  if (v === 'sub') {
    const G = {}; for (const m of ms) { const k = `${m.cat}|${m.sub || ''}`; (G[k] = G[k] || []).push(m); }
    return Object.entries(G).map(([k, L]) => ({ k, L, t: suma(L) })).sort((a, b) => b.t - a.t).slice(0, 14).map(({ k, L, t }) => { const [c, s] = k.split('|'), C = CATS[c] || CATS.otros; return fila(C.c, `c-${c}`, s ? cap(s) : `${C.n}, sin detalle`, t, `${pct(t)} · ${veces(L.length)}${L.length > 1 ? ` de ${fmt(t / L.length)}` : ''}`, `data-acc="verCategoria" data-cat="${esc(c)}" ${s ? `data-sub="${esc(s)}"` : ''} data-desde="${R.desde}" data-hasta="${R.hasta}"`); }).join('');
  }
  return agrupar(ms, 'cat').map((x) => fila((CATS[x.k] || CATS.otros).c, `c-${x.k}`, (CATS[x.k] || CATS.otros).n, x.total, `${pct(x.total)} · ${veces(x.n)}${x.n > 1 ? ` de ${fmt(x.total / x.n)}` : ''}`, tj ? `data-acc="movsTarjeta" data-tj="${esc(tj)}" data-cat="${esc(x.k)}"` : `data-acc="verCategoria" data-cat="${esc(x.k)}" data-desde="${R.desde}" data-hasta="${R.hasta}"`)).join('');
}
function bloqueDesglose(ms, R, tj) {
  if (!ms.length) return '';
  const op = tj ? [['cat', 'En qué'], ['com', 'Dónde'], ['dias', 'Días'], ['tam', 'Tamaño']] : [['sub', 'Exacto'], ['dias', 'Días'], ['tam', 'Tamaño']], v = op.some(([k]) => k === E.dsg) ? E.dsg : op[0][0];
  return `<div class="seccion"><h2>${tj ? 'En qué la usas' : 'Más a detalle'}</h2></div><div class="seg" style="margin-bottom:10px">${op.map(([k, n]) => `<button class="${k === v ? 'on' : ''}" data-acc="dsgV" data-v="${k}" aria-pressed="${k === v}">${n}</button>`).join('')}</div><div class="tarjeta plana">${filasDesglose(ms, v, R, tj)}</div>`;
}
/* Los cuatro números que dicen cómo la usas. */
function numerosDe(ms, k) {
  if (!ms.length) return '';
  const h = iso(hoy()), n = k === mesDe(h) ? hoy().getDate() : difDias(fecha(k + '-01'), fecha(mesMas(k, 1) + '-01')), dias = new Set(ms.map((m) => m.f)).size, max = ms.reduce((a, m) => (m.m > a.m ? m : a)), mo = (e, v, d, ex = '') => `<${ex ? `button ${ex}` : 'div'} class="mosaico"><div class="et">${e}</div><div class="va num">${v}</div><div class="de">${d}</div></${ex ? 'button' : 'div'}>`;
  return `<div class="mosaicos cuatro">${mo('Al día', fmt(suma(ms) / n), `en ${n} ${n === 1 ? 'día' : 'días'}`)}${mo('Compra típica', fmt(mediana(ms.map((m) => m.m))), 'la de en medio')}${mo('La más grande', fmt(max.m), esc(max.nombre), `data-acc="detalle" data-id="${esc(max.id)}"`)}${mo('Días sin gastar', n - dias, `de ${n}`)}</div>`;
}

/* ── Qué cambió y qué hacer ─────────────────────────────────────────────── */
/* Compara con los tres meses anteriores al mismo día del mes, y dice por qué: fuiste más, salió más caro o fue una compra. */
function loQueCambio(k, tj, M = E.movs, H = iso(hoy())) {
  const enMes = k === mesDe(H), D = enMes ? H.slice(8) : '31', sirve = (m) => esGasto(m) && !m.credito && !m.msi && !m.pt && (!tj || m.tj === tj), de = (x) => M.filter((m) => sirve(m) && mesDe(m.f) === x && m.f.slice(8) <= D);
  const ahora = de(k), B = [1, 2, 3].map((i) => mesMas(k, -i)).filter((x) => M.some((m) => sirve(m) && mesDe(m.f) === x)).map(de), out = [], total = suma(ahora), nB = B.length;
  if (!ahora.length) return out;
  const rango = `data-desde="${k}-01" data-hasta="${mesMas(k, 1)}-01"`, ver = (c) => (tj ? `data-acc="movsTarjeta" data-tj="${esc(tj)}" data-cat="${esc(c)}"` : `data-acc="verCategoria" data-cat="${esc(c)}" ${rango}`);
  if (nB >= 2) {
    const C = new Set([...ahora, ...B.flat()].map((m) => m.cat)), F = [];
    for (const c of C) {
      if (c === 'propias' || c === 'transferencias' || c === 'otros') continue;
      const a = ahora.filter((m) => m.cat === c), b = B.flat().filter((m) => m.cat === c), t = suma(a), p = suma(b) / nB, nP = b.length / nB; F.push({ c, a, t, p, nP, dif: t - p });
    }
    const S = F.filter((x) => x.dif >= Math.max(200, x.p * 0.2)).sort((x, y) => y.dif - x.dif)[0], Bj = F.filter((x) => -x.dif >= Math.max(200, x.p * 0.2)).sort((x, y) => x.dif - y.dif)[0], cu = enMes ? ' a estas fechas' : '';
    if (S) {
      const max = S.a.reduce((x, m) => (m.m > x.m ? m : x)), tk = S.t / S.a.length, tkP = S.nP ? S.p / S.nP : 0, n = CATS[S.c].n;
      const por = max.m >= S.dif * 0.7 && S.a.length > 1 && max.m > tk * 1.8 ? `Casi todo es ${max.nombre}, ${fmt(max.m)}` : S.a.length > S.nP * 1.25 ? `${S.a.length} compras; lo normal son ${Math.max(0, Math.round(S.nP))}` : tkP ? `Cada compra salió en ${fmt(tk)}; antes ${fmt(tkP)}` : 'Antes casi no gastabas en esto';
      out.push({ v: S.dif, i: `c-${S.c}`, c: CATS[S.c].c, t: `${n}: ${fmt(S.dif)} más de lo normal${cu}`, d: por, at: ver(S.c) });
    }
    if (Bj) out.push({ v: -Bj.dif * 0.3, i: 'i-check', c: 'var(--bien)', t: `Vas mejor en ${CATS[Bj.c].n.toLowerCase()}`, d: `${fmt(-Bj.dif)} menos de lo normal${cu}`, at: ver(Bj.c) });
  }
  const gustos = ahora.filter((m) => m.tipo === 'compra' && m.esencial === false), rep = agrupar(gustos, 'g').filter((x) => x.n >= 4).sort((a, b) => b.total - a.total)[0];
  if (rep) { const tk = rep.total / rep.n, q = Math.max(1, Math.round(rep.n / 4)); out.push({ v: tk * q, i: `c-${rep.movs[0].cat}`, c: CATS[rep.movs[0].cat].c, t: `${rep.n} veces en ${rep.movs[0].nombre}`, d: `${fmt(tk)} cada una. ${q === 1 ? 'Una menos' : `${q} menos`} al mes: ${fmt(tk * q)} para ti`, at: `data-acc="fichaComercio" data-g="${esc(rep.k)}"` }); }
  const fin = gustos.filter((m) => [5, 6, 0].includes(fecha(m.f).getDay())), tg = suma(gustos);
  if (gustos.length >= 8 && suma(fin) / tg >= 0.6) out.push({ v: suma(fin) * 0.15, i: 'i-calendario', c: 'var(--dato)', t: `El ${Math.round((100 * suma(fin)) / tg)} % de tus gustos es de viernes a domingo`, d: `Fueron ${fmt(suma(fin))}. Ponte un tope antes de salir`, at: 'data-acc="dsgV" data-v="dias"' });
  const dias = Object.entries(porDiaDe(ahora)).sort((a, b) => b[1] - a[1])[0];
  if (dias && ahora.length >= 6 && dias[1] >= total * 0.25) { const n = ahora.filter((m) => m.f === dias[0]).length; out.push({ v: dias[1] * 0.1, i: 'i-calendario', c: 'var(--dato)', t: `En un solo día se fue el ${Math.round((100 * dias[1]) / total)} %`, d: `${cap(fDia(dias[0]))}: ${fmt(dias[1])} en ${n} ${n === 1 ? 'compra' : 'compras'}`, at: `data-acc="verDia" data-f="${dias[0]}" ${tj ? `data-tj="${esc(tj)}"` : ''}` }); }
  return out.sort((a, b) => b.v - a.v).slice(0, 4);
}
function bloqueCambio(k, tj) {
  const L = loQueCambio(k, tj); if (!L.length) return '';
  return `<div class="seccion"><h2>${k === mesDe(iso(hoy())) ? 'Lo que veo este mes' : 'Lo que vi ese mes'}</h2></div><div class="tarjeta plana completa">${L.map((x) => `<button class="fila larga" ${x.at}><span class="cat-ic" style="--c:${x.c}">${ic(x.i)}</span><span class="cuerpo"><span class="t1">${esc(x.t)}</span><span class="t2">${esc(x.d)}</span></span>${ic('i-der')}</button>`).join('')}</div>`;
}

/* ── ¿Uno o dos cobros? ─────────────────────────────────────────────────── */
/* Mismo lugar, tarjeta y monto a menos de 6 minutos: el banco autorizó dos, pero suele ser la terminal que cobró dos veces. */
function paresCobro(M = E.movs) {
  const G = {}, out = [];
  for (const m of M) if (m.tipo === 'compra' && m.h && m.m >= 50 && m.cat !== 'apuestas' && !m.msi && !m.trozo && !m.dev && !m.manual) (G[`${m.g}|${m.original}|${m.f}|${m.tj}`] = G[`${m.g}|${m.original}|${m.f}|${m.tj}`] || []).push(m);
  for (const L of Object.values(G)) { L.sort((a, b) => a.h.localeCompare(b.h)); for (let i = 1; i < L.length; i++) if (minutosDe(L[i].h) - minutosDe(L[i - 1].h) < 6 && !(E.aj.cambios[L[i].id] || {}).dos) out.push({ m: L[i], otra: L[i - 1] }); }
  return out.sort((a, b) => b.m.f.localeCompare(a.m.f));
}
const dudasNuevas = () => (E.dudosos || []).filter((m) => !E.demo && difDias(fecha(m.f), hoy()) <= 2);
function hojaPares() {
  const D = E.dudosos || [], P = paresCobro(), dos = (id, a, b) => `<div class="dos" style="margin-top:10px"><button class="btn" data-acc="fueUno" data-id="${esc(id)}">${a}</button><button class="btn" data-acc="fueronDos" data-id="${esc(id)}">${b}</button></div>`;
  const caja = (m, l, b) => `<div class="tarjeta lisa par"><div class="par-a"><span><b>${esc(m.nombre)}</b><small>${l}</small></span><b class="num">${fmt2(m.original)}</b></div>${b}</div>`;
  abrirHoja(`${cabHoja('¿Uno o dos cobros?')}
    ${D.length ? `<h4>No los cuento hasta saber</h4>${D.map((m) => caja(m, `${esc(cap(fDia(m.f)))}${m.h ? ` · ${m.h}` : ''} · ya había uno igual`, dos(m.id, 'Es el mismo', 'Fueron dos'))).join('')}` : ''}
    ${P.length ? `<h4>Tu banco cobró dos veces casi al mismo tiempo</h4><p class="texto-2 peq" style="margin:0 2px 10px">Son dos autorizaciones distintas, así que cuento las dos. Si en tu estado de cuenta sólo quedó una, toca «Quedó uno».</p>${P.map(({ m, otra }) => caja(m, `${esc(cap(fDia(m.f)))} ${m.f.slice(0, 4)} · ${otra.h} y ${m.h}`, `${dos(m.id, 'Quedó uno', 'Fueron dos')}${difDias(fecha(m.f), hoy()) <= LEY_DIAS ? `<button class="btn ancho liso" data-acc="reclamar" data-id="${esc(m.id)}" data-t="doble">Reclamar al banco</button>` : ''}`)).join('')}` : ''}
    ${D.length || P.length ? '' : vacio('i-check', 'Todo en orden', 'Ningún cobro se repite')}`);
}
function decidirPar(id, o, txt) {
  const antes = JSON.stringify(E.aj); E.aj.cambios[id] = { ...(E.aj.cambios[id] || {}), ...o }; guardarAjustes(); preparar(); repintar(); hojaPares();
  avisar(txt, () => { E.aj = JSON.parse(antes); guardarAjustes(); preparar(); repintar(); });
}

const ACC_DESG = {
  ordenMov: (d) => { E.f.orden = d.v; E.f.limite = 120; repintar(); }, ordenTj: (d) => { E.tjOrden = d.v; repintar(); },
  dsgV: (d) => { E.dsg = d.v; repintar(); }, tjTodos: () => { E.tjTodos = !E.tjTodos; repintar(); },
  pares: hojaPares, fueUno: (d) => decidirPar(d.id, { oculto: 1 }, 'Cuento uno solo'), fueronDos: (d) => decidirPar(d.id, { ok: 1, dos: 1 }, 'Cuento los dos'),
};
