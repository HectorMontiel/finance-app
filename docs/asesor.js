/* Mis Finanzas — el asesor. Entiende y contesta dentro del teléfono: sin límite, sin internet y sin que tus gastos salgan.
   Sólo lo que no entiende se manda (la pregunta, nada más) a un modelo abierto. Se carga antes que app.js. */
'use strict';

const llanoQ = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9$.,%&' ]/g, ' ').replace(/\s+/g, ' ').trim();
const NUM_Q = { un: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, doce: 12, quince: 15, treinta: 30 };

/* ── De cuándo habla ────────────────────────────────────────────────────── */
function cuandoQ(t) {
  const h = hoy(), H = iso(h), kH = mesDe(H), man = iso(sumaDias(h, 1)), mes = (k) => ({ desde: k + '-01', hasta: mesMas(k, 1) + '-01', n: `en ${fMes(k)}`, k });
  let x;
  if (/\b(antier|anteayer)\b/.test(t)) return { desde: iso(sumaDias(h, -2)), hasta: iso(sumaDias(h, -1)), n: 'antier' };
  if (/\bayer\b/.test(t)) return { desde: iso(sumaDias(h, -1)), hasta: H, n: 'ayer' };
  if ((x = t.match(/ultim[oa]s? (\d+|[a-z]+) (dia|semana|mes|ano)/)) && (+x[1] || NUM_Q[x[1]])) {
    const n = +x[1] || NUM_Q[x[1]], d = x[2] === 'dia' ? iso(sumaDias(h, 1 - n)) : x[2] === 'semana' ? iso(sumaDias(h, 1 - 7 * n)) : `${mesMas(kH, -(x[2] === 'ano' ? 12 * n : n) + 1)}-01`;
    return { desde: d, hasta: man, n: `en ${n === 1 ? 'el último' : `los últimos ${n}`} ${{ dia: 'día', semana: 'semana', mes: 'mes', ano: 'año' }[x[2]]}${n > 1 ? (x[2] === 'mes' ? 'es' : 's') : ''}` };
  }
  const lunes = sumaDias(h, -((h.getDay() + 6) % 7));
  if (/semana (pasada|anterior)|pasada semana/.test(t)) return { desde: iso(sumaDias(lunes, -7)), hasta: iso(lunes), n: 'la semana pasada' };
  if (/\b(esta|la|en la) semana\b/.test(t)) return { desde: iso(lunes), hasta: man, n: 'esta semana' };
  if (/mes (pasado|anterior)/.test(t)) return mes(mesMas(kH, -1));
  if (/(quincena|catorcena|periodo|desde (que|mi)|este pago)/.test(t)) { const p = periodo(); return { desde: p.inicio, hasta: p.fin, n: `en esta ${palabraPago() === 'mes' ? 'mensualidad' : palabraPago()}` }; }
  if ((x = MESES_L.findIndex((m) => new RegExp(`\\b${m}\\b`).test(t))) >= 0) {
    const a = t.match(/\b(20\d\d)\b/), k = `${a ? a[1] : kH.slice(0, 4)}-${pad(x + 1)}`;
    return mes(!a && k > kH ? mesMas(k, -12) : k);
  }
  if (/ano (pasado|anterior)/.test(t)) { const y = +H.slice(0, 4) - 1; return { desde: `${y}-01-01`, hasta: `${y + 1}-01-01`, n: `en ${y}` }; }
  if ((x = t.match(/\b(?:en|de|del|durante) (20\d\d)\b/))) return { desde: `${x[1]}-01-01`, hasta: `${+x[1] + 1}-01-01`, n: `en ${x[1]}` };
  if (/\b(este|en el|del|el) ano\b/.test(t)) return { desde: H.slice(0, 4) + '-01-01', hasta: man, n: `en ${H.slice(0, 4)}` };
  if (/siempre|historic|en total|desde el principio|toda la vida/.test(t)) return { desde: '2000-01-01', hasta: man, n: 'en todo tu historial', todo: 1 };
  if (/\bhoy\b/.test(t)) return { desde: H, hasta: man, n: 'hoy' };
  if (/\b(este|del|el|en el) mes\b/.test(t)) return mes(kH);
  return null;
}

/* ── De qué habla: un lugar tuyo, un tipo, una categoría o una tarjeta ──── */
const SINON = [['sub', 'gasolina', /gasolin|gas(?=olina)|tanque/], ['sub', 'apps de viaje', /\b(taxis?|viajes en app)\b/], ['sub', 'streaming', /streaming/], ['sub', 'café', /\bcafes?\b|cafeteri/], ['sub', 'supermercado', /supermercado/], ['sub', 'conveniencia', /tiendita|conveniencia/],
  ['sub', 'restaurante', /restaurant/], ['sub', 'a domicilio', /domicilio|delivery/], ['sub', 'farmacia', /farmacia|medicin/], ['sub', 'gimnasio', /gimnasio|\bgym\b/], ['sub', 'estacionamiento', /estacionamiento/], ['sub', 'casetas', /caseta|peaje/], ['sub', 'cine', /\bcines?\b/],
  ['cat', 'super', /\bsuper\b|despensa|mandado/], ['cat', 'comida', /comida|comer|comiendo|cenas?\b|restaurantes|antojos/], ['cat', 'transporte', /transporte|\bcoche\b|\bauto\b|carro/], ['cat', 'suscripciones', /suscripci/], ['cat', 'entretenimiento', /diversion|entreten|salidas|fiesta/],
  ['cat', 'apuestas', /apuesta|apostad|apostand|casino/], ['cat', 'salud', /salud|doctor|medico|dentista/], ['cat', 'servicios', /servicios|\bluz\b|\bagua\b|internet|telefono|renta\b/], ['cat', 'compras', /\bcompras\b(?! grandes)|ropa|tienda/], ['cat', 'viajes', /\bviajes?\b|hotel|vuelo/], ['cat', 'transferencias', /transfer/], ['cat', 'efectivo', /efectivo|cajero|retiro/]];
const VACIAS = new Set('cuanto cuanta cuantas cuantos gaste gasto gastos gastado gastar llevo pague pago pagos pagar compra compras compre dinero total este esta mes meses semana pasado pasada ayer desde entre donde como cual cuales tarjeta tarjetas para algo tengo tiene veces ultima ultimo ultimas vez mucho mas menos todo todos cada dias ano anos quincena promedio normal normalmente favor dime quiero saber tanto casa mercado tienda grupo servicio servicios mexico plaza centro super comida'.split(' '));
function sobreQ(t) {
  const T = ` ${t} `;
  let mejor = null;
  const vistos = new Map(); for (const m of E.movs) if (esGasto(m) || m.tipo === 'deposito') { const x = vistos.get(m.g) || { g: m.g, nombre: m.nombre, n: 0 }; x.n++; vistos.set(m.g, x); }
  for (const x of vistos.values()) {
    const g = llanoQ(x.g); if (g.length < 3) continue;
    const pal = g.split(' ').filter((p) => p.length > 3 && !VACIAS.has(p) && !/^\d+$/.test(p));
    const p = T.includes(` ${g} `) ? 100 + g.length : pal.some((q) => T.includes(` ${q} `)) ? 50 : 0;
    if (p && !(p < 100 && VACIAS.has(g)) && (!mejor || p > mejor.p || (p === mejor.p && x.n > mejor.n))) mejor = { p, n: x.n, t: 'g', k: x.g, nombre: x.nombre };
  }
  if (mejor && mejor.p >= 100 && !SINON.some(([, , r]) => r.test(llanoQ(mejor.k)))) return mejor;
  // Los tipos que ya tienes («luz», «cine») ganan a la categoría completa.
  const tipo = [...new Set(E.movs.map((m) => m.sub).filter(Boolean))].find((k) => llanoQ(k).length > 2 && !CATS[k] && T.includes(` ${llanoQ(k)} `));
  if (tipo) return { t: 'sub', k: tipo, nombre: tipo };
  const s = SINON.find(([ti, k, r]) => r.test(t) && (ti === 'cat' || E.movs.some((m) => m.sub === k)));
  if (s) return { t: s[0], k: s[1], nombre: s[0] === 'cat' ? CATS[s[1]].n.toLowerCase() : s[1] };
  if (mejor) return mejor;
  const F = misTarjetas().find((x) => (/^\d+$/.test(x.tj) && new RegExp(`\\b${x.tj}\\b`).test(t)) || T.includes(` ${llanoQ(x.nombre)} `) || T.includes(` ${llanoQ(x.banco)} `));
  return F ? { t: 'tj', k: F.tj, nombre: `tu ${F.nombre}`, F } : null;
}
/* «¿Cuánto gasté en Starbucks?» sin tener Starbucks: hay que decirlo, nunca contestar con el total. */
const COMUNES = new Set('el la los las lo mi mis tu un una uno que cual cuanto cuando donde ir todo todos toda total este esta estos ese mes meses dia dias semana semanas ano anos quincena catorcena periodo hoy ayer antier ultimo ultima ultimos ultimas pasado pasada anterior promedio general gastos gasto compras compra dinero cosas algo tarjeta tarjetas credito debito donde pagar cobrar gastar comprar ahorrar normal menos mas se he me va fue principio historial vida cada enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre ahora siempre realidad promedio grande cara caro favor'.split(' '));
function desconocidoQ(t) {
  for (const x of t.matchAll(/\b(?:en|al?|con|de)\s+(?:(?:el|la|los|las|mi|un|una)\s+)?([a-z][a-z0-9&']{2,}(?:\s+[a-z][a-z0-9&']{3,})?)/g)) {
    const w = x[1].split(' ').filter((y, i, L) => !COMUNES.has(y) && !L.slice(0, i).some((z) => COMUNES.has(z)));
    if (w.length && !COMUNES.has(x[1].split(' ')[0])) return w.join(' ');
  }
  return null;
}
const delTema = (S) => (m) => esGasto(m) && (!S || (S.t === 'cat' ? m.cat === S.k : S.t === 'sub' ? m.sub === S.k : S.t === 'g' ? m.g === S.k : m.tj === S.k));

/* ── Piezas de las respuestas ───────────────────────────────────────────── */
const dichoQ = (html) => `<p class="dicho">${html}</p>`;
const enTemaQ = (S) => (!S ? '' : S.t === 'tj' ? ` con ${esc(S.nombre)}` : ` en ${esc(S.nombre)}`);
const filasQ = (ms) => (ms.length ? `<div class="tarjeta plana lisa">${ms.map(filaMov).join('')}</div>` : '');
const datosQ = (L) => `<div class="datos">${L.filter(Boolean).map(([a, b]) => `<div><span>${esc(a)}</span><b class="num">${esc(b)}</b></div>`).join('')}</div>`;
const barrasQ = (f) => { const M = Array.from({ length: 6 }, (_, i) => mesMas(mesDe(iso(hoy())), i - 5)), v = M.map((k) => suma(E.movs.filter((m) => f(m) && mesDe(m.f) === k))), max = Math.max(1, ...v); return `<div class="seis" role="img" aria-label="Últimos seis meses">${M.map((k, i) => `<span><small class="num">${v[i] ? fmtK(v[i]) : '–'}</small><i class="${i === 5 ? 'on' : ''}" style="height:${Math.max(3, (v[i] / max) * 60).toFixed(0)}px"></i>${MESES[+k.slice(5) - 1]}</span>`).join('')}</div>`; };
const verMasQ = (S, P) => (S && S.t !== 'tj' && !P.todo ? `<button class="btn ancho" data-acc="asVer" data-t="${S.t}" data-k="${esc(S.k)}" data-desde="${P.desde}" data-hasta="${P.hasta}">Ver a fondo${ic('i-der')}</button>` : '');

const R_ASESOR = {
  garantia: () => { const n = garantias().length; return { h: dichoQ(n ? `Tienes <b>${n} ${n === 1 ? 'compra' : 'compras'}</b> con plazo para devolver o hacer válida la garantía.` : 'Lo que compras en línea se puede devolver 5 días hábiles, y la garantía dura al menos 90 días.') + '<button class="btn primario ancho" data-acc="garantias">Ver mis garantías</button>', s: ['Reclamar un cobro'] }; },
  superB: (S, P, t) => { const q = String(t || '').replace(/donde|esta|sale|venden?|compro|comprar|consigo|cual|mas|barat[oa]s?|mejor|buen|precios?|super|lista|cerca|hay|puedo|es|\b(?:de|del|el|la|los|las|un|una|en|mi|que|para|me|a|y)\b/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40); return { h: dichoQ('Comparo el mismo producto en las tiendas cerca de ti.') + `<button class="btn primario ancho" data-acc="superQ" data-q="${esc(q)}">${q ? `Buscar «${esc(q)}»` : 'Armar mi lista'}</button>`, s: ['¿Dónde hay gasolina más barata?'] }; },
  gasBarata: () => ({ h: dichoQ('Comparo las gasolineras cerca de ti y descuento lo que gastas en llegar.') + '<button class="btn primario ancho" data-acc="gasolina">Ver la más barata</button>', s: ['¿Cuánto gasto en gasolina al mes?'] }),
  favor: () => { const X = aFavor(); return { h: dichoQ(X.H.length ? `Hay ${X.H.length === 1 ? 'un cobro' : `${X.H.length} cobros`} que conviene revisar.` : 'No veo cobros dobles ni comisiones recientes. Si no reconoces alguno, ábrelo y toca «Reclamar»: te hago la carta.') + '<button class="btn primario ancho" data-acc="asDinero">Dinero a tu favor</button><button class="btn ancho" data-acc="suscripciones">Mis suscripciones</button>', s: ['¿Dónde puedo ahorrar?'] }; },
  liquidez: () => ({ h: dichoQ('Te digo qué día vas más apretado en el próximo mes y qué lo mejora.') + '<button class="btn primario ancho" data-acc="liquidez">Ver mi liquidez</button>', s: ['¿Cuánto me queda?'] }),
  suma(S, P) {
    const ms = E.movs.filter((m) => delTema(S)(m) && m.f >= P.desde && m.f < P.hasta), v = suma(ms);
    if (!ms.length) return { h: dichoQ(`No tengo gastos${enTemaQ(S)} ${P.n}.`) + (S ? barrasQ(delTema(S)) : ''), s: ['¿En qué se va mi dinero?'] };
    const top = !S && agrupar(ms, 'cat').slice(0, 3).map((x) => `${CATS[x.k].n.toLowerCase()} (${fmt(x.total)})`).join(', ');
    return { h: dichoQ(`Gastaste <b class="num">${fmt(v)}</b>${enTemaQ(S)} ${P.n}, en ${vecesTxt(ms.length)}.${top ? ` Lo más fuerte: ${esc(top)}.` : ''}`) + barrasQ(delTema(S)) + filasQ([...ms].sort((a, b) => b.m - a.m).slice(0, 3)) + verMasQ(S, P),
      s: [`¿Y el mes pasado?`, S ? `¿Cuántas veces${S.t === 'tj' ? ' la usé' : ` fui a ${S.nombre}`}?` : '¿Cuál fue mi compra más cara?', '¿Por qué gasté más este mes?'] };
  },
  veces(S, P) {
    if (!S) return R_ASESOR.suma(S, P);
    const f = delTema(S), ms = E.movs.filter((m) => f(m) && m.f >= P.desde && m.f < P.hasta), d = [...new Set(E.movs.filter(f).map((m) => m.f))].sort(), hue = d.slice(1).map((x, i) => difDias(fecha(d[i]), fecha(x)));
    return { h: dichoQ(`<b>${vecesTxt(ms.length)}</b>${enTemaQ(S)} ${P.n}${ms.length ? `, por <b class="num">${fmt(suma(ms))}</b>` : ''}.${hue.length > 1 ? ` Normalmente es cada ${Math.round(mediana(hue))} días.` : ''}`) + filasQ(ms.slice(0, 4)) + verMasQ(S, P), s: [`¿Cuánto gasté${enTemaQ(S)} este año?`] };
  },
  mayor(S, P) {
    const ms = E.movs.filter((m) => delTema(S)(m) && m.f >= P.desde && m.f < P.hasta).sort((a, b) => b.m - a.m).slice(0, 5);
    return ms.length ? { h: dichoQ(`Tu compra más grande${enTemaQ(S)} ${P.n} fue de <b class="num">${fmt2(ms[0].m)}</b> en ${esc(ms[0].nombre)}, el ${esc(fDia(ms[0].f))}.`) + filasQ(ms), s: ['¿Y en todo el año?', '¿En qué se va mi dinero?'] } : { h: dichoQ(`No hay gastos${enTemaQ(S)} ${P.n}.`) };
  },
  ultima(S) {
    const ms = E.movs.filter(delTema(S)).slice(0, 4); if (!ms.length) return { h: dichoQ('No encontré ninguna.') };
    const n = difDias(fecha(ms[0].f), hoy());
    return { h: dichoQ(`La última${enTemaQ(S)} fue ${n === 0 ? 'hoy' : n === 1 ? 'ayer' : `hace ${n} días`}: <b class="num">${fmt2(ms[0].m)}</b>${S && S.t === 'g' ? '' : ` en ${esc(ms[0].nombre)}`}.`) + filasQ(ms), s: [`¿Cuánto gasté${enTemaQ(S)} este mes?`] };
  },
  promedio(S) {
    const f = delTema(S), k = mesDe(iso(hoy())), v = [1, 2, 3, 4, 5, 6].map((i) => suma(E.movs.filter((m) => f(m) && mesDe(m.f) === mesMas(k, -i)))), p = v.reduce((a, b) => a + b, 0) / 6;
    return { h: dichoQ(`Gastas en promedio <b class="num">${fmt(p)}</b> al mes${enTemaQ(S)}, contando los últimos seis meses completos.`) + barrasQ(f), s: [`¿Cuánto llevo${enTemaQ(S)} este mes?`] };
  },
  ranking(S, P) {
    const ms = E.movs.filter((m) => delTema(S)(m) && m.f >= P.desde && m.f < P.hasta), G = agrupar(ms, S && S.t !== 'tj' ? 'g' : 'cat').slice(0, 6), t = suma(ms); if (!t) return { h: dichoQ(`No hay gastos ${P.n}.`) };
    const nom = (x) => (S && S.t !== 'tj' ? x.movs[0].nombre : CATS[x.k].n), col = (x, i) => (S && S.t !== 'tj' ? `color-mix(in srgb, ${CATS[x.movs[0].cat].c} ${100 - i * 14}%, var(--sup))` : CATS[x.k].c), resto = t - G.reduce((a, x) => a + x.total, 0);
    return { h: dichoQ(`${esc(P.n[0].toUpperCase() + P.n.slice(1))}, lo que más pesa${enTemaQ(S)} es <b>${esc(nom(G[0]).toLowerCase())}</b>: ${Math.round((G[0].total / t) * 100)} % de lo que gastaste.`)
      + dona([...G.map((x, i) => ({ v: x.total, n: nom(x), c: col(x, i) })), ...(resto > 0 ? [{ v: resto, n: 'Lo demás', c: 'var(--sup-3)' }] : [])], { centro: fmt(t), pie: 'en total' })
      + `<div class="datos">${G.map((x, i) => `<div><span><i class="pt" style="background:${col(x, i)}"></i>${esc(nom(x))}</span><b class="num">${fmt(x.total)} · ${Math.round((x.total / t) * 100)} %</b></div>`).join('')}</div>` + `<button class="btn ancho" data-acc="explorar" data-desde="${P.desde}" data-hasta="${P.hasta}">Ver a fondo${ic('i-der')}</button>`, s: ['¿Por qué gasté más este mes?', '¿Dónde puedo ahorrar?'] };
  },
  porque() {
    const h = hoy(), k = mesDe(iso(h)), a = mesMas(k, -1), corte = iso(sumaDias(fecha(a + '-01'), h.getDate())), A = gastos(a + '-01', corte > k + '-01' ? k + '-01' : corte), B = gastos(k + '-01', mesMas(k, 1) + '-01'), d = suma(B) - suma(A), o = {};
    for (const m of B) o[m.g] = (o[m.g] || 0) + m.m; for (const m of A) o[m.g] = (o[m.g] || 0) - m.m;
    const n = (g) => E.movs.find((m) => m.g === g).nombre, L = Object.entries(o).sort((x, y) => (d > 0 ? y[1] - x[1] : x[1] - y[1])).slice(0, 5).filter(([, v]) => (d > 0 ? v > 0 : v < 0));
    return { h: dichoQ(`Llevas <b class="num">${fmt(suma(B))}</b> este mes; al mismo día de ${MESES_L[+a.slice(5) - 1]} llevabas ${fmt(suma(A))}. Son <b class="${d > 0 ? 'sube' : 'baja'} num">${fmt(Math.abs(d))} ${d > 0 ? 'más' : 'menos'}</b>${L.length ? ', sobre todo por esto:' : '.'}`) + datosQ(L.map(([g, v]) => [n(g), `${v > 0 ? '+' : '−'}${fmt(Math.abs(v))}`])), s: ['¿Dónde puedo ahorrar?', '¿Cuánto me queda?'] };
  },
  queda() {
    if (!+E.aj.pago_monto) return { h: dichoQ('Primero dime cuánto te pagan y cada cuándo.') + '<button class="btn primario ancho" data-acc="editarPago">Poner mi pago</button>' };
    const S = periodosDelante(1)[0], p = periodo();
    return { h: dichoQ(S.libre > 0 ? `Te quedan <b class="num">${fmt(S.libre)}</b> hasta el ${esc(fDia(p.fin))}: unos <b class="num">${fmt(S.libre / S.dias)}</b> al día.` : `Te quedan <b class="num">${fmt(loQueQueda(S).n)}</b> hasta el ${esc(fDia(p.fin))}. ${notaQueda(loQueQueda(S))}.`) + datosQ([['Ya gastaste', fmt(S.gastado)], S.porCobrar ? ['Falta que se cobre', fmt(S.porCobrar)] : null, S.apartado ? ['Apartaste', fmt(S.apartado)] : null]), s: ['¿Qué me van a cobrar?', '¿Me alcanza para algo de $1,000?'] };
  },
  viene() {
    const L = cargosPrevistos(iso(hoy()), iso(sumaDias(hoy(), 31)));
    return { h: dichoQ(L.length ? `En los próximos 30 días espero <b>${L.length} ${L.length === 1 ? 'cobro' : 'cobros'}</b> por <b class="num">${fmt(sumaMonto(L))}</b>.` : 'No veo cobros en los próximos 30 días.') + (L.length ? `<div class="tarjeta plana lisa">${L.slice(0, 8).map(filaCargo).join('')}</div>` : ''), s: ['¿Cuánto me queda?', '¿Qué debo a meses?'] };
  },
  meses() {
    const P = planesMsi();
    return { h: dichoQ(P.length ? `Debes <b class="num">${fmt(P.reduce((a, p) => a + p.falta, 0))}</b> en ${P.length} ${P.length === 1 ? 'compra' : 'compras'} a meses. Terminas en ${esc(fMes(mesDe(P[P.length - 1].fin)))}.` : 'No debes nada a meses.') + (P.length ? datosQ(P.map((p) => [`${p.nombre} · van ${p.van} de ${p.n}`, `${fmt(p.cuota)} al mes`])) + '<button class="btn ancho" data-acc="irMeses">Ver mes por mes</button>' : ''), s: ['¿Qué me van a cobrar?'] };
  },
  fijos() {
    const L = recurrentes(); return { h: dichoQ(L.length ? `Tienes <b>${L.length}</b> ${L.length === 1 ? 'pago que se repite' : 'pagos que se repiten'}: <b class="num">${fmt(L.reduce((a, r) => a + r.monto, 0))}</b> al mes, ${fmt(L.reduce((a, r) => a + r.monto, 0) * 12)} al año.` : 'Todavía no veo pagos que se repitan.') + datosQ([...L].sort((a, b) => b.monto - a.monto).map((r) => [r.nombre, fmt2(r.monto)])), s: ['¿Dónde puedo ahorrar?'] };
  },
  ahorrar() {
    const d = iso(sumaDias(hoy(), -90)), G = agrupar(gastos(d).filter((m) => m.esencial === false && !m.msi), 'g').slice(0, 4), v = G.reduce((a, x) => a + x.total, 0) / 3, p = cashbackPerdido(d);
    return { h: dichoQ(G.length ? `Sin tocar lo necesario, estos son tus gustos más grandes. Si bajas una quinta parte, te quedan unos <b class="num">${fmt(v * 0.2)}</b> más al mes.` : 'No veo gustos grandes en los últimos 90 días.') + datosQ(G.map((x) => [`${x.movs[0].nombre} · ${vecesTxt(x.n)} en 90 días`, `${fmt(x.total / 3)} al mes`])) + (p.total >= 5 ? dichoQ(`Además, con otra de tus tarjetas habrías recibido unos <b class="num">${fmt(p.total)}</b> de cashback.`) : ''), s: ['Mis suscripciones', '¿En qué se va mi dinero?'] };
  },
  cashback(S, P) {
    const k = mesDe(iso(hoy())), a = P.k || (P.todo ? '2000-01' : mesDe(P.desde)), b = P.k || k, v = cbEntre(a, b, S && S.t === 'tj' ? S.k : undefined);
    return { h: dichoQ(`Llevas unos <b class="num">${fmt2(v)}</b> de cashback${S && S.t === 'tj' ? enTemaQ(S) : ''} ${P.n}. Es lo que anuncian los avisos del banco.`), s: ['¿Cuánto cashback llevo este año?', '¿Con cuál pago el súper?'] };
  },
  beneficios(S) {
    const F = (S && S.F) || misTarjetas().find((x) => x.ben && x.ben.visto); if (!F) return { h: dichoQ('Aún no tengo beneficios comprobados de tus tarjetas.') };
    return { h: `<div class="previa">${plastico(F, { mini: true })}</div>${bloqueBeneficios(F) || dichoQ(`Todavía no encuentro beneficios publicados de tu ${esc(F.nombre)}.`)}`, s: misTarjetas().filter((x) => x.busca && x.tj !== F.tj).slice(0, 2).map((x) => `Beneficios de ${x.nombre}`) };
  },
  alcanza(S, P, t, monto) {
    if (!+E.aj.pago_monto) return R_ASESOR.queda();
    if (!monto) return { h: dichoQ('¿Cuánto cuesta? Escríbelo así: «¿me alcanza para unos tenis de $1,500?»') };
    const V = evaluarCompra(monto, 1), a = V.ahora;
    return { h: dichoQ(`<b>${{ si: 'Sí te alcanza.', justo: 'Te alcanza, pero justo.', no: 'Por ahora no te alcanza.' }[V.nivel]}</b> ${a.queda >= 0 ? `Te quedarían <b class="num">${fmt(a.queda)}</b> para ${a.dias} ${a.dias === 1 ? 'día' : 'días'}.` : `Te faltarían <b class="num">${fmt(-a.queda)}</b> antes de tu pago.`}`) + `<button class="btn ancho" data-acc="alcanzaCon" data-m="${monto}">Ver opciones a meses${ic('i-der')}</button>`, s: ['¿Cuánto me queda?'] };
  },
};

/* ── Qué pregunta ───────────────────────────────────────────────────────── */
const INTENTOS = [['gasBarata', /gasolin.{0,30}(?:barat|cerca|cargar|conviene)|(?:barat|donde).{0,30}gasolin/], ['garantia', /garantia|devolver (?:un|una|la|el|lo|algo)|arrepent/], ['superB', /(?:donde|cual).{0,40}(?:barat|mejor precio)|mas barat|(?:lista|precio)s? (?:de |del )?super|buen precio/], ['favor', /reclam|no reconozco|cobro doble|dos veces|cancelar|aclaracion|devuelv/], ['liquidez', /liquidez|llego a la quincena|llegar (?:a|al)|quedarme sin|mas dinero/], ['linea', /(?:linea|limite)s? de credito|^(?:linea|limite)s?\b|limite de (?:la|mi)\b|(?:mi|tu|la|que|cual es (?:mi|la)) (?:linea|limite)\b|(?:queda|disponible|debo).{0,25}(?:tarjeta|de credito|\btdc\b)/], ['facturar', /factur|deducib|deducir|regimen|\bsat\b|constancia/], ['alcanza', /alcanza|puedo comprar|me da para|puedo gastarme/], ['queda', /me queda|me sobra|\blibre\b|disponible|puedo gastar/], ['meses', /a meses|\bmsi\b|mensualidad|sin intereses/], ['fijos', /suscripcion|se repite|pagos? fijos?|recurrent/], ['cashback', /cash ?back|me han? devuelto|recompensa/],
  ['beneficios', /beneficio|promocion|\bpromos?\b/], ['viene', /me van a cobrar|(que|cuanto|cuando) (me )?(viene|sigue|falta|toca)|proxim[oa]s?|por (pagar|cobrar)|pendiente/], ['tarjeta', /con (cual|que)\b|que tarjeta|cual tarjeta|conviene pagar|mejor tarjeta/], ['porque', /por ?que|compar|subio|\bvs\b|mas que (el|antes)|gaste mas|gaste menos/],
  ['ahorrar', /ahorr|recort|gastar menos|reducir/], ['veces', /cuantas veces|cada cuanto|que tan seguido|frecuencia/], ['mayor', /mas (car[oa]|grande|alt[oa])|mayor|maxim/], ['ultima', /ultima|ultimo (gasto|pago|compra|cargo)|cuando fue/], ['promedio', /promedio|al mes\b|normalmente|suelo/],
  ['ranking', /en que (se|gast|he)|donde (se|gast)|se va mi|\btop\b|principal|mas gasto|gasto mas|desglos/], ['suma', /cuanto|gast[eo]|gastado|llevo|pague|total/]];
function responderAqui(q) {
  const t = llanoQ(q), monto = montoDeTexto(q), P = cuandoQ(t), S = sobreQ(t), I = INTENTOS.find(([, r]) => r.test(t)), C = E.asCtx || {};
  let i = I && I[0];
  // «Cena de $800»: hay precio y no pregunta por lo gastado → con cuál tarjeta.
  if ((!i || i === 'suma') && monto && !P && !/cuanto|gaste|gastado|llevo|pague/.test(t)) i = 'tarjeta';
  if (i === 'fijos' && /cuanto|gast/.test(t) && S && S.t === 'g') i = 'suma';
  // «¿Y en noviembre?», «¿y en gasolina?»: sigue la plática.
  const sigue = !i && (P || S) && (C.i || /^y\b/.test(t));
  if (sigue) i = C.i || 'suma';
  if (i === 'tarjeta') return { tarjeta: giroDeTexto(q) || 'otros', monto };
  if (i === 'linea') { E.asCtx = null; return responderLinea(S && S.t === 'tj' ? S : null); }
  if (i === 'facturar' && /cuanto (gast|pag|llev)/.test(t)) i = 'suma';
  if (i === 'facturar' || (C.fac && /^y\b/.test(t) && conceptoDeTexto(mayus(q)))) { E.asCtx = { fac: 1 }; return responderFactura(q); }
  if (!i && S) i = 'suma';
  if (!i) return null;
  if (!S && ['suma', 'veces', 'mayor', 'ultima', 'promedio', 'ranking'].includes(i)) {
    const w = desconocidoQ(t);
    if (w) return { h: dichoQ(`No encuentro gastos en «${esc(w)}». Puede venir con otro nombre en el banco.`), s: ['¿En qué se va mi dinero?', '¿Cuánto gasté este mes?'] };
  }
  const mes = mesDe(iso(hoy()));
  const tema = S || (sigue || /^y\b/.test(t) ? C.S : null), cuando = P || (sigue ? C.P : null) || cuandoQ(i === 'veces' || i === 'mayor' ? 'este ano' : 'este mes') || { desde: mes + '-01' };
  E.asCtx = { i, S: tema, P: cuando };
  return R_ASESOR[i](tema, cuando, t, monto);
}

/* ── Pantalla ───────────────────────────────────────────────────────────── */
const IDEAS = ['¿En qué se va mi dinero?', '¿Cuánto me queda?', '¿Qué me conviene facturar?', '¿Por qué gasté más este mes?', '¿Qué me van a cobrar?', '¿Dónde puedo ahorrar?', '¿Dónde hay gasolina más barata?', '¿Cómo tengo más liquidez?', 'Mis suscripciones'];
const chipsQ = (L) => (L && L.length ? `<div class="chips ideas">${[...new Set(L)].map((x) => `<button class="chip" data-acc="asIdea" data-q="${esc(x)}">${esc(x)}</button>`).join('')}</div>` : '');
function hojaAsesor() {
  E.asCtx = null;
  abrirHoja(`${cabHoja('Pregúntame')}
    <div class="pregunta"><input id="asQ" placeholder="¿Cuánto gasté en gasolina?" maxlength="200" enterkeyhint="send" autocomplete="off" aria-label="Tu pregunta"><button data-acc="asPreguntar" aria-label="Preguntar">${ic('i-der')}</button></div>
    ${chipsQ(IDEAS)}
    <div id="asR" aria-live="polite"><h4>¿Con cuál tarjeta pago?</h4><div class="giros">${GIROS_RAPIDOS.map((g) => `<button data-acc="asGiro" data-g="${g}">${ic(GIROS[g].ic)}<span>${esc(GIROS[g].n)}</span></button>`).join('')}</div></div>
    <p class="texto-3 peq centro" style="margin:16px 8px 0">Contesto aquí mismo, sin límite de preguntas. Tus gastos no salen de tu teléfono.</p>`);
}
function ponerRespuesta(q, h, ideas) {
  const c = $('#asR'); if (!c) return;
  c.innerHTML = `<div class="turno"><div class="mia">${esc(q)}</div><div class="suya">${h}</div>${chipsQ(ideas)}</div>`;
  contarCifras(c); $('#hoja').scrollTo({ top: 0, behavior: quieto() ? 'auto' : 'smooth' });
}
/* «Gasté 120 en tacos», «pagué $350 de gasolina con mi LikeU»: abre el gasto ya lleno, sólo falta guardar. */
function anotarDeTexto(q) {
  if (/[?¿]|cu[aá]nto|cu[aá]l/i.test(q)) return null;
  const m = q.trim().match(/^(?:anota|agrega|apunta|registra|gast[eé]|pagu[eé]|compr[eé]|me gast[eé])\s+(?:un gasto de\s+)?(?:([^\d$].{1,39}?)\s+(?:(?:por|de|en)\s+)?)?\$?\s*(\d[\d,]*(?:\.\d{1,2})?)\s*(?:pesos|varos|mxn)?\s*(?:(?:en|de|por|para)\s+)?(.*)$/i);
  if (!m) return null;
  let desc = (m[3] || m[1] || '').trim().replace(/[.!]+$/, ''), tj = '';
  const con = desc.match(/^(.*?)\s*\bcon\s+(?:mi\s+|la\s+|el\s+)?(.+)$/i);
  if (con) { desc = con[1].trim(); const w = sinAc(con[2]), F = misTarjetas().find((x) => [x.nombre, x.banco, x.tj].some((y) => { const z = sinAc(y); return z.length > 1 && (w.includes(z) || z.includes(w)); })); tj = F ? F.tj : ''; }
  const monto = parseFloat(m[2].replace(/,/g, ''));
  if (!desc || !(monto > 0)) return null;
  const antes = E.movs.find((x) => esGasto(x) && x.cat !== 'otros' && x.g.includes(sinAc(desc)) && sinAc(desc).length > 3), g = giroDeTexto(desc), c = g && GIROS[g].ic.slice(2);
  return { desc: cap(desc), monto, tj, cat: antes ? antes.cat : c && CATS_GASTO.includes(c) && c !== 'otros' ? c : 'compras' };
}
async function preguntarAsesor(txt) {
  const q = (typeof txt === 'string' ? txt : $('#asQ').value).trim();
  if (!q) { $('#asQ').focus(); return; }
  $('#asQ').blur(); $('#asQ').value = '';
  const turno = (E.asTurno = (E.asTurno || 0) + 1);
  const pinta = (r) => { if (r.tarjeta) { ponerRespuesta(q, '<div id="asTj"></div>', ['¿Me alcanza para algo de $1,000?', '¿Cuánto cashback llevo?']); pintarRespuesta(r.tarjeta, r.monto); } else ponerRespuesta(q, r.h, r.s); };
  const nuevo = anotarDeTexto(q);
  if (nuevo) { hojaManual(nuevo); return; }
  const r = responderAqui(q);
  if (r) { pinta(r); return; }
  ponerRespuesta(q, '<div class="burbuja pensando"><i></i><i></i><i></i></div>');
  let x = { ia: false };
  if (!E.demo) try {
    const T = misTarjetas().filter((F) => F.prod !== 'cuenta'), nombre = (F) => `${F.p.banco} ${F.p.n}`;
    x = await llamar('asesor', { pregunta: q, tarjetas: T.map((F) => `${nombre(F)}: ${Object.keys(GIROS).map((g) => [g, tasaReal(F, g).tasa]).filter(([, v]) => v).map(([g, v]) => `${g} ${v}%`).join(', ') || 'sin cashback conocido'}`),
      mejor: Object.fromEntries(Object.keys(GIROS).map((g) => { const a = recomendar(g, 0)[0]; return [g, a && a.tasa > 0 ? `${nombre(a.F)}, ${a.tasa}%` : 'ninguna']; })) });
  } catch { /* sin red: basta con lo de la app */ }
  if (turno !== E.asTurno || !$('#asR')) return;
  const otra = x.consulta && responderAqui(x.consulta);
  if (otra) pinta(otra);
  else if (x.ia && x.consejo) ponerRespuesta(q, dichoQ(esc(x.consejo)), IDEAS.slice(0, 3));
  else ponerRespuesta(q, dichoQ('Esa no la entendí. Prueba con un lugar, una categoría o un mes: «¿cuánto gasté en Oxxo en noviembre?»'), IDEAS);
}
const ACC_ASESOR = {
  asesor: hojaAsesor,
  asPreguntar: () => preguntarAsesor(),
  asIdea: (d) => preguntarAsesor(d.q),
  asGiro: (d) => { const n = GIROS[d.g].n; E.asTurno = (E.asTurno || 0) + 1; ponerRespuesta(`¿Con cuál pago en ${n.toLowerCase()}?`, '<div id="asTj"></div>', ['Beneficios de mis tarjetas']); pintarRespuesta(d.g, 0); },
  asVer: (d) => { const cat = d.t === 'sub' ? (E.movs.find((m) => m.sub === d.k) || {}).cat : null; abrirExplorar(cat ? [{ t: 'cat', k: cat }, { t: 'sub', k: d.k }] : [{ t: d.t, k: d.k }], d.desde, d.hasta); },
  irMeses: () => { E.planV = 'meses'; cerrarHojaSinGuardar(); ir('plan'); },
  alcanzaCon: (d) => { hojaAlcanza(); const i = $('#alM'); if (i) { i.value = d.m; acomodarPrecio(i); pintarAlcanza(); } },
};
