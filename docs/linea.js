/* Mis Finanzas — la línea de crédito de cada tarjeta y de cada préstamo: la dice tu banco o la pones tú. */
'use strict';

const esCreditoTj = (F) => F.prod !== 'cuenta' && !/débito/i.test(F.tipo) && F.tj !== 'EFECTIVO';
/* La que avisó el banco por correo. Sin terminación sólo vale si tienes una sola tarjeta de crédito suya. */
function lineaCorreo(F) {
  const L = (E.perfil && E.perfil.lineas) || []; if (!L.length || F.externa || F.ad) return null;
  const b = bancoDe(F.tj), suyo = /^\d+$/.test(F.tj) ? F.tj : fichaBanco(F.tj).num || '', num = !!suyo, sola = () => misTarjetas().filter((x) => !x.externa && !x.ad && esCreditoTj(x) && bancoDe(x.tj) === b).length === 1;
  return L.filter((x) => x.banco === b && (x.num && num ? x.num.endsWith(suyo) || suyo.endsWith(x.num) : sola())).sort((x, y) => y.f.localeCompare(x.f))[0] || null;
}
/* Manda lo que tú pusiste, hasta que el banco avise un cambio posterior. */
function lineaDe(F) {
  if (!esCreditoTj(F)) return null;
  const mia = (E.aj.limites || {})[F.tj], al = (E.aj.limitesAl || {})[F.tj] || '', av = lineaCorreo(F);
  if (mia != null && !(av && al && av.f > al)) return +mia > 0 ? { m: +mia } : null;
  if (!av) return null;
  // Santander avisa lo que pediste, no si te lo dio: se da por hecho cuando ya gastaste más de lo que cabía.
  const subio = av.pide && (E.movs.some((m) => m.tj === F.tj && m.f >= av.f && esGasto(m) && Math.max(m.m, m.msi ? m.msi.total : 0) > av.m * 1.1) || (usadoDe(F.tj) || 0) > av.m * 1.1);
  return subio ? { m: av.pide, f: av.f } : { m: av.m, f: av.f, ...(av.pide ? { pide: av.pide } : {}) };
}
function ponerLinea(tj, m, al) {
  crea(E.aj, 'limites', {}); crea(E.aj, 'limitesAl', {});
  E.aj.limites[tj] = m; E.aj.limitesAl[tj] = al || iso(hoy());
}
/* Lo que hoy ocupa de tu línea: este corte, lo que falta pagar del pasado y las cuotas a meses que vienen. */
function usadoDe(tj) {
  const c = cicloTarjeta(tj); if (!c || sinCompras(tj)) return null;
  return redondo(c.enCurso + (c.pagoPasado ? 0 : c.aPagar) + planesMsi().filter((p) => p.tj === tj).reduce((a, p) => a + p.falta, 0));
}
const colorUso = (u) => (u > 80 ? 'background:var(--critico)' : u > 50 ? 'background:var(--aviso)' : '');
const invitaLinea = (acc, dato, t, s) => `<button class="tarjeta dato corte-falta" data-acc="${acc}" ${dato}><span class="cat-ic" style="--c:var(--acento)">${ic('i-tarjeta')}</span><span><b>${t}</b><small>${s}</small></span>${ic('i-der')}</button>`;
function bloqueLinea(F, callado) {
  if (!esCreditoTj(F)) return '';
  const L = lineaDe(F), dato = `data-tj="${esc(F.tj)}"`;
  if (!L) return callado ? '' : invitaLinea('verLinea', dato, '¿De cuánto es tu línea de crédito?', F.externa || sinCompras(F.tj) ? 'Agrégala para tenerla a la mano' : 'Agrégala y te digo cuánto te queda');
  const u = F.externa ? null : usadoDe(F.tj), pc = u == null ? 0 : Math.round((100 * u) / L.m);
  return `<button class="tarjeta linea-t" data-acc="verLinea" ${dato}><span class="corte-a"><span><small>${u == null ? 'Tu línea de crédito' : 'Te quedan, más o menos'}</small><b class="num">${fmt(u == null ? L.m : Math.max(0, L.m - u))}</b></span>${u == null ? ic('i-der') : `<span><small>De tu línea de</small><b class="num">${fmt(L.m)}</b></span>`}</span>
    ${u == null ? '' : `<span class="tope"><i style="width:${Math.min(100, pc)}%;${colorUso(pc)}"></i></span>`}
    <span class="texto-2 peq">${[u != null && `Usas ${pc} %`, u == null && !F.externa && !sinCompras(F.tj) && 'Pon qué día corta y te digo cuánto te queda', L.f && `lo dijo tu banco el ${esc(fDia(L.f))}`].filter(Boolean).join(' · ')}</span></button>${L.pide && !callado ? `<div class="tarjeta linea-p"><b>¿Ya te la subieron a ${fmt(L.pide)}?</b><small>La pediste el ${esc(fDia(L.f))}. Tu banco no me avisó si la aprobó.</small><div class="dos"><button class="btn" data-acc="lineaPide" ${dato} data-m="${L.m}">No</button><button class="btn primario" data-acc="lineaPide" ${dato} data-m="${L.pide}">Sí</button></div></div>` : ''}`;
}
const campoLinea = (v) => `<label class="campo linea-c0"><span>Cantidad</span><input id="liM" inputmode="decimal" value="${v ? esc(v.toLocaleString('es-MX')) : ''}" placeholder="$0" autocomplete="off"></label>`;
function hojaLinea(tj) {
  const F = fichaTarjeta(tj), L = lineaDe(F), corte = F.externa || cicloTarjeta(tj), T = misTarjetas().map(lineaDe).filter(Boolean);
  abrirHoja(`${cabHoja('Línea de crédito')}<div class="previa">${plastico(F, { mini: true })}</div>${campoLinea(L && L.m)}
    ${corte ? '' : '<label class="campo"><span>¿Qué día corta? (opcional)</span><input id="liD" inputmode="numeric" placeholder="15" autocomplete="off"></label>'}
    <p class="texto-3 peq">${L && L.f ? `La dijo tu banco por correo el ${esc(fDia(L.f))}. Si cambió, corrígela.` : 'Viene en la app de tu banco o en tu estado de cuenta. Si tu banco avisa un cambio por correo, se actualiza sola.'}${T.length > 1 ? ` Entre tus ${T.length} tarjetas con línea suman ${fmt(T.reduce((a, x) => a + x.m, 0))}.` : ''}</p>
    <button class="btn primario ancho" data-acc="guardarLinea" data-tj="${esc(tj)}">Guardar</button>${L ? `<button class="btn ancho liso peligro" data-acc="quitarLinea" data-tj="${esc(tj)}">Quitar</button>` : ''}`);
}

/* ── Préstamos: lo que te autorizaron ───────────────────────────────────── */
const lineaCr = (g, x, p) => { const L = E.aj.lineasCr || {}; return g in L ? +L[g] || 0 : (p && +p.total) || 0; };
function bloqueLineaCr(c) {
  const dato = `data-g="${esc(c.g)}"`; if (c.acabo && !c.linea) return '';
  if (!c.linea) return invitaLinea('verLineaCr', dato, '¿De cuánto es tu crédito?', 'Ponlo y ves cuánto llevas pagado');
  const pc = c.falta != null && !c.aprox && c.falta <= c.linea ? Math.round(100 * (1 - c.falta / c.linea)) : null;
  return `<button class="tarjeta linea-t cr-${c.tipo}" data-acc="verLineaCr" ${dato}><span class="corte-a"><span><small>Te autorizaron</small><b class="num">${fmt(c.linea)}</b></span>${pc == null ? ic('i-der') : `<span><small>Ya pagaste</small><b class="num">${pc} %</b></span>`}</span>${pc == null ? '' : `<span class="tope"><i style="width:${pc}%"></i></span>`}</button>`;
}
function hojaLineaCr(g) {
  const c = creditos().find((x) => x.g === g); if (!c) return;
  abrirHoja(`${cabHoja(c.n)}<h4>¿Cuánto te autorizaron?</h4>${campoLinea(c.linea)}<p class="texto-3 peq">Lo que te prestaron al principio o tu línea autorizada. No es lo que debes hoy.</p>
    <button class="btn primario ancho" data-acc="guardarLineaCr" data-g="${esc(g)}">Guardar</button>${c.linea ? `<button class="btn ancho liso peligro" data-acc="quitarLineaCr" data-g="${esc(g)}">Quitar</button>` : ''}`);
}

/* El asesor: «¿cuánto me queda en la tarjeta?», «¿cuál es mi línea?». */
function responderLinea(S) {
  const T = (S && S.F ? [S.F] : misTarjetas()).filter(esCreditoTj), con = T.map((F) => ({ F, L: lineaDe(F), u: F.externa ? null : usadoDe(F.tj) })).filter((x) => x.L), sin = T.filter((F) => !lineaDe(F));
  const total = con.reduce((a, x) => a + x.L.m, 0), K = con.filter((x) => x.u != null);
  const boton = sin.length ? `<button class="btn ancho" data-acc="verLinea" data-tj="${esc(sin[0].tj)}">Agregar la de ${esc(sin[0].corto)}</button>` : '';
  if (!con.length) return { h: dichoQ(T.length ? 'Todavía no sé tu línea de crédito. Agrégala y te digo cuánto te queda.' : 'No veo tarjetas de crédito tuyas.') + boton };
  return { h: dichoQ(`Tu línea ${con.length > 1 ? `entre ${con.length} tarjetas ` : ''}es de <b class="num">${fmt(total)}</b>${K.length ? `. ${K.length < con.length ? 'En las que sé cuándo cortan t' : 'T'}e quedan unos <b class="num">${fmt(K.reduce((a, x) => a + Math.max(0, x.L.m - x.u), 0))}</b>` : ''}.`) + datosQ(con.map((x) => [x.F.corto, x.u == null ? fmt(x.L.m) : `${fmt(Math.max(0, x.L.m - x.u))} de ${fmt(x.L.m)}`])) + boton, s: ['¿Qué debo a meses?'] };
}

const montoLinea = () => { const m = redondo(numero($('#liM').value)); if (m >= 100 && m <= 5e7) return m; avisar('Escribe la cantidad, por ejemplo 20,000'); $('#liM').focus(); return 0; };
const ACC_LINEA = {
  verLinea: (d) => hojaLinea(d.tj), verLineaCr: (d) => hojaLineaCr(d.g),
  guardarLinea: (d) => {
    const m = montoLinea(), dia = $('#liD') ? parseInt($('#liD').value, 10) || 0 : 0; if (!m) return;
    if (dia < 0 || dia > 31) { avisar('El día de corte va del 1 al 31'); return; }
    conDeshacer('Línea guardada', () => { ponerLinea(d.tj, m); if (dia) { crea(E.aj, 'cortes', {}); E.aj.cortes[d.tj] = { corte: Math.min(28, dia), pago: 20 }; } });
  },
  lineaPide: (d) => conDeshacer('Línea guardada', () => ponerLinea(d.tj, +d.m)),
  quitarLinea: (d) => conDeshacer('Línea quitada', () => ponerLinea(d.tj, 0)),
  guardarLineaCr: (d) => { const m = montoLinea(); if (m) conDeshacer('Guardado', () => { crea(E.aj, 'lineasCr', {}); E.aj.lineasCr[d.g] = m; E.creds = null; }); },
  quitarLineaCr: (d) => conDeshacer('Quitado', () => { crea(E.aj, 'lineasCr', {}); E.aj.lineasCr[d.g] = 0; E.creds = null; }),
};
