/* Mis Finanzas — dinero a tu favor: cobros que puedes reclamar (con su carta y su plazo), suscripciones que vigila después de
   cancelarlas, y cómo llegar con más dinero a tu próximo pago. Todo se calcula en el teléfono. Se carga antes que app.js. */
'use strict';

/* ── Cobros que conviene reclamar ───────────────────────────────────────── */
const MOTIVOS = {
  doble: ['Me lo cobraron dos veces', 'El comercio realizó el mismo cargo más de una vez por una sola compra.'],
  noes: ['No lo reconozco', 'No reconozco este cargo: no lo realicé ni lo autoricé.'],
  baja: ['Ya la había cancelado', 'El cargo corresponde a una suscripción que cancelé antes de la fecha del cobro.'],
  monto: ['El monto está mal', 'El monto cobrado no corresponde a la operación que autoricé.'],
  nollego: ['No me devolvieron o no llegó', 'El producto o servicio no se entregó, o la devolución acordada no se ha abonado.'],
  comision: ['Es una comisión', 'Solicito la aclaración y, en su caso, la bonificación de esta comisión.'],
};
const LEY_DIAS = 90, RESP_DIAS = 45; // art. 23 de la Ley para la Transparencia y Ordenamiento de los Servicios Financieros
const reclamos = () => E.aj.reclamos || {};
const masDias = (f, n) => iso(sumaDias(fecha(f), n));
const ES_COMISION = /\bcomisi[oó]n|\binter[eé]s(es)?\b|\banualidad\b|gastos? de cobranza|penalizaci[oó]n/i;

/* Mismo lugar, mismo monto y menos de 30 minutos. Las apuestas se repiten a propósito. */
function dobles(movs, desde) {
  const G = {}, out = [];
  for (const m of movs) if (m.f >= desde && m.tipo === 'compra' && m.h && m.m >= 50 && m.cat !== 'apuestas' && !m.msi && !m.trozo && !m.dev && !m.manual) (G[`${m.g}|${m.m}|${m.f}|${m.tj}`] = G[`${m.g}|${m.m}|${m.f}|${m.tj}`] || []).push(m);
  for (const L of Object.values(G)) { L.sort((a, b) => a.h.localeCompare(b.h)); for (let i = 1; i < L.length; i++) if (minutosDe(L[i].h) - minutosDe(L[i - 1].h) <= 30) out.push({ m: L[i], otra: L[i - 1] }); }
  return out;
}
function hallazgos() {
  const d = masDias(iso(hoy()), -LEY_DIAS), R = reclamos(), out = [], pon = (t, m, s) => { if (!R[m.id] && !out.some((x) => x.m.id === m.id)) out.push({ t, m, s }); };
  for (const { m, otra } of dobles(E.movs, d)) if (!(E.aj.cambios[m.id] || {}).dos) pon('doble', m, `Dos veces el ${fDia(m.f)}: ${otra.h} y ${m.h}`);
  for (const x of suscripciones()) if (x.baja) for (const m of x.movs) if (m.f > x.baja && m.f >= d) pon('baja', m, `La cancelaste el ${fDia(x.baja)} y te volvió a cobrar`);
  for (const m of E.movs) if (m.f >= d && esGasto(m) && m.m >= 20 && !m.credito && ES_COMISION.test(m.c)) pon('comision', m, `Tu banco te la cobró el ${fDia(m.f)}`);
  return out;
}
/* En qué va: «gane» sale solo cuando llega la devolución. */
function estadoReclamo(id, r, h = iso(hoy())) {
  const m = E.movs.find((x) => x.id === id);
  if (r.e === 'gane' || r.e === 'perdi') return { e: r.e };
  if (m && m.dev > 0) return { e: 'gane', solo: true };
  const vence = masDias(r.f, LEY_DIAS), resp = r.env ? masDias(r.env, RESP_DIAS) : '';
  if (!r.env) return { e: vence < h ? 'tarde' : 'por', vence, faltan: difDias(fecha(h), fecha(vence)) };
  return { e: resp < h ? 'sinresp' : 'enviado', resp, faltan: difDias(fecha(h), fecha(resp)) };
}
const activosR = () => Object.entries(reclamos()).filter(([, r]) => r.e !== 'no').map(([id, r]) => ({ id, r, s: estadoReclamo(id, r) })).sort((a, b) => b.r.f.localeCompare(a.r.f));
const recuperado = () => activosR().filter((x) => x.s.e === 'gane').reduce((a, x) => a + x.r.m, 0);
const bancoDeTj = (tj) => BANCOS_N[fichaBanco(tj).banco] || (fichaTarjeta(tj).p && fichaTarjeta(tj).p.banco) || 'mi banco';
function cambiaReclamo(id, o) { E.aj.reclamos = { ...reclamos(), [id]: { ...(reclamos()[id] || {}), ...o } }; guardarAjustes(); }

function hojaReclamo(id, t) {
  const m = E.movs.find((x) => x.id === id); let r = reclamos()[id];
  if (!r || r.e === 'no') { if (!m) return; r = { t: t || 'noes', f: m.f, m: totalMov(m), n: m.nombre, tj: m.tj || '' }; E.reTmp = { id, r }; } else E.reTmp = { id, r: { ...r } };
  pintarReclamo();
}
function pintarReclamo() {
  const { id, r } = E.reTmp, guardado = !!reclamos()[id] && reclamos()[id].e !== 'no', s = estadoReclamo(id, r), h = iso(hoy()), fresco = difDias(fecha(r.f), hoy()) <= 2;
  const cab = `<div class="grande" style="padding-bottom:6px"><div class="m num">${fmt2(r.m)}</div><div class="n">${esc(r.n)}</div><div class="d">${esc(fDiaLargo(r.f))}${r.tj ? ` · ${esc(nombreTarjeta(r.tj))}` : ''}</div></div>`;
  let c;
  if (s.e === 'gane') c = `<div class="dictamen si"><b>Dinero recuperado</b><p>${s.solo ? 'Vi la devolución en tus movimientos.' : 'Bien hecho.'}</p></div>`;
  else if (s.e === 'perdi') c = `<div class="dictamen"><b>Dijeron que no</b><p>Si no estás de acuerdo, puedes poner una queja gratis en la CONDUSEF.</p></div><a class="btn primario ancho" target="_blank" rel="noopener" href="https://tramites.condusef.gob.mx/QuejaElectronica/">Ir a la CONDUSEF</a>`;
  else if (r.env) c = `<div class="dictamen ${s.e === 'sinresp' ? 'no' : 'justo'}"><b>${s.e === 'sinresp' ? 'Ya se pasó el plazo' : `Tu banco tiene ${s.faltan === 0 ? 'hasta hoy' : `${s.faltan} ${s.faltan === 1 ? 'día' : 'días'} más`}`}</b>
      <p>${s.e === 'sinresp' ? `Debía contestarte antes del ${esc(fDia(s.resp))}. Si la compra fue en otro país tiene 180 días; si no, el siguiente paso es una queja gratis en la CONDUSEF.` : `Debe contestarte por escrito a más tardar el ${esc(fDia(s.resp))} (180 días si la compra fue en otro país).`}</p>${r.folio ? `<p class="peq">Folio ${esc(r.folio)}</p>` : ''}</div>
      ${s.e === 'sinresp' ? '<a class="btn primario ancho" target="_blank" rel="noopener" href="https://tramites.condusef.gob.mx/QuejaElectronica/">Poner la queja</a>' : ''}
      <h4>¿Ya te contestaron?</h4><div class="dos"><button class="btn" data-acc="reFin" data-v="gane">Me lo devolvieron</button><button class="btn" data-acc="reFin" data-v="perdi">Dijeron que no</button></div>
      <button class="btn ancho liso" data-acc="reCarta">Ver la carta otra vez</button>`;
  else c = `${s.e === 'tarde' ? `<div class="dictamen no"><b>El plazo de ${LEY_DIAS} días ya pasó</b><p>Puedes intentarlo, pero el banco ya no está obligado a aceptarlo.</p></div>` : `<p class="centro"><span class="pildora ${s.faltan <= 15 ? 'mal' : 'aviso'}">${ic('i-calendario')}Reclámalo antes del ${esc(fDia(s.vence))}</span></p>`}
      <h4>¿Qué pasó?</h4><div class="chips" style="flex-wrap:wrap;margin:0;padding:0">${Object.entries(MOTIVOS).map(([k, x]) => `<button class="chip ${r.t === k ? 'on' : ''}" data-acc="reMotivo" data-v="${k}">${x[0]}</button>`).join('')}</div>
      ${r.t === 'noes' ? `<p class="texto-2 peq">Primero bloquea la tarjeta en la app de tu banco.${fresco ? ' Avísale hoy: si reportas en las primeras 48 horas, suele abonarte mientras investiga.' : ''}</p>` : r.t === 'baja' || r.t === 'doble' || r.t === 'nollego' ? '<p class="texto-2 peq">Pídeselo también al comercio: a veces lo regresa más rápido que el banco.</p>' : ''}
      <button class="btn primario ancho" data-acc="reCarta" style="margin-top:14px">${ic('i-descargar')}Hacer la carta para el banco</button>
      <p class="texto-3 peq">Fírmala y mándala por el chat de aclaraciones de tu banco, o entrégala en una sucursal. Pide tu número de folio.</p>
      <label class="campo"><span>Folio (si te lo dieron)</span><input id="reFolio" maxlength="40" autocomplete="off" value="${esc(r.folio || '')}"></label>
      <button class="btn ancho" data-acc="reEnviada">${ic('i-check')}Ya la mandé: vigila la respuesta</button>`;
  abrirHoja(`${cabHoja('Reclamar un cobro')}${cab}${c}${guardado ? '<button class="btn ancho liso" data-acc="reQuitar">Quitar este reclamo</button>' : `<button class="btn ancho liso" data-acc="reNo">El cobro está bien</button>`}`);
}
/* La carta: con lo que pide la ley y nada más. El número completo de tarjeta nunca va. */
const fCarta = (f) => { const d = fecha(f); return `${d.getDate()} de ${MESES_L[d.getMonth()]} de ${d.getFullYear()}`; };
function cartaReclamo(r, nombre, hoyS) {
  const p = crearPDF(), dinero = (v) => fmtMX2.format(v).replace('MX$', '$'); let y = 62;
  const par = (t, tam = 11, o = {}) => { let l = ''; for (const w of t.split(' ')) { if (anchoTxt(`${l} ${w}`, tam) > 500) { p.txt(l, 56, y, tam, o); y += tam * 1.45; l = w; } else l = l ? `${l} ${w}` : w; } if (l) { p.txt(l, 56, y, tam, o); y += tam * 1.45; } y += 9; };
  p.hoja(); p.txt(fCarta(hoyS), 556, y, 10.5, { der: true }); y += 34;
  par('Solicitud de aclaración', 18, { neg: true }); par(`${bancoDeTj(r.tj) === 'mi banco' ? 'Banco emisor de la tarjeta' : bancoDeTj(r.tj)} · Unidad Especializada de Atención a Usuarios`, 11, { neg: true }); y += 6;
  par(`Con fundamento en el artículo 23 de la Ley para la Transparencia y Ordenamiento de los Servicios Financieros, solicito la aclaración del siguiente cargo:`);
  for (const [a, b] of [['Comercio', r.n], ['Monto', dinero(r.m)], ['Fecha del cargo', fCarta(r.f)], ['Tarjeta o cuenta', /^\d{3,}$/.test(r.tj) ? `terminación ${String(r.tj).slice(-4)}` : '________________'], ['Motivo', MOTIVOS[r.t][0]]]) { p.txt(a, 56, y, 10.5, { c: '#5f6478' }); p.txt(recorta(b, 11, 350), 190, y, 11, { neg: true }); y += 19; }
  y += 10; par(MOTIVOS[r.t][1]);
  par('Pido que se me entregue acuse de recibo con número de folio, que se investigue el cargo y que se me informe el dictamen por escrito dentro del plazo de cuarenta y cinco días que marca la ley (ciento ochenta si la operación fue en el extranjero).');
  par('Si se trata de una tarjeta de crédito, ejerzo mi derecho a no pagar la cantidad en aclaración mientras se resuelve, y pido que no se reporte como vencida a las sociedades de información crediticia.');
  y += 44; p.caja(56, y, 230, 0.8, '#15172b'); y += 16; p.txt(nombre || 'Nombre y firma', 56, y, 11, { neg: true }); y += 16; p.txt('Firma del titular', 56, y, 9.5, { c: '#5f6478' }); y += 26;
  p.txt('Anexos sugeridos: copia de identificación, estado de cuenta y comprobantes.', 56, y, 9.5, { c: '#5f6478' });
  return p.fin();
}

/* ── Suscripciones: cuánto cuestan, cómo se cancelan y si vuelven a cobrar ─ */
const CANCELA = [[/netflix/i, 'https://www.netflix.com/cancelplan'], [/spotify/i, 'https://www.spotify.com/mx/account/subscription/'], [/disney/i, 'https://www.disneyplus.com/account'], [/amazon|prime ?video/i, 'https://www.amazon.com.mx/gp/primecentral'], [/youtube/i, 'https://www.youtube.com/paid_memberships'], [/google/i, 'https://play.google.com/store/account/subscriptions'], [/apple|itunes/i, 'https://apps.apple.com/account/subscriptions'],
  [/claude|anthropic/i, 'https://claude.ai/settings/billing'], [/adobe/i, 'https://account.adobe.com/plans'], [/play ?station/i, 'https://www.playstation.com/es-mx/support/store/cancel-ps-store-subscription/'], [/dropbox/i, 'https://www.dropbox.com/account/plan'], [/linkedin/i, 'https://www.linkedin.com/mypreferences/d/premium-subscription'], [/canva/i, 'https://www.canva.com/settings/billing'], [/crunchyroll/i, 'https://www.crunchyroll.com/account/membership']];
function suscripciones() {
  const d = masDias(iso(hoy()), -190), B = E.aj.bajas || {}, G = {};
  for (const m of E.movs) if (m.f >= d && m.cat === 'suscripciones' && m.tipo === 'compra' && esGasto(m) && !m.msi) (G[m.g] = G[m.g] || []).push(m);
  return Object.entries(G).map(([g, movs]) => {
    const M = {}; for (const m of movs) M[mesDe(m.f)] = (M[mesDe(m.f)] || 0) + m.m;
    const v = Object.values(M), fija = v.length >= 2, ult = movs[0], ant = movs.find((m) => mesDe(m.f) < mesDe(ult.f)), unico = movs.length === v.length;
    return { g, movs, n: ult.nombre, ult: ult.f, fija, baja: B[g] || '', viva: difDias(fecha(ult.f), hoy()) <= 40, mes: redondo(unico ? ult.m : mediana(v)), subio: unico && ant && ult.m > ant.m * 1.03 ? redondo(ult.m - ant.m) : 0 };
  }).sort((a, b) => b.mes - a.mes);
}
const vivasS = () => suscripciones().filter((x) => x.viva && !x.baja);
function hojaSuscripciones() {
  const L = suscripciones(), V = L.filter((x) => x.viva && !x.baja), F = V.filter((x) => x.fija), otras = V.filter((x) => !x.fija), B = L.filter((x) => x.baja), t = F.reduce((a, x) => a + x.mes, 0);
  const fila = (x, s) => `<button class="fila" data-acc="suBaja" data-g="${esc(x.g)}"><span class="cat-ic" style="--c:${CATS.suscripciones.c}">${ic('c-suscripciones')}</span><span class="cuerpo"><span class="t1">${esc(x.n)}</span><span class="t2">${s}</span></span><span class="monto num">${fmt(x.mes)}</span></button>`;
  abrirHoja(`${cabHoja('Tus suscripciones')}
    ${F.length ? `<div class="grande"><div class="m num">${fmt(t * 12)}</div><div class="d">al año · ${fmt(t)} al mes</div></div>` : ''}
    ${F.length ? `<div class="tarjeta plana lisa">${F.map((x) => fila(x, x.subio ? `<b class="sube">Subió ${fmt(x.subio)}</b>` : `${fmt(x.mes * 12)} al año`)).join('')}</div>` : ''}
    ${otras.length ? `<h4>Vistas una sola vez</h4><div class="tarjeta plana lisa">${otras.map((x) => fila(x, `Cobro del ${esc(fDia(x.ult))}`)).join('')}</div>` : ''}
    ${B.length ? `<h4>Canceladas, las sigo vigilando</h4><div class="tarjeta plana lisa">${B.map((x) => { const mal = x.movs.some((m) => m.f > x.baja); return fila(x, mal ? '<b class="sube">Te volvió a cobrar</b>' : `Sin cobros desde el ${esc(fDia(x.baja))}`); }).join('')}</div>` : ''}
    ${L.length ? '' : vacio('c-suscripciones', 'No veo suscripciones', 'Aparecen aquí con su primer cobro')}`);
}
function hojaBaja(g) {
  const x = suscripciones().find((s) => s.g === g); if (!x) return;
  const e = CANCELA.find(([r]) => r.test(x.n) || r.test(x.movs[0].c)), mal = x.baja && x.movs.find((m) => m.f > x.baja), horas = x.mes * 12 * horaPorPeso();
  abrirHoja(`${cabHoja(x.n)}<div class="grande"><div class="m num">${fmt(x.mes * 12)}</div><div class="d">al año${horas >= 8 ? ` · ${horasTxt(horas)}` : ''}</div></div>
    ${mal ? `<div class="dictamen no"><b>Te volvió a cobrar</b><p>${fmt2(mal.m)} el ${esc(fDia(mal.f))}, después de cancelarla.</p></div><button class="btn primario ancho" data-acc="reclamar" data-id="${esc(mal.id)}" data-t="baja">Reclamar ese cobro</button>`
    : x.baja ? `<div class="dictamen si"><b>Cancelada</b><p>Si vuelve a cobrarte, aparece en «Dinero a tu favor» con su reclamo listo.</p></div>`
    : `${e ? `<a class="btn primario ancho" target="_blank" rel="noopener" href="${e[1]}">${ic('i-enviar')}Ir a cancelarla</a>` : `<p class="texto-2">Entra a tu cuenta con ellos y busca «Plan» o «Facturación». Si no encuentras cómo, mándales este mensaje.</p>`}
      <button class="btn ancho" data-acc="suMensaje" data-g="${esc(g)}">Copiar mensaje para cancelar</button>
      <p class="texto-3 peq">Si la contrataste desde tu iPhone o tu Android, se cancela en las suscripciones de tu Apple ID o de Google Play. Desde diciembre de 2025 la ley pide que cancelar un servicio digital sea inmediato y sin penalización.</p>
      <button class="btn ancho" data-acc="suYa" data-g="${esc(g)}">${ic('i-check')}Ya la cancelé: vigílala</button>`}
    ${x.baja ? `<button class="btn ancho liso" data-acc="suSigue" data-g="${esc(g)}">La sigo usando</button>` : ''}
    <button class="btn ancho liso" data-acc="fichaComercio" data-g="${esc(g)}">Ver sus cobros</button>`);
}

/* ── Más liquidez: tu dinero día por día y qué lo mejora ────────────────── */
/* saldo de hoy + lo que entra − lo que sale − el gasto de cada día. Devuelve el día más apretado antes de recuperarte. */
function proyectar({ saldo, dias, entra, sale, diario }) {
  const D = []; let v = saldo;
  for (const f of dias) { v += entra.filter((x) => x.f === f).reduce((a, x) => a + x.monto, 0) - sale.filter((x) => x.f === f).reduce((a, x) => a + x.monto, 0) - (typeof diario === 'function' ? diario(f) : diario); D.push({ f, v: redondo(v) }); }
  // Se mira hasta antes del último cobro que cae en la cuenta: más allá, el gasto diario se acumula y ya no dice nada.
  const tope = entra.length ? entra[entra.length - 1].f : '', V = D.filter((x) => !tope || x.f < tope);
  const min = (V.length ? V : D).reduce((a, x) => (x.v < a.v ? x : a));
  return { D, min, falta: D.find((x) => x.v < 0) };
}
/* Si hoy compras con esta tarjeta, ¿cuándo lo pagas? */
function plazoTj(corte, pago, h) {
  const d = fecha(h), dia = Math.min(28, +corte); let c = new Date(d.getFullYear(), d.getMonth(), dia); if (c < d) c = new Date(d.getFullYear(), d.getMonth() + 1, dia);
  return iso(sumaDias(c, +pago || 20));
}
const plazosHoy = () => misTarjetas().filter((F) => esCreditoTj(F) && !F.externa).map((F) => { const c = corteDe(F.tj); return c && +c.corte ? { F, f: plazoTj(c.corte, c.pago, iso(hoy())) } : null; }).filter(Boolean).map((x) => ({ ...x, n: difDias(hoy(), fecha(x.f)) })).sort((a, b) => b.n - a.n);
function datosLiquidez() {
  const h = iso(hoy()), fin = masDias(h, 31), man = masDias(h, 1), dias = Array.from({ length: 31 }, (_, i) => masDias(h, i)), ya = E.aj.liqYa || {};
  const entra = pagosEntre(man, fin).map((f) => ({ f, monto: +E.aj.pago_monto || 0 }));
  const cargos = cargosPrevistos(h, fin).map((c) => ({ f: c.f, monto: c.monto, n: c.nombre, k: `c|${c.nombre}|${c.f}`, mover: !c.credito && !c.msi }));
  const T = pagosDeTarjeta(fin).map((x) => ({ f: x.f, monto: x.monto, n: `Tarjeta ${fichaTarjeta(x.tj).nombre}`, k: `t|${x.tj}|${x.f}` }));
  for (const F of misTarjetas()) { const c = esCreditoTj(F) && cicloTarjeta(F.tj); if (c && c.enCurso > 0) { const f = plazoTj(corteDe(F.tj).corte, corteDe(F.tj).pago, h); if (f < fin) T.push({ f, monto: redondo(c.enCurso), n: `Tarjeta ${F.nombre}`, k: `t|${F.tj}|${f}` }); } }
  const todo = [...cargos, ...T].sort((a, b) => a.f.localeCompare(b.f));
  return { h, dias, entra, todo, sale: todo.filter((x) => !ya[x.k]), diario: gastoDiarioNormal(), saldo: (E.aj.saldo || {}).m || 0 };
}
/* Cada idea se prueba en la misma cuenta: sólo se enseña lo que de verdad sube el día más apretado. */
function palancas(L) {
  const base = proyectar(L), out = [], prueba = (o, x) => { const g = proyectar({ ...L, ...x }).min.v - base.min.v; if (g >= 50) out.push({ ...o, g }); };
  const P = plazosHoy()[0], cobro = L.entra.map((x) => x.f).find((f) => f > base.min.f) || '';
  if (P && P.f > base.min.f) { const hasta = L.entra[0] ? L.entra[0].f : L.dias[14], n = L.dias.filter((f) => f < hasta).length; prueba({ t: `Paga lo de diario con tu ${P.F.nombre}`, s: `Lo de hoy lo pagas hasta el ${fDia(P.f)}. Sirve si la pagas completa ese día.`, acc: 'abrirTarjeta', d: `data-tj="${esc(P.F.tj)}"` }, { diario: (f) => (f < hasta ? 0 : L.diario), sale: [...L.sale, { f: P.f, monto: L.diario * n }] }); }
  const mover = cobro && L.sale.filter((x) => x.mover && x.f <= base.min.f).sort((a, b) => b.monto - a.monto)[0];
  if (mover) prueba({ t: `Pide mover el cobro de ${mover.n}`, s: `Del ${fDia(mover.f)} al ${fDia(masDias(cobro, 1))}, ya con tu pago adentro.` }, { sale: L.sale.map((x) => (x === mover ? { ...x, f: masDias(cobro, 1) } : x)) });
  prueba({ t: 'Gasta 15 % menos cada día', s: `De ${fmt(L.diario)} a ${fmt(L.diario * 0.85)} al día.` }, { diario: L.diario * 0.85 });
  const S = vivasS().filter((x) => x.fija && L.sale.some((c) => c.n === x.n && c.f <= base.min.f))[0];
  if (S) prueba({ t: `Cancela ${S.n}`, s: 'Se cobra antes de tu día más apretado.', acc: 'suBaja', d: `data-g="${esc(S.g)}"` }, { sale: L.sale.filter((c) => !(c.n === S.n)) });
  return { base, L: out.sort((a, b) => b.g - a.g) };
}
function hojaLiquidez() {
  if (!+E.aj.pago_monto) { hojaPago(); avisar('Primero dime cuánto te pagan'); return; }
  const s = E.aj.saldo, viejo = s ? difDias(fecha(s.f), hoy()) : 99;
  const pon = `<label class="campo"><span>¿Cuánto tienes hoy entre tus cuentas y efectivo?</span><input id="liqS" inputmode="decimal" autocomplete="off" placeholder="0" value="${s && viejo <= 3 ? s.m : ''}"></label><button class="btn primario ancho" data-acc="liqPon">Ver mi próximo mes</button>`;
  if (!s || viejo > 3 || E.liqEd) { E.liqEd = 0; abrirHoja(`${cabHoja('Más liquidez')}<p class="texto-2">Con eso te digo qué día vas más apretado y qué hacer para llegar mejor. No me conecto a tu banco.</p>${pon}`); return; }
  const L = datosLiquidez(), R = palancas(L), m = R.base.min, falta = m.v < 0, H = L.entra[0], max = Math.max(1, ...R.base.D.map((x) => x.v)), P = plazosHoy()[0];
  const barras = R.base.D.map((x) => `<i class="${x.v < 0 ? 'mal' : x.f === m.f ? 'min' : L.entra.some((e) => e.f === x.f) ? 'cobro' : ''}" style="height:${Math.max(4, (Math.max(0, x.v) / max) * 100).toFixed(1)}%" title="${esc(fDia(x.f))}"></i>`).join('');
  abrirHoja(`${cabHoja('Más liquidez')}
    <div class="dictamen ${falta ? 'no' : m.v < L.diario * 5 ? 'justo' : 'si'}"><b>${falta ? `Te faltarían ${fmt(-m.v)}` : `Tu día más apretado: ${fmt(m.v)}`}</b><p>${falta ? `${R.base.falta && R.base.falta.f < m.f ? `Se te acabaría el ${esc(fDiaLargo(R.base.falta.f))}, y el` : 'El'} ${esc(fDiaLargo(m.f))} sería el día más difícil, si gastas como siempre.` : `Es lo que te quedaría el ${esc(fDiaLargo(m.f))}.`}</p>
    <div class="liq" role="img" aria-label="Dinero estimado cada día del próximo mes">${barras}</div><div class="leyenda"><span><i style="--c:var(--dato)"></i>Tu dinero</span><span><i style="--c:var(--bien)"></i>Cobras</span><span><i style="--c:var(--aviso)"></i>Más apretado</span></div></div>
    ${R.L.length ? `<h4>Qué lo mejora</h4>${R.L.map((x) => `<${x.acc ? `button data-acc="${x.acc}" ${x.d}` : 'div'} class="salida"><span><b>${esc(x.t)}</b><small>${esc(x.s)}</small></span><b class="num baja">+${fmt(x.g)}</b></${x.acc ? 'button' : 'div'}>`).join('')}` : ''}
    ${P ? `<h4>Si compras hoy</h4><div class="datos">${plazosHoy().slice(0, 3).map((x) => `<div><span>${esc(x.F.nombre)}</span><b>la pagas el ${esc(fDia(x.f))} · ${x.n} días</b></div>`).join('')}</div>` : ''}
    <h4>Lo que va a salir</h4><p class="texto-3 peq" style="margin-top:0">Toca lo que ya pagaste para quitarlo de la cuenta.</p><div class="tarjeta plana lisa">${L.todo.map((x) => { const ya = (E.aj.liqYa || {})[x.k]; return `<button class="fila" data-acc="liqYa" data-k="${esc(x.k)}" aria-pressed="${!!ya}"><span class="cat-ic" style="--c:${ya ? 'var(--bien)' : 'var(--texto-3)'}">${ic(ya ? 'i-check' : 'i-calendario')}</span><span class="cuerpo"><span class="t1">${esc(x.n)}</span><span class="t2">${ya ? 'Ya pagado' : esc(cap(fDia(x.f)))}</span></span><span class="monto num ${ya ? 'fuera' : ''}">${fmt(x.monto)}</span></button>`; }).join('') || '<p class="texto-3 peq centro" style="margin:14px">Nada por ahora</p>'}</div>
    <p class="texto-3 peq">Cuento tu pago de ${fmt(+E.aj.pago_monto)}${H ? ` (el próximo, ${esc(fDia(H.f))})` : ''} y ${fmt(L.diario)} de gasto diario, que es lo tuyo normal. Dijiste que tienes ${fmt(L.saldo)}. Aquí también resto lo que debes de tus tarjetas; «Libre», en Hoy, no.</p>
    <button class="btn ancho" data-acc="liqEd">Cambiar cuánto tengo</button>`);
}

/* ── Lo de hoy, compra por compra ───────────────────────────────────────── */
function notaCompra(m) {
  if (m.tipo !== 'compra' || m.msi || m.trozo) return '';
  const antes = E.movs.filter((x) => x.g === m.g && esGasto(x) && (x.f < m.f || (x.f === m.f && (x.h || '') < (m.h || '')))), mes = antes.filter((x) => mesDe(x.f) === mesDe(m.f));
  if (!antes.length) return 'Primera vez aquí';
  const o = [], med = mediana(antes.slice(0, 12).map((x) => x.m));
  if (antes.length >= 3 && Math.abs(m.m - med) >= Math.max(20, med * 0.25)) o.push(m.m > med ? `<b class="sube">${fmt(m.m - med)} más de lo que sueles</b>` : `<b class="baja">${fmt(med - m.m)} menos de lo que sueles</b>`);
  if (mes.length) o.push(`${mes.length + 1}.ª vez en el mes, llevas ${fmt(suma(mes) + m.m)}`);
  return o.join(' · ');
}
const filaConNota = (m) => { const n = esGasto(m) ? notaCompra(m) : ''; return filaMov(m) + (n ? `<div class="nota-mov">${n}</div>` : ''); };
/* Contra los últimos 8 del mismo día de la semana (los días sin gasto también cuentan). */
function comoVa(f) {
  const v = suma(gastos(f, masDias(f, 1))), n = mediana(Array.from({ length: 8 }, (_, i) => { const x = masDias(f, -7 * (i + 1)); return suma(gastos(x, masDias(x, 1))); })), ayer = suma(gastos(masDias(f, -1), f));
  return { v, n, ayer, dia: DIAS_L[fecha(f).getDay()] };
}
function resumenDia(f) {
  const c = comoVa(f), d = c.v - c.n, es = f === iso(hoy());
  return `<div class="datos"><div><span>Un ${c.dia} normal tuyo</span><b class="num">${fmt(c.n)}</b></div><div><span>${es ? 'Hoy vas' : 'Fue'}</span><b class="num ${d > 0 ? 'sube' : 'baja'}">${Math.abs(d) < 20 ? 'igual que siempre' : `${fmt(Math.abs(d))} ${d > 0 ? 'arriba' : 'abajo'}`}</b></div><div><span>${es ? 'Ayer' : 'El día anterior'}</span><b class="num">${fmt(c.ayer)}</b></div></div>`;
}
function bloqueHoy() {
  const h = iso(hoy()), L = E.movs.filter((m) => m.f === h);
  if (!L.length) return '';
  const c = comoVa(h);
  return `<div class="seccion"><h2>Lo de hoy</h2><button class="enlace" data-acc="verDia" data-f="${h}">Ver a detalle</button></div>
    <div class="tarjeta plana"><div class="hoy-cab"><b class="num">${fmt(c.v)}</b><span class="${c.v > c.n ? 'sube' : 'baja'}">${Math.abs(c.v - c.n) < 20 ? `como cualquier ${c.dia}` : `${fmt(Math.abs(c.v - c.n))} ${c.v > c.n ? 'más' : 'menos'} que un ${c.dia} normal`}</span></div>${L.slice(0, 6).map(filaConNota).join('')}</div>`;
}

/* ── Pantalla «Dinero a tu favor» ───────────────────────────────────────── */
function aFavor() {
  const H = hallazgos(), A = activosR().filter((x) => ['por', 'enviado', 'sinresp'].includes(x.s.e)), S = vivasS(), d3 = masDias(iso(hoy()), -90);
  const cb = cashbackPerdido(d3).total / 3, com = suma(E.movs.filter((m) => m.f >= d3 && esGasto(m) && !m.credito && ES_COMISION.test(m.c))) / 3;
  return { H, A, S, sub: S.filter((x) => x.fija).reduce((a, x) => a + x.mes, 0), subio: S.reduce((a, x) => a + x.subio, 0), cb, com, gas: ahorroGas(), una: H.reduce((a, x) => a + totalMov(x.m), 0) + A.reduce((a, x) => a + x.r.m, 0) };
}
/* ── Garantías: lo que compraste y todavía puedes devolver o hacer válido ──
   Ley Federal de Protección al Consumidor, art. 56 (5 días hábiles para arrepentirte de una compra a distancia) y art. 77 (la garantía
   que te ofrecen dura al menos 90 días). Se cuenta desde el cobro: como la ley cuenta desde la entrega, el plazo real nunca es menor. */
const EN_LINEA = /amazon|mercado ?(?:libre|pago)|\bmeli|shein|temu\b|aliexpress|tiktok shop|privalia|\.com\b/i, CON_GARANTIA = ['electrónica', 'hogar y ferretería', 'departamental', 'tienda en línea', 'ropa y calzado', 'belleza', 'mascotas'];
function masHabiles(f, n) { let d = fecha(f); while (n) { d = sumaDias(d, 1); if (d.getDay() % 6) n--; } return iso(d); }
function garantias(M = E.movs, h = iso(hoy())) {
  const L = [], d = masDias(h, -90);
  for (const m of M) {
    if (m.f < d) break;
    if (m.tipo !== 'compra' || (typeof prestada === 'function' && M === E.movs && prestada(m)) || m.m < 200 || (m.msi && m.msi.i > 1) || (m.trozo && m.trozo.i > 1) || m.dev >= m.m) continue;
    const linea = m.sub === 'tienda en línea' || EN_LINEA.test(`${m.nombre} ${m.c}`);
    if (!(m.cat === 'compras' && CON_GARANTIA.includes(m.sub)) && !(linea && m.cat === 'compras')) continue;
    const dev = linea ? masHabiles(m.f, 5) : '', gar = masDias(m.f, 90);
    L.push({ m, linea, dev: dev >= h ? dev : '', gar, faltan: difDias(fecha(h), fecha(gar)) });
  }
  return L.sort((a, b) => (b.dev ? 1 : 0) - (a.dev ? 1 : 0) || a.gar.localeCompare(b.gar));
}
function hojaGarantias() {
  const L = garantias(), dev = L.filter((x) => x.dev), res = L.filter((x) => !x.dev);
  const fila = (x) => `<button class="fila" data-acc="garantia" data-id="${esc(x.m.id)}"><span class="cat-ic" style="--c:${CATS.compras.c}">${ic('c-compras')}</span><span class="cuerpo"><span class="t1">${esc(x.m.nombre)}</span><span class="t2">${x.dev ? `Devuélvela hasta el ${esc(fDia(x.dev))}` : `Garantía hasta el ${esc(fDia(x.gar))}`}</span></span><span class="monto num">${fmt(totalMov(x.m))}</span></button>`;
  abrirHoja(`${cabHoja('Garantías y devoluciones')}${L.length ? `${dev.length ? `<h4>Todavía te puedes arrepentir</h4><div class="tarjeta plana lisa">${dev.map(fila).join('')}</div>` : ''}${res.length ? `<h4>Si falla, reclama</h4><div class="tarjeta plana lisa">${res.map(fila).join('')}</div>` : ''}
    <p class="texto-3 peq">Son los plazos mínimos de ley, contados desde el cobro. Si te lo entregaron después, tienes más días.</p>` : vacio('c-compras', 'Nada con garantía en 90 días', 'Aquí aparecen solas tus compras de ropa, electrónica y en línea')}`);
}
function hojaGarantia(id) {
  const x = garantias().find((y) => y.m.id === id); if (!x) return;
  abrirHoja(`${cabHoja(x.m.nombre)}<div class="centro"><div class="cifra-t num" style="font-size:34px">${fmt2(totalMov(x.m))}</div><p class="texto-3 peq">${esc(fDiaLargo(x.m.f))} · ${esc(tjCorta(x.m.tj))}</p></div>
    ${x.linea ? `<div class="dictamen ${x.dev ? 'si' : ''}"><b>${x.dev ? `Devuélvela hasta el ${esc(fDia(x.dev))}` : 'Ya pasó el plazo mínimo'}</b><p style="margin-bottom:0">${x.dev ? 'Compraste a distancia: tienes 5 días hábiles desde que te llega para arrepentirte, sin dar razones. El envío de regreso va por tu cuenta.' : 'Eran 5 días hábiles desde la entrega. Revisa si la tienda da más.'}</p></div>${x.dev ? `<button class="btn primario ancho" style="margin-top:12px" data-acc="garMensaje" data-id="${esc(id)}" data-t="dev">Copiar mensaje para devolverla</button>` : ''}` : ''}
    <div class="dictamen"><b>Garantía: ${x.faltan} ${x.faltan === 1 ? 'día' : 'días'} más</b><p style="margin-bottom:0">Si te la ofrecieron con garantía, dura por ley al menos 90 días desde la entrega. Guarda el ticket.</p></div>
    <button class="btn ancho" style="margin-top:12px" data-acc="garMensaje" data-id="${esc(id)}" data-t="gar">Copiar mensaje para hacerla válida</button><button class="btn ancho liso" data-acc="detalle" data-id="${esc(id)}">Ver la compra</button>`);
}
function vistaDinero() {
  const X = aFavor(), R = recuperado(), cat = (c, i) => `<span class="cat-ic" style="--c:${c}">${ic(i)}</span>`;
  const fila = (acc, d, c, i, a, b, m = '') => `<button class="fila" data-acc="${acc}" ${d}>${cat(c, i)}<span class="cuerpo"><span class="t1">${a}</span><span class="t2">${b}</span></span>${m ? `<span class="monto num">${m}</span>` : ic('i-der')}</button>`;
  const EST = { por: 'Falta mandar la carta', enviado: 'Esperando al banco', sinresp: '<b class="sube">El banco no contestó a tiempo</b>', gane: '<b class="baja">Recuperado</b>', perdi: 'Dijeron que no', tarde: 'Se pasó el plazo' };
  const fugas = [[X.sub, 'suscripciones', '', CATS.suscripciones.c, 'c-suscripciones', 'Suscripciones', `${X.S.length} activas${X.subio ? ` · subieron ${fmt(X.subio)}` : ''}`], [X.com, 'verComisiones', '', 'var(--critico)', 'c-creditos', 'Comisiones e intereses', 'Lo que te cobra el banco'], [X.cb, 'aTarjetas', '', 'var(--dato)', 'i-tarjeta', 'Cashback que no te dieron', 'Con otra de tus tarjetas te regresaban'], [X.gas, 'gasolina', '', CATS.transporte.c, 'c-transporte', 'Gasolina más cara', 'Hay una más barata cerca']].filter((x) => x[0] >= 5).sort((a, b) => b[0] - a[0]);
  const reclamosL = activosR();
  const nG = garantias().length, tc = tusCadenas()[0], her = [['super', 'c-super', 'Súper', tc ? `Compara tu ${tc.c}` : 'Tu lista, donde cueste menos'], ['gasolina', 'c-transporte', 'Gasolina', X.gas >= 5 ? `Ahorra ${fmt(X.gas)} al mes` : 'La más barata cerca'], ['irFacturas', 'i-factura', 'Facturas', 'Pide las que te convienen'], ['suscripciones', 'c-suscripciones', 'Suscripciones', X.sub ? `${fmt(X.sub)} al mes` : 'Cancela lo que no usas'], ['garantias', 'c-compras', 'Garantías', nG ? `${nG} ${nG === 1 ? 'compra cubierta' : 'compras cubiertas'}` : 'Devolver o reclamar'], ['liquidez', 'i-sube', 'Llegar al pago', 'Qué día vas más justo']];
  const av = calcularAlertas().filter((a) => a.nivel).length;
  return `<header class="encabezado"><div><h1>Ahorra</h1><div class="sub">Gasta menos y recupera lo tuyo</div></div></header>
  <div class="herra">${her.map(([a, i, t, d]) => `<button data-acc="${a}"><span class="ic">${ic(i)}</span><b>${t}</b><small>${esc(d)}</small></button>`).join('')}</div>
  ${X.una || R ? `<section class="tarjeta heroe chica"><div class="etiqueta">${ic('i-chispa')}${X.una ? 'Podrías recuperar' : 'Ya recuperaste'}</div><div class="cifra num">${fmt(X.una || R)}</div><div class="detalle">${X.una ? `Revisa si estos cobros están bien${R ? ` · ya recuperaste ${fmt(R)}` : ''}` : 'Con tus reclamos'}</div></section>` : ''}
  <div class="rejilla"><div>
  ${X.H.length ? `<div class="seccion"><h2>Revisa estos cobros</h2></div><div class="tarjeta plana completa">${X.H.map((x) => fila('reclamar', `data-id="${esc(x.m.id)}" data-t="${x.t}"`, 'var(--critico)', 'i-alerta', esc(x.m.nombre), esc(x.s), fmt2(totalMov(x.m)))).join('')}</div>` : ''}
  ${reclamosL.length ? `<div class="seccion"><h2>Tus reclamos</h2></div><div class="tarjeta plana completa">${reclamosL.map((x) => fila('reclamar', `data-id="${esc(x.id)}"`, x.s.e === 'gane' ? 'var(--bien)' : 'var(--aviso)', x.s.e === 'gane' ? 'i-check' : 'i-calendario', esc(x.r.n), EST[x.s.e], fmt2(x.r.m))).join('')}</div>` : ''}
  ${!X.H.length && !reclamosL.length ? `<div class="seccion"><h2>Reclamos</h2></div><div class="tarjeta">${vacio('i-check', 'No veo cobros raros', 'Reviso cobros dobles, comisiones y suscripciones canceladas')}</div>` : ''}
  ${(() => { const n = paresCobro().length + (E.dudosos || []).length; return n ? `<div class="tarjeta plana completa" style="margin-top:12px">${fila('pares', '', 'var(--aviso)', 'i-alerta', '¿Uno o dos cobros?', `${n} que ${n === 1 ? 'parece repetido' : 'parecen repetidos'} en tu historial`)}</div>` : ''; })()}
  <p class="texto-3 peq" style="margin:10px 4px">¿Otro cobro que no reconoces? Ábrelo en Gastos y toca «Reclamar».</p>${av ? `<button class="enlace mas-p" data-acc="irAlertas">Ver ${av} ${av === 1 ? 'aviso' : 'avisos'} de tus cargos</button>` : ''}</div><div>
  ${fugas.length ? `<div class="seccion"><h2>Por dónde se te va</h2><span class="texto-3 peq">al mes</span></div><div class="tarjeta plana">${fugas.map((x) => fila(x[1], x[2], x[3], x[4], x[5], x[6], fmt(x[0]))).join('')}</div>` : ''}
  <button class="enlace mas-p" data-acc="aAhorrar">Más formas de gastar menos</button>${tarjetaGasolina()}</div></div>`;
}
/* Lo que se recuerda: el plazo para reclamar y el día en que el banco debía contestar. */
function agendaDinero(h, fin) {
  const gar = garantias().filter((x) => totalMov(x.m) >= 1000).map((x) => ({ f: masDias(x.gar, -7), t: 'Se acaba una garantía en una semana', c: `${x.m.nombre}, ${fmtMX2.format(totalMov(x.m))}. Si falla algo, reclámalo ya`.slice(0, 180) })).filter((x) => x.f >= h && x.f <= fin);
  return gar.concat(activosR().flatMap(({ r, s }) => { const f = s.e === 'por' ? masDias(s.vence, -7) : s.e === 'enviado' ? masDias(s.resp, 1) : ''; return f && f >= h && f <= fin ? [{ f, t: s.e === 'por' ? `Te queda una semana para reclamar` : 'Tu banco ya debía contestarte', c: `${r.n}, ${fmtMX2.format(r.m)}`.slice(0, 180) }] : []; }));
}
const ACC_DINERO = {
  reclamar: (d) => hojaReclamo(d.id, d.t), suscripciones: hojaSuscripciones, liquidez: hojaLiquidez,
  reMotivo: (d) => { E.reTmp.r.t = d.v; pintarReclamo(); },
  reCarta: () => { const { id, r } = E.reTmp; if (!r.env && !E.demo) cambiaReclamo(id, { ...r, e: 'por' }); compartirArchivo(cartaReclamo(r, titular(), iso(hoy())), `aclaracion-${r.f}.pdf`, 'application/pdf'); },
  reEnviada: () => { const { id, r } = E.reTmp; cambiaReclamo(id, { ...r, e: 'enviado', env: iso(hoy()), folio: $('#reFolio').value.trim() }); hojaReclamo(id); repintar(); avisar(conRecordatorios() ? 'Listo: te aviso cuando se cumpla el plazo' : 'Guardado. Para que te avise, activa los recordatorios en Ajustes'); },
  reFin: (d) => { const { id } = E.reTmp; cambiaReclamo(id, { e: d.v }); hojaReclamo(id); repintar(); },
  reNo: () => { const { id } = E.reTmp; conDeshacer('No te vuelvo a preguntar por ese cobro', () => { E.aj.reclamos = { ...reclamos(), [id]: { ...E.reTmp.r, e: 'no' } }; }); },
  reQuitar: () => { const { id } = E.reTmp; conDeshacer('Reclamo quitado', () => { E.aj.reclamos = { ...reclamos(), [id]: { ...reclamos()[id], e: 'no' } }; }); },
  suBaja: (d) => hojaBaja(d.g),
  suYa: (d) => { E.aj.bajas = { ...(E.aj.bajas || {}), [d.g]: iso(hoy()) }; guardarAjustes(); hojaBaja(d.g); repintar(); },
  suSigue: (d) => { const b = { ...(E.aj.bajas || {}) }; delete b[d.g]; E.aj.bajas = b; guardarAjustes(); hojaBaja(d.g); repintar(); },
  suMensaje: async (d) => { const x = suscripciones().find((s) => s.g === d.g); if (x && await copiarTxt(`Hola. Solicito cancelar de inmediato mi suscripción a ${x.n} y que no se haga ningún cobro más a mi tarjeta. Les pido confirmarlo por este medio con la fecha de cancelación, sin penalización, conforme al artículo 76 Bis de la Ley Federal de Protección al Consumidor. Nombre de la cuenta: `)) avisar('Mensaje copiado'); },
  liqPon: () => { const v = $('#liqS').value.trim(), m = redondo(numero(v)); if (!v || !(m >= 0) || m > 1e9) { avisar('Escribe cuánto tienes'); return; } E.aj.saldo = { m, f: iso(hoy()) }; guardarAjustes(); hojaLiquidez(); },
  liqEd: () => { E.liqEd = 1; hojaLiquidez(); },
  liqYa: (d) => { const h = iso(hoy()), y = Object.fromEntries(Object.entries(E.aj.liqYa || {}).filter(([k]) => k.slice(-10) >= h)); if (y[d.k]) delete y[d.k]; else y[d.k] = 1; E.aj.liqYa = y; guardarAjustes(); hojaLiquidez(); },
  asDinero: () => { cerrarHojaSinGuardar(); ir('dinero'); },
  aTarjetas: () => { E.tjV = 'benef'; ir('tarjetas'); }, aAhorrar: () => { if (E.an.rango === 'todo') E.an.rango = '6m'; ir('ahorro'); },
  garantias: hojaGarantias, garantia: (d) => hojaGarantia(d.id),
  garMensaje: async (d) => { const m = E.movs.find((x) => x.id === d.id); if (m && await copiarTxt(d.t === 'dev' ? `Hola. Compré en ${m.nombre} por ${fmtMX2.format(totalMov(m))} el ${fCarta(m.f)} y quiero devolverlo. Estoy dentro de los cinco días hábiles que me da el artículo 56 de la Ley Federal de Protección al Consumidor. Díganme cómo enviarlo y cuándo me reintegran el pago. Mi número de pedido es: ` : `Hola. Compré en ${m.nombre} por ${fmtMX2.format(totalMov(m))} el ${fCarta(m.f)} y el producto falló. Quiero hacer válida la garantía, que conforme al artículo 77 de la Ley Federal de Protección al Consumidor no puede ser menor a noventa días desde la entrega. La falla es: `)) avisar('Mensaje copiado'); },
  verComisiones: () => { const L = E.movs.filter((m) => esGasto(m) && !m.credito && ES_COMISION.test(m.c)).slice(0, 40); abrirHoja(`${cabHoja('Comisiones e intereses')}<div class="tarjeta plana lisa">${L.map(filaMov).join('')}</div>`); },
};
