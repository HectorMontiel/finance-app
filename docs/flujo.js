/* Mis Finanzas — ¿el dinero salió de verdad o sólo cambió de lugar? Aquí se decide, para cualquier banco. Se carga antes que app.js. */
'use strict';

const RELLENO_SPEI = /\b(?:spei|cuenta|cta|ref\w*|folio|clave|rastreo|transf\w*|envio|enviad[oa]|orden(?:es)?|de|pago|a|al|por|con|cargo|interbancari[oa]s?|traspaso|electronic[oa]s?|bancos?|otros?|terceros|inmediat[oa]s?|rapidas?|comercio|sin|nombre|mxn|mn)\b|\d+/g;
/* El banco avisó un envío, pero no a quién. */
const sinDestino = (m) => (m.tipo === 'transferencia' && !/·\s*\d{3,4}\s*$/.test(m.c) && !(m.extra && m.extra.dest) && !/[a-z]{2}/.test(sinAc(m.c).replace(RELLENO_SPEI, ' '))) || (m.tipo === 'retiro' && m.c === 'RETIRO BANAMEX');
/* Lo dice el propio renglón: pagar tu tarjeta, moverlo entre tus cuentas o apartarlo. */
const PAGO_TJ_C = /\b(?:pago|abono) (?:a |de |en )?(?:su |tu |la |mi )?(?:tarj\w*(?: de)? cred\w*|tdc|t\.? ?c\.?$)|\bpago (?:a |de )?(?:su |tu |mi )tarjeta/;
const PROPIAS_C = /cuentas? propias?|(?:entre|a) (?:mis|sus|tus) cuentas|mismo titular/;
const APARTADO_C = /\b(?:traspaso|abono|apertura|aportacion|cargo|compra|deposito|retiro|transferencia|vencimiento|pago)(?: (?:a|de|en|por|tu|su|mi|la|el))* (?:inversion(?:es)?|pagare|apartados?|cajitas?|alcancia|cetes|fondo de (?:ahorro|inversion))\b/;
const DEVOL_C = /devoluci|reembols|\breverso|reversion|contracargo|cancelacion de (?:compra|cargo)/;
const loDice = (m) => { const t = sinAc(m.c); if (/comision|\biva\b/.test(t)) return ''; return m.tipo !== 'deposito' && PAGO_TJ_C.test(t) ? 'pago' : PROPIAS_C.test(t) ? 'dice' : APARTADO_C.test(t) ? 'ahorro' : ''; };

/* ¿El nombre es el tuyo? Nombre y apellido: con sólo los apellidos puede ser tu hermana. */
const PARTES_YO = (s) => sinAc(s || '').split(/[^a-z]+/).filter((x) => x.length > 2);
function esMiNombre(c, nombres) {
  const C = PARTES_YO(c);
  return nombres.some((n) => { const Y = PARTES_YO(n); if (Y.length < 2) return false; const pila = Y.slice(0, Y.length > 3 ? 2 : 1), ap = Y.slice(pila.length); return pila.some((x) => C.includes(x)) && ap.some((x) => C.includes(x)); });
}

/**
 * Movimientos que no son gasto ni ingreso, con el porqué. De lo más seguro a lo menos:
 * lo dice el banco · es tu nombre · llega a una tarjeta tuya · el otro banco confirmó ese pago · salió de una cuenta y entró en otra tuya ·
 * mandas y recibes de la misma · el banco no dice a quién y tienes otras cuentas a donde pudo ir.
 * `dev`: lo que te devolvieron de cada compra. `efe`: lo que ya anotaste a mano de cada retiro.
 */
function sinSalir(base, T, nombres, hoyS) {
  const por = new Map(), dev = new Map(), efe = new Map(), dias = (a, b) => Math.round((fecha(b) - fecha(a)) / 864e5), igual = (a, b) => Math.abs(a - b) < 0.01;
  const term = (m) => (m.extra && m.extra.dest) || (String(m.c).match(/·\s*(\d{3,4})\s*$/) || [])[1] || '', bancos = {}, suyo = {};
  for (const m of base) if (m.tj && !(m.tj in bancos)) bancos[m.tj] = m.manual ? '' : (m.extra && m.extra.banco) || (T[m.tj] || {}).banco || (/^\d+$/.test(m.tj) && m.fmt !== 'X' ? 'santander' : '');
  for (const k in T) bancos[k] = T[k].banco;
  const llano = (c) => sinAc(c).replace(/[^a-z0-9]/g, ''), nombra = (c, b) => { const t = llano(c); return !!b && (t.includes(b) || (b === 'nu' && /^nu(?:bank|mexico)?\d*$/.test(t))); };
  // «STP» y similares prestan su cuenta a otros: no dicen de qué banco es.
  const mudo = (c) => !/[a-z]{3}/.test(sinAc(c).replace(/\b(?:stp|cuenta|deposito|spei|transferencia|recibid[oa]|abono)\b/g, '')), puede = (c, b) => mudo(c) || nombra(c, b);
  for (const k in T) { if (/^\d{4}$/.test(k)) suyo[k] = k; if (/^\d{4}$/.test(T[k].num || '')) suyo[T[k].num] = k; }
  for (const k in bancos) if (/^\d{4}$/.test(k)) suyo[k] = k;
  const cortas = Object.keys(bancos).filter((k) => /^\d{3}$/.test(k)), mias = new Set(), pon = (m, p) => { if (!por.has(m.id)) por.set(m.id, p); };
  const credito = (tj) => (T[tj] || {}).tipo === 'credito', salen = base.filter((m) => m.tipo === 'transferencia' || sinDestino(m)), entran = base.filter((m) => m.tipo === 'deposito');

  for (const m of base) {
    const d = m.manual ? '' : loDice(m); if (d) { pon(m, d); continue; }
    if (m.tipo !== 'deposito' && m.tipo !== 'transferencia') continue;
    if ((m.extra && m.extra.yo) || esMiNombre(m.c, nombres)) { pon(m, 'nombre'); continue; }
    const t = term(m); if (t && m.tj !== suyo[t] && (suyo[t] || cortas.some((k) => t.endsWith(k) && k !== m.tj && nombra(m.c, bancos[k])))) pon(m, 'tarjeta');
  }
  // El banco de tu tarjeta confirmó que recibió ese pago.
  for (const k in T) {
    const P = [...(T[k].pagos || []), ...(T[k].pagado ? [T[k].pagado] : [])].filter((p, i, A) => A.findIndex((q) => q.f === p.f && igual(q.m, p.m)) === i);
    for (const p of P) {
      const c = salen.filter((m) => m.tj !== k && !por.has(m.id) && igual(m.m, p.m) && dias(m.f, p.f) >= -1 && dias(m.f, p.f) <= 3 && (sinDestino(m) || puede(m.c, T[k].banco))).sort((a, b) => Math.abs(dias(a.f, p.f)) - Math.abs(dias(b.f, p.f)))[0];
      if (c) { pon(c, 'pago'); if (term(c)) mias.add(term(c)); }
    }
  }
  // Salió de una cuenta tuya y el mismo monto entró en otra.
  const usados = new Set();
  for (const m of salen) {
    if (por.has(m.id) || !m.tj) continue;
    const d = entran.filter((x) => x.tj && x.tj !== m.tj && !usados.has(x.id) && igual(x.m, m.m) && dias(m.f, x.f) >= 0 && dias(m.f, x.f) <= 1 && !(m.f === x.f && m.h && x.h && x.h < m.h && +m.h.slice(0, 2) - +x.h.slice(0, 2) > 1) && (sinDestino(m) || puede(m.c, bancos[x.tj])) && puede(x.c, bancos[m.tj]) && !(term(x) && suyo[term(x)] && suyo[term(x)] !== m.tj))[0];
    if (d) { usados.add(d.id); pon(m, 'par'); if (!por.has(d.id)) por.set(d.id, 'par'); if (term(m)) mias.add(term(m)); }
  }
  // Una cuenta a la que mandas y de la que recibes es tuya (o se compensa).
  const recibes = new Set(entran.map(term).filter(Boolean)), mandas = new Set(salen.map(term).filter(Boolean));
  for (const m of base) { const t = term(m); if (!t) continue; if (m.tipo === 'transferencia' && (mias.has(t) || recibes.has(t))) pon(m, mias.has(t) ? 'tarjeta' : 'cuenta'); else if (m.tipo === 'deposito' && (mias.has(t) || mandas.has(t))) pon(m, mias.has(t) ? 'tarjeta' : 'cuenta'); }

  // Devoluciones: bajan el gasto de esa compra; no son dinero ganado. En una tarjeta de crédito nada de lo que entra es ingreso.
  const compras = base.filter((m) => m.tipo === 'compra').sort((a, b) => b.f.localeCompare(a.f)), pal = (c) => sinAc(normComercio(c)).split(/[^a-z0-9]+/).filter((x) => x.length > 3 && !/^(?:devol|reemb|rever|cancel|compra|cargo|abono)/.test(x));
  for (const d of entran) {
    const es = DEVOL_C.test(sinAc(d.c)), cr = credito(d.tj); if ((!es && !cr) || por.has(d.id)) continue;
    por.set(d.id, es ? 'devolucion' : 'credito'); if (/\b(?:su|tu) pago|^pago|gracias/.test(sinAc(d.c))) continue;
    const W = pal(d.c), C = compras.filter((x) => (x.tj || '') === (d.tj || '') && dias(x.f, d.f) >= 0 && dias(x.f, d.f) <= 120 && x.m - (dev.get(x.id) || 0) >= d.m - 0.01), mismo = (x) => W.length && pal(x.c).some((w) => W.includes(w));
    const x = C.find((q) => mismo(q) && igual(q.m, d.m)) || C.find(mismo) || (es && !W.length ? C.find((q) => igual(q.m, d.m)) : null);
    if (x) dev.set(x.id, redondo((dev.get(x.id) || 0) + d.m));
  }
  // Lo que anotas a mano en efectivo sale de un retiro que ya contó: no se suma dos veces.
  const R = base.filter((m) => m.tipo === 'retiro' && !m.manual).sort((a, b) => b.f.localeCompare(a.f));
  for (const g of base.filter((m) => m.manual && m.tipo === 'compra' && m.tj === 'EFECTIVO').sort((a, b) => a.f.localeCompare(b.f))) {
    let falta = g.m; for (const r of R) { if (falta < 0.01) break; if (r.f > g.f || dias(r.f, g.f) > 31 || por.has(r.id)) continue; const q = Math.min(falta, r.m - (efe.get(r.id) || 0)); if (q > 0) { efe.set(r.id, redondo((efe.get(r.id) || 0) + q)); falta = redondo(falta - q); } }
  }
  // Lo que queda sin destino: sólo se aparta si de verdad tienes otra cuenta o tarjeta a donde pudo ir.
  const reciente = iso(sumaDias(fecha(hoyS), -400)), otras = new Set([...Object.keys(T).filter((k) => !T[k].visto || T[k].visto >= reciente), ...base.filter((m) => m.tj && m.tj !== 'EFECTIVO' && m.f >= reciente).map((m) => m.tj)]);
  for (const m of salen) if (sinDestino(m) && m.tipo === 'transferencia' && !por.has(m.id) && [...otras].some((k) => k !== m.tj)) por.set(m.id, 'sin');
  return { por, dev, efe };
}
/**
 * Le pagaste a tu tarjeta más de lo que le conozco: esa diferencia son compras que su banco no avisó. Cuentan el día que las pagaste,
 * y se quitan solas en cuanto llega el detalle. Donde sí se ven las compras no se supone nada.
 */
function comprasSinVer(base, T, propia) {
  const out = [], dias = (a, b) => Math.round((fecha(b) - fecha(a)) / 864e5), term = (m) => (m.extra && m.extra.dest) || (String(m.c).match(/·\s*(\d{4})\s*$/) || [])[1] || '';
  for (const k in T) {
    if (T[k].tipo !== 'credito') continue;
    const nums = [k, T[k].num].filter((x) => /^\d{4}$/.test(x || '')), P = base.filter((m) => m.tipo === 'transferencia' && m.tj !== k && nums.includes(term(m)) && propia(m)).map((m) => ({ f: m.f, h: m.h, m: m.m }));
    for (const p of [...(T[k].pagos || []), ...(T[k].pagado ? [T[k].pagado] : [])]) {
      if (P.some((q) => Math.abs(q.m - p.m) < 0.01 && Math.abs(dias(q.f, p.f)) <= 3)) continue;
      // Si ese envío ya se sumó como gasto, no se cuenta otra vez.
      if (!base.some((m) => m.tipo !== 'deposito' && m.tj !== k && Math.abs(m.m - p.m) < 0.01 && Math.abs(dias(m.f, p.f)) <= 3 && !propia(m))) P.push({ f: p.f, h: '', m: p.m });
    }
    const C = base.filter((m) => m.tj === k && (m.tipo === 'compra' || m.tipo === 'retiro') && !propia(m)).map((m) => ({ f: m.f, r: m.m, x: m.fmt === 'X' })).sort((a, b) => a.f.localeCompare(b.f)), usado = {};
    for (const p of P.sort((a, b) => a.f.localeCompare(b.f))) {
      const V = C.filter((c) => dias(c.f, p.f) >= 0 && dias(c.f, p.f) <= 75); if (V.length > 4 || V.some((c) => c.x)) continue;
      let falta = p.m; for (const c of V) { const q = Math.min(falta, c.r); c.r -= q; falta -= q; }
      if (falta < 20) continue; // intereses o centavos
      const id = `pt:${k}:${p.f}:${p.m}`, n = (usado[id] = (usado[id] || 0) + 1);
      out.push({ id: n > 1 ? `${id}:${n}` : id, f: p.f, h: p.h || '', m: redondo(falta), tipo: 'compra', c: `COMPRAS CON ${T[k].banco.toUpperCase()} ${k}`, clave: `C:PT ${k}`, tj: k, cat_auto: 'otros', fmt: 'PT', pt: true });
    }
  }
  return out;
}
const misNombres = () => [E.usuario && E.usuario.user_metadata && (E.usuario.user_metadata.full_name || E.usuario.user_metadata.name), E.perfil && E.perfil.nombre, E.aj.fiscal && E.aj.fiscal.nombre].filter(Boolean);
const POR_TXT = { pago: 'Pago de tu tarjeta: no es un gasto nuevo', dice: 'Tu banco dice que es entre tus cuentas', ahorro: 'Lo apartaste: sigue siendo tuyo', nombre: 'Está a tu nombre', tarjeta: 'Va a una cuenta o tarjeta tuya', par: 'Salió de una cuenta tuya y entró en otra', cuenta: 'Detectado: cuenta a la que mandas y de la que recibes', devolucion: 'Devolución: ya se restó de tu gasto', credito: 'Abono a tu tarjeta: no es un ingreso', pt: 'Es lo que le pagaste a tu tarjeta: su banco no avisa cada compra', sin: 'Tu banco no dice a quién. No lo sumo como gasto' };

/* ── Lo que no se sumó ──────────────────────────────────────────────────── */
const enviosSin = () => E.movs.filter((m) => m.sinD && m.por === 'sin');
const deBancos = (L) => [...new Set(L.map((m) => BANCOS_N[(m.extra && m.extra.banco) || fichaBanco(m.tj).banco] || 'Tu banco'))].join(' y ');
/* Tarjetas de crédito que usas y cuyo banco no avisa cada compra: su gasto falta, no es cero. */
const sinVerCompras = () => misTarjetas().filter((F) => { const f = fichaBanco(F.tj), D = debesBanco(F.tj); return !F.externa && f.tipo === 'credito' && (pagadoSinVer(F.tj) || (f.visto || '') >= iso(sumaDias(hoy(), -45)) && sinCompras(F.tj) && !(D && D.m <= 0 && !(f.pagado && f.pagado.f >= iso(sumaDias(hoy(), -45))))); });
const pagadoSinVer = (tj) => { const d = iso(sumaDias(hoy(), -45)); return suma(E.movs.filter((m) => m.pt && m.tj === tj && m.f >= d)); };
const faltaDetalle = (F) => { const v = F.reduce((a, f) => a + pagadoSinVer(f.tj), 0), L = F.map((f) => nombreTarjetaPt(f.tj)), n = esc(L.length > 1 ? `${L.slice(0, -1).join(', ')} y ${L[L.length - 1]}` : L[0]); return v ? [`Falta el detalle de ${n}`, `Sumé los ${fmt(v)} que ${F.length > 1 ? 'les' : 'le'} pagaste. Sube su estado de cuenta y verás cada compra`] : [`Falta lo que compraste con ${n}`, 'No me avisan cada compra. Sube tu estado de cuenta']; };
function avisoFlujo(k, tj) {
  const L = E.movs.filter((m) => m.cat === 'propias' && m.tipo !== 'deposito' && mesDe(m.f) === k && (!tj || m.tj === tj)), S = L.filter((m) => m.por === 'sin'), F = k === mesDe(iso(hoy())) && !tj ? sinVerCompras() : [];
  const fila = (acc, icono, t, s, x = '') => `<div class="llamado"><button class="toda" data-acc="${acc}" ${x}><span class="ic">${ic(icono)}</span><span><b>${t}</b><span>${s}</span></span></button>${ic('i-der')}</div>`;
  return (F.length ? fila('traerHistorial', 'i-descargar', ...faltaDetalle(F), `data-tj="${esc(F[0].tj)}"`) : '')
    + (L.length ? fila(S.length ? 'verSin' : 'verPropias', 'c-propias', `${fmt(suma(L))} no los sumé`, S.length && !E.aj.sinDestino ? `${esc(deBancos(S))} no dice a quién. Toca si alguno fue gasto` : 'Pagos de tus tarjetas y dinero entre tus cuentas', `data-mes="${k}"`) : '');
}
function hojaSin(k) {
  const L = enviosSin().filter((m) => !k || mesDe(m.f) === k), G = E.aj.sinDestino;
  abrirHoja(`${cabHoja('Envíos sin destino')}<p class="texto-2" style="margin-top:0">${esc(deBancos(L))} avisa que mandaste dinero, pero no a quién. Como tienes otras tarjetas, supuse que fue para ti y no lo sumé. Si uno sí fue gasto, tócalo y ponle categoría.</p>
    <div class="tarjeta plana lisa">${L.slice(0, 40).map((m) => filaMov({ ...m, h: fDia(m.f) })).join('') || vacio('i-check', 'Nada pendiente', '')}</div>
    <button class="btn primario ancho" style="margin-top:14px" data-acc="sinSon" data-v="propias">${G === 'propias' ? 'Listo' : 'Está bien, son para mí'}</button><button class="btn ancho liso" data-acc="sinSon" data-v="gasto">Casi siempre son gastos</button>`);
}
