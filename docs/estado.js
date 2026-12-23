/* Mis Finanzas — leer estados de cuenta (PDF) y listas de movimientos pegadas.
   Todo pasa en el teléfono: el PDF y su contraseña nunca salen de aquí. */
'use strict';

/* ── PDF → renglones con la posición de cada dato ───────────────────────── */
let libPdf = null;
async function abrirPdf(buf, clave) {
  if (!libPdf) {
    libPdf = await import('./vendor/pdf.min.mjs').catch(() => { throw new Error('No pude abrir el lector de PDF. Revisa tu internet e intenta otra vez.'); });
    libPdf.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.mjs';
  }
  const t = libPdf.getDocument({ data: new Uint8Array(buf.slice(0)), password: clave || undefined, isEvalSupported: false, disableFontFace: true, useSystemFonts: false, verbosity: 0 });
  try {
    const d = await t.promise, pags = [];
    for (let i = 1; i <= Math.min(d.numPages, 60); i++) {
      const c = await (await d.getPage(i)).getTextContent();
      pags.push(c.items.filter((x) => x.str && x.str.trim()).map((x) => ({ s: x.str, x: x.transform[4], y: x.transform[5], w: x.width, h: Math.abs(x.transform[3]) || x.height || 8 })));
    }
    return pags;
  } catch (e) {
    if (e && e.name === 'PasswordException') { const x = new Error(clave ? 'Esa contraseña no abre el archivo.' : 'Este archivo pide contraseña.'); x.clave = true; throw x; }
    throw new Error('No pude leer ese PDF. Descárgalo otra vez de tu banco.');
  } finally { t.destroy().catch(() => {}); }
}
/* Cada página dibujada en un lienzo, para leerla como imagen. */
async function pintarPdf(buf, clave, max, usar) {
  const t = libPdf.getDocument({ data: new Uint8Array(buf.slice(0)), password: clave || undefined, isEvalSupported: false, disableFontFace: true, verbosity: 0 });
  try {
    const d = await t.promise, n = Math.min(d.numPages, max), c = document.createElement('canvas');
    for (let i = 1; i <= n; i++) {
      const p = await d.getPage(i), v0 = p.getViewport({ scale: 1 }), v = p.getViewport({ scale: 1900 / v0.width });
      c.width = Math.round(v.width); c.height = Math.round(v.height);
      await p.render({ canvasContext: c.getContext('2d'), viewport: v, background: '#fff' }).promise; await usar(c, n); p.cleanup();
    }
    c.width = c.height = 1;
  } finally { t.destroy().catch(() => {}); }
}
/* Lo que está a la misma altura es un renglón; un hueco grande separa columnas. */
function aRenglones(pags) {
  const R = [];
  for (const todos of pags) {
    // Algunos bancos dibujan el texto dos veces en el mismo lugar (para que se vea en negritas) y usan un guion invisible como signo menos.
    const filas = [], vistos = new Set(), items = todos.map((it) => (/\u00ad/.test(it.s) ? { ...it, s: it.s.replace(/\u00ad/g, '-') } : it)).filter((it) => { const k = `${it.s}|${Math.round(it.x)}|${Math.round(it.y)}`; return !vistos.has(k) && vistos.add(k); });
    for (const it of [...items].sort((a, b) => b.y - a.y || a.x - b.x)) {
      const f = filas.find((z) => Math.abs(z.y - it.y) <= Math.max(2, Math.min(z.h, it.h) * 0.35));
      if (f) f.it.push(it); else filas.push({ y: it.y, h: it.h, it: [it] });
    }
    for (const f of filas) {
      const celdas = [];
      for (const it of f.it.sort((a, b) => a.x - b.x)) {
        const u = celdas[celdas.length - 1], hueco = u ? it.x - u.x2 : 0;
        if (u && hueco < it.h * 1.1) { u.s += (hueco > it.h * 0.12 && !/\s$/.test(u.s) && !/^\s/.test(it.s) ? ' ' : '') + it.s; u.x2 = Math.max(u.x2, it.x + it.w); } else celdas.push({ s: it.s, x: it.x, x2: it.x + it.w });
      }
      R.push(celdas.map((c) => ({ ...c, s: c.s.replace(/[\s\u00a0]+/g, ' ').trim() })).filter((c) => c.s));
    }
  }
  return R;
}

/* ── Renglones → movimientos ────────────────────────────────────────────── */
const MESES_RE = '(?:ene|jan|feb|mar|abr|apr|may|jun|jul|ago|aug|sep|set|oct|nov|dic|dec)[a-z]{0,7}\\.?';
const FECHA_RE = `\\d{1,2}[-/. ](?:de )?(?:${MESES_RE}|\\d{1,2})(?:[-/. ](?:de(?:l)? )?20\\d\\d(?!\\d|[.,]\\d)|[-/.]\\d\\d(?!\\d|[.,]\\d))?|20\\d\\d-\\d\\d-\\d\\d`;
const MONTO_RE = '(?:[-+−–(]\\s*)?(?:mxn?\\s*)?\\$?\\s*(?:[-+−–]\\s*)?(?:\\d{1,3}(?:,\\d{3})+|\\d+)\\.\\d{2}(?!\\d)\\)?(?:\\s*(?:cr|[-+−–])(?![\\w$]))?';
const BANCOS_EC = [['bbva', /bbva|bancomer/g], ['banamex', /banamex/g], ['santander', /santander/g], ['nu', /nu m[eé]xico|nu\.com\.mx/g], ['mercadopago', /mercado ?pago/g], ['plata', /plata ?card|banco plata/g], ['spin', /spin by oxxo|spinbyoxxo/g], ['hsbc', /hsbc/g], ['banorte', /banorte/g], ['scotiabank', /scotiabank/g], ['amex', /american express/g], ['rappi', /rappi ?(?:pay|card)|tarjetas del futuro/g], ['stori', /stori\b/g], ['inbursa', /inbursa/g], ['hey', /hey,? banco/g], ['klar', /klar\b/g], ['invex', /invex/g], ['uala', /ual[aá]\b/g], ['afirme', /afirme/g], ['banregio', /banregio/g], ['liverpool', /liverpool/g], ['azteca', /banco azteca/g], ['bancoppel', /bancoppel/g], ['banbajio', /banco del baj[ií]o|banbaj[ií]o/g], ['multiva', /multiva/g], ['mifel', /mifel/g], ['banjercito', /banj[eé]rcito/g], ['didi', /didi (?:card|finanzas|cuenta)/g], ['revolut', /revolut/g], ['openbank', /openbank/g], ['bienestar', /banco del bienestar/g], ['falabella', /falabella|soriana/g], ['compartamos', /compartamos/g], ['consubanco', /consubanco/g], ['monex', /monex/g], ['intercam', /intercam/g], ['base', /banco base/g], ['vexi', /vexi\b/g], ['cashi', /cashi\b/g], ['cuenca', /cuenca\b/g], ['albo', /\balbo\b/g], ['finsus', /finsus/g], ['sabadell', /sabadell/g], ['vepormas', /ve por m[aá]s/g], ['bancrea', /bancrea/g], ['bansi', /bans[ií]\b/g], ['actinver', /actinver/g], ['kapital', /kapital bank|kptl/g], ['bankaool', /bankaool/g], ['bim', /banco inmobiliario mexicano/g], ['covalto', /covalto/g], ['donde', /dond[eé] banco/g], ['banfeliz', /banfeliz|banco forjadores/g], ['pagatodo', /banco pagatodo/g], ['bineo', /bineo/g], ['klu', /\bklu\b/g], ['nelo', /\bnelo\b/g], ['fondeadora', /fondeadora/g], ['broxel', /broxel/g], ['bitso', /bitso/g], ['crediclub', /crediclub/g], ['cpm', /caja popular mexicana/g], ['fincomun', /fincom[uú]n/g], ['suburbia', /suburbia/g], ['palacio', /palacio de hierro/g], ['coppel', /\bcoppel\b/g], ['sears', /\bsears\b/g], ['sanborns', /sanborns/g]];
const montoDe = (s) => { const t = String(s).replace(/[−–]/g, '-'), n = parseFloat(t.replace(/[^\d.]/g, '')); return { v: Math.round(n * 100) / 100, neg: /-|\(|cr/i.test(t), mas: /\+/.test(t) }; };
/* Fecha con o sin año. Sin año: el más cercano que no pase del fin del periodo. */
function fechaCon(s, fin) {
  s = sinAc(s).replace(/ de(l)? /g, ' ').replace(/\s+/g, ' ');
  const con = aFecha(s.replace(/^(\d{1,2})[ .]([a-z])/, '$1-$2').replace(/([a-z])\.?[ .](\d)/, '$1-$2')); if (con && con >= '2010' && con < '2100') return con;
  const x = s.match(/^(\d{1,2})[-/. ]([a-z]{3}|\d{1,2})/); if (!x) return null;
  const m = MES_N[x[2]] || +x[2], tope = fecha(fin || iso(hoy())); if (!(m >= 1 && m <= 12)) return null;
  for (let a = tope.getFullYear() + 1, i = 0; i < 3; i++, a--) { const f = new Date(a, m - 1, +x[1]); if (f.getMonth() === m - 1 && f <= sumaDias(tope, 5)) return iso(f); }
  return null;
}
const limpiaC = (s) => s.replace(/\b[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}\b/g, ' ').replace(/\b(?:RFC|AUT|REF(?:ERENCIA)?|FOLIO|TARJETA DIGITAL)\b[:.]?\s*[\d*]*/gi, ' ').replace(/[\d*]{7,}/g, ' ').replace(/\b(?:USD|EUR)\s*[\d.,]+.*$/i, ' ').replace(/\s+/g, ' ').replace(/^[\s.;:*-]+|[\s;:*-]+$/g, '').slice(0, 80);
const PAGO_EC = /\bpago\b(?!.{0,20}\b(?:de )?(?:luz|agua|servicio))|su pago|abono.{0,12}(?:spei|transfer)/i;

/* ¿Es un estado de cuenta completo? Trae saldos, totales y letra chica que no son movimientos. */
const esEstadoC = (t) => [/fecha de corte/, /pago minimo/, /limite de credito/, /saldo (?:inicial|anterior)/, /saldo (?:final|total|al corte)/, /estado de cuenta/, /limite de pago/, /periodo:? *\d/, /comisiones/].filter((r) => r.test(t)).length >= 3;
const NO_MOV = /^(?:saldos? (?:inicial|final|anterior|total|al\b|actual|del?\b|promedio|pendiente|deudor|cargos|disponible|a favor|insoluto|revolvente|minimo)|saldo\W*$|sub ?total|totale?s?(?:\W*$| (?:de|del|a|cargos|abonos|importe|general|compras|retiros|depositos|pagar|mxn)\b)|pago (?:minimo|para no)|intereses (?:a pagar|de saldo)|limite de\b|(?:de )?iva\b|impuesto al valor|comisiones cobradas|compras(?: a meses)?$|pagos a tu tarjeta en|abonos y devoluciones|resumen\b|tipo de cambio|cambio \(|tasa (?:de|anual|ordinaria)|cat\W*(?:\d|$|promedio)|credito disponible|\$)/;

/* ── Tarjeta con saldo de entrada y de salida ──────────────────────────────
   Se suma TODO lo que el banco lista entre un saldo y otro (compras, pagos, mensualidades, ajustes) y debe dar al centavo.
   Después se separa qué es gasto de verdad. Sirve para cualquier banco; Nu usa este diseño desde 2021. */
const GIRO_NU = /^(?:supermercados?|restaurantes?|transporte|servicios?|salud|ropa|otros|hogar|casa|ocio|entretenimiento|educaci[oó]n|electr[oó]nicos|viajes?|mascotas|belleza|ajuste)\s+(?=\S{2})/i;
const TABLA_MESES = (bajo) => bajo.some((l) => /^(?:saldo|compras|cargos)[a-z ]* a meses (?:con|sin)/.test(l));
function leerSaldos(lin, base, PR, sigue) {
  const bajo = lin.map(sinAc), $ = '([-+−–]?\\s*\\$\\s*[-−–]?\\s*[\\d,]+\\.\\d{2})', DIA = base.banco === 'nu' ? '(\\d{1,2} (?:ene|feb|mar|abr|may|jun|jul|ago|sep|oct|nov|dic)[a-z]*\\.?(?: 20\\d\\d)?)' : `(${FECHA_RE})(?:\\s+(?:${FECHA_RE})(?=\\s))?`;
  const uno = (re, ult) => { const m = bajo.map((l) => l.match(re)).filter(Boolean); if (!m.length) return null; const z = montoDe(m[ult ? m.length - 1 : 0][1]); return z.neg ? -z.v : z.v; };
  const nu = base.banco === 'nu', ini = uno(new RegExp(`saldo (?:inicial del periodo|al corte del periodo anterior)[^$]*?${$}`)), fin = uno(new RegExp(`saldo final del periodo[^$]*?${$}`), 1), total = fin == null ? uno(new RegExp(`saldo total del periodo[^$]*?${$}`), 1) : fin;
  const mSuelto = new RegExp(`^${$}$`), mReg = new RegExp(`^${DIA}\\s+(.+?)\\s*${$}$`, 'i'), mDia = new RegExp(`^${DIA}(?:\\s+(.+))?$`, 'i'), mMsi = new RegExp(`^${DIA}\\s+(.+?)\\s*${$}(?=.*\\$)(?:\\s.*?)?\\s(\\d{1,2})\\s*(?:\\/|de)\\s*(\\d{1,2})\\b`, 'i'); // tabla de meses: total, tasa, «2/6», mensualidad y lo que falta, en cualquier orden
  const movs = [], meses = []; let esp = null, cerro = false; // después del saldo final sólo quedan las compras a meses y la letra chica
  for (let i = 0; i < lin.length; i++) {
    const l = lin[i].replace(/\s+/g, ' ').trim(); let x;
    if ((x = l.match(mMsi))) { esp = null; meses.push({ f: fechaCon(x[1], base.fin), c: x[2].trim(), v: montoDe(x[3]).v, k: +x[4], n: +x[5], q: [...l.matchAll(/\$\s*([\d,]+\.\d{2})/g)].slice(1).map((z) => montoDe(z[1]).v), int: /(?:^|\s)(?!0+(?:\.0+)? ?%)\d+(?:\.\d+)? ?%/.test(l) }); continue; }
    if (movs.length && !sigue && /^(?:nuevo saldo|saldo (?:final|al corte|actual|total del periodo))\b/.test(sinAc(l))) cerro = true;
    if (cerro) { esp = null; continue; }
    if ((x = l.match(mReg)) && !/\$|\d%/.test(x[2])) { esp = null; movs.push({ f: fechaCon(x[1], base.fin), c: x[2].trim(), z: montoDe(x[3]) }); continue; }
    // El concepto pasó al siguiente renglón: el monto llega solo o con lo que faltaba.
    if ((x = l.match(mDia)) && !/\$|\bal\b| - \d/.test(x[2] || '')) { esp = { f: fechaCon(x[1], base.fin), c: x[2] || '', k: 0 }; continue; }
    if (!esp) continue;
    if ((x = l.match(mSuelto)) || (x = l.match(new RegExp(`^([^$]+?)\\s*${$}$`)))) {
      const c = `${esp.c} ${x[2] ? x[1] : ''}`.trim(), z = montoDe(x[2] || x[1]); if (c && !NO_MOV.test(sinAc(x[2] ? x[1] : c))) movs.push({ f: esp.f, c, z }); esp = null;
    } else if (++esp.k > 2 || /\$/.test(l)) esp = null; else esp.c = `${esp.c} ${l}`.trim();
  }
  const M = movs.filter((m) => m.f && m.z.v && !(base.ini && fueraDe(m.f, base)) && !NO_MOV.test(sinAc(m.c)) && !/limite de credito/.test(sinAc(m.c)));
  for (const m of M) m.v = m.z.neg ? m.z.v : -m.z.v;
  const de = (i, f) => redondo(i - M.reduce((a, m) => a + m.v, 0) - f); let par = ini != null && total != null ? [ini, total] : null;
  if (!par) for (const i of PR.ini) for (const f of PR.fin) if (!par && Math.abs(de(i, f)) < 0.015) par = [i, f];
  const dif = () => (par ? de(par[0], par[1]) : NaN);
  // Una devolución sin signo: el saldo del banco dice si suma o resta.
  if (par) for (const m of M) if (m.v < 0 && /devolucion|reembolso|bonificacion|reversion/.test(sinAc(m.c)) && Math.abs(dif() - 2 * m.z.v) < 0.1) { m.v = m.z.v; break; }
  // Hay intereses que el banco cobra sin poner su renglón. Entonces se compara cada concepto con su resumen: compras, retiros, pagos y devoluciones.
  let oculto = 0; const porConcepto = () => {
    const res = (n) => uno(new RegExp(`^(?:total (?:de )?)?(?:${n})[ :]*${$}$`)), C = res('compras(?: del periodo)?'), Rt = res('(?:retiros|disposiciones) de efectivo') || 0, Pg = res('(?:tus )?pagos(?: a tu tarjeta)?(?: (?:en el|del) periodo)?'), Ab = res('(?:abonos|bonificaciones) y devoluciones'), extra = ['intereses[a-z ]*', 'iva[a-z ]*', 'comisiones[a-z ]*'].reduce((a, n) => a + bajo.map((l) => l.match(new RegExp(`^${n}[ :]*${$}$`))).filter(Boolean).reduce((x, m) => x + montoDe(m[1]).v, 0), 0);
    if (C == null || Pg == null || Ab == null || !par) return false;
    let c = 0, p = 0, a = 0; for (const m of M) { const t = sinAc(m.c); if (m.v > 0) { if (PAGO_EC.test(t) || /gracias/.test(t)) p += m.v; else a += m.v; } else if (!/plan de pagos|\d ?\/ ?\d{1,2}$|^(?:ajuste )?(?:ajuste de (?:intereses|impuestos)|intereses|iva|comision)/.test(t)) c -= m.v; }
    const g = -dif(), ok = (x, y) => Math.abs(Math.abs(x) - Math.abs(y)) < 0.055; if (!ok(redondo(c), C + Rt) || !ok(p, Pg) || !ok(a, Ab) || g < 0 || g > extra + 0.1) return false; // lo que falta por explicar tiene que caber en los intereses que sí imprime
    oculto = redondo(g); return true;
  };
  // La tabla de meses no entra en los saldos: se comprueba sola, mensualidad × pagos = total.
  const hayTabla = meses.length || TABLA_MESES(bajo); let floja = meses.some((q) => q.n > 1 && q.q.length && !/plan de pagos|disposicion/.test(sinAc(q.c)) && !q.q.some((v) => Math.abs(v * q.n - q.v) <= q.n * 0.01 + 0.02 || (q.int && v * q.n > q.v && v < q.v)));
  const filas = []; let pagos = 0, plan = 0; const nom = (c) => limpiaC((nu ? c.replace(GIRO_NU, '') : c).replace(/\s*-?\s*\d{1,2}\s*\/\s*\d{1,2}$/, '')), letras = (c) => sinAc(c).replace(/[^a-z0-9]/g, ''), misma = (a, b) => { const x = letras(nom(a.split(/\.{3}|…/)[0])).slice(0, 9), y = letras(nom(b.split(/\.{3}|…/)[0])).slice(0, 9), n = Math.min(x.length, y.length); return n > 2 && (x === y || ((/\.{3}|…/.test(a + b)) && x.slice(0, n) === y.slice(0, n))); }; // la tabla de meses recorta los nombres
  for (const m of M) {
    const t = sinAc(m.c);
    if (/plan de pagos/.test(t)) { plan++; continue; } // la compra ya se contó cuando la hiciste; pasarla a pagos fijos no es otro gasto
    if (m.v > 0 && (PAGO_EC.test(t) || /gracias/.test(t))) { pagos++; continue; }
    const nm = t.match(/(\d{1,2}) ?(?:\/|de) ?(\d{1,2})$/); if (nm && +nm[2] > 1 && meses.some((q) => misma(q.c, m.c) || (q.k === +nm[1] && q.n === +nm[2] && q.q.some((v) => igual(v, m.z.v))))) continue; // mensualidad: entra la compra completa, repartida
    if (nm && +nm[2] > 1 && +nm[1] <= +nm[2] && m.v < 0 && hayTabla) floja = true; // mensualidad sin su compra en la tabla: algo no se leyó
    filas.push({ f: m.f, h: '', m: m.z.v, tipo: m.v > 0 ? 'deposito' : 'compra', c: nom(m.c) || (m.v > 0 ? 'DEVOLUCIÓN' : ''), tj: base.tj });
  }
  for (const q of meses) if (q.f && q.v && q.n > 1 && !/plan de pagos|disposicion/.test(sinAc(q.c))) filas.push({ f: q.f, h: '', m: q.v, tipo: 'compra', c: nom(q.c), tj: base.tj, msi: q.n });
  const bien = par ? Math.abs(dif()) <= (nu ? 0.1 : 0.015) || porConcepto() : null; if (oculto) filas.push({ f: base.fin, h: '', m: oculto, tipo: 'compra', c: 'Intereses e IVA', tj: base.tj });
  const cargos = redondo(M.reduce((a, m) => a + (m.v < 0 ? -m.v : 0), 0));
  return { ...base, filas, pagos, plan, suelto: false, estado: true, credito: true, cuadra: bien && floja ? null : bien, leido: cargos, dice: total || 0, saldos: par || [] };
}

function leerEstado(R0, archivo = '') {
  const R = alinea(R0);
  const lin = R.map((c) => c.map((x) => x.s).join('  ')), bajo = lin.map(sinAc), todo = bajo.join(' '), F = `(${FECHA_RE})`;
  const credito = /tarjeta de credito|pago para no generar intereses|limite de credito|compras y cargos diferidos/.test(todo) && !/detalle de movimientos realizados|saldo promedio diario/.test(todo.replace(/tarjeta de credito.*?saldo promedio/, ''));
  // El banco se busca fuera de los movimientos: «MERCADO PAGO» puede ser un comercio. Lo que sale arriba pesa más.
  const letra = bajo.filter((l) => !new RegExp(`^${F}`).test(l) && !/\d\.\d\d(?!\d)|\b(?:spei|clabe|transfer)/.test(l)), dondeB = `${letra.join(' ')} ${sinAc(archivo)} ${`${letra.slice(0, 8).join(' ')} `.repeat(3)}`;
  const banco = BANCOS_EC.map(([k, re]) => [(dondeB.match(re) || []).length, k]).sort((a, b) => b[0] - a[0])[0];
  const per = periodoDe(bajo, archivo), { ini, fin, cor } = per, impreso = fin && todo.includes(' al ') ? bajo.find((l) => new RegExp(`${FECHA_RE}\\s*(?:al|-|/)\\s*${FECHA_RE}`).test(l)) : null;
  const tarjetaEn = (s) => { const x = s.match(/(?:tarjeta|cuenta|contrato|titular|adicional|digital)[^\d*x•]{0,40}((?:[\dx*•]{4}[ -]?){3}\d{3,4}|[x*•.]{2,14} ?\d{3,4}|\d{10,18})(?!\d)/); return x ? x[1].replace(/\D/g, '').slice(-4) : ''; };
  let tj = ''; for (const s of bajo) if ((tj = /clabe/.test(s) ? '' : tarjetaEn(s))) break;
  // El límite va junto a su rótulo o solo en el renglón de abajo; nunca el primer número que aparezca.
  let lim = null; for (let i = 0; i < bajo.length && !lim; i++) lim = bajo[i].match(/limite de credito[: ]*(?:\$\s*([\d,]+(?:\.\d\d)?)|([\d,]+\.\d\d))(?![\d%])/) || null;
  if (!lim) for (let i = 0; i < R.length && !lim; i++) { const c = R[i].find((z) => /^limite de credito:?$/.test(sinAc(z.s))); if (c) for (const f of R.slice(i + 1, i + 4)) { const z = f.find((q) => Math.abs(q.x - c.x) < 25 && /^\$?\s*[\d,]+(?:\.\d\d)?$/.test(q.s) && /[$.]/.test(q.s)); if (z) { lim = z.s.match(/([\d,]+(?:\.\d\d)?)/); break; } } }
  const pag = todo.match(new RegExp(`fecha limite de pago:?\\d?\\s*(?:[a-z]+,? )?${F}`));

  const estado = esEstadoC(todo), comun = { banco: banco[0] ? banco[1] : '', tj, ini, fin, corte: cor ? +cor.slice(8) : 0, limite: lim ? montoDe(lim[1] || lim[2]).v : 0, aPagar: 0 };
  const pres = leerPrestamo(R, bajo, todo, per, comun.banco, archivo); if (pres) return { filas: [], pagos: 0, suelto: false, estado: true, banco: comun.banco, tj: '', credito: false, ini, fin, corte: 0, limite: 0, aPagar: 0, cuadra: null, leido: 0, dice: 0, prestamo: pres };
  const conSaldos = (sigue) => leerSaldos(lin.map((l) => l.replace(/\s+/g, ' ')), { ...comun, corte: comun.corte || (fin ? +fin.slice(8) : 0), aPagar: pag && fin ? Math.max(0, difDias(fecha(fin), fecha(fechaCon(pag[1], iso(sumaDias(fecha(fin), 45))) || fin))) : 0 }, pruebasDe(R), sigue);
  if (banco[0] && banco[1] === 'nu' && /saldo (?:inicial del periodo|al corte del periodo anterior)/.test(todo) && /saldo (?:final|total) del periodo/.test(todo) && !/compras regulares/.test(todo)) { const n = conSaldos(); if (n.filas.length || n.pagos) return n; }

  const mFecha = new RegExp(`^${F}\\s*(.*)$`), mSolo = new RegExp(`^${MONTO_RE}$`), mFin = new RegExp(`(?:^|\\s)(${MONTO_RE})$`), signo = /^[-+−–]$/;
  const pasada = (estricta, abierta) => {
    let sec = null, cols = null, act = null, tar = tj, saldo = null, espera = false; const movs = [], tot = { cargos: [], abonos: [] };
    const cierra = () => {
      const a = act; act = null; if (!a || !a.n.length) return;
      const c = limpiaC(a.c.join(' ')) || limpiaC(a.extra.join(' '));
      const generico = /^(?:pago|spei|transf|traspaso|deposito|retiro|cargo|compra)\b/i.test(c) && a.extra.length;
      const nom = generico ? limpiaC(`${c} ${a.extra.slice(0, 2).join(' ')}`) : c;
      if (a.sec === 'msi') { const q = a.t.replace(new RegExp(`^(?:${FECHA_RE}\\s*)+`), '').match(/\b(\d{1,2})\s*(?:de|\/)\s*(\d{1,2})\b(?!\s*[-/]\s*\d)/); let fm = a.f; if (q && per.fin && !/20\d\d|[-/.]\d\d\b/.test((a.t.match(new RegExp(`^${FECHA_RE}`)) || [''])[0].slice(4))) { const meta = mesMas(mesDe(per.fin), 1 - q[1]); for (let k = 0; k < 4; k++) { const g = mesMas(mesDe(a.f), -12 * k); if (Math.abs(difDias(fecha(`${g}-01`), fecha(`${meta}-01`))) < 100) { fm = `${g}${a.f.slice(7)}`; break; } } } // sin año: lo dice cuántos pagos van
        movs.push({ f: fm, c: nom.replace(/\s*\d{1,2}\s*(?:de|\/)\s*\d{1,2}$/i, ''), v: -a.n[0].v, tj: a.tj, msi: q && +q[2] > 1 && +q[2] <= 60 ? +q[2] : 0, q: a.n.map((z) => z.v), int: /(?:^|\s)(?!0+(?:\.0+)? ?%)\d+(?:\.\d+)? ?%/.test(a.t) }); return; }
      let m = a.n[0], v;
      if (cols && a.n.length) {
        // Cuenta de débito: qué columna es, y el saldo lo confirma.
        const cerca = (z) => Object.entries(cols).map(([k, p]) => [Math.min(Math.abs(p.x2 - z.x2), Math.abs((p.x + p.x2) / 2 - (z.x + z.x2) / 2)), k]).sort((p, q) => p[0] - q[0])[0][1];
        const de = a.n.map((z) => ({ ...z, k: cerca(z) })), sal = de.length > 1 && (cols.saldo ? de.filter((z) => z.k === 'saldo').pop() || de[de.length - 1] : null);
        m = de.find((z) => z !== sal && z.v > 0) || de[0]; let k = m.k === 'saldo' ? '' : m.k;
        if (sal && saldo != null) { const x = Math.abs(saldo - m.v - sal.v) < 0.011, y = Math.abs(saldo + m.v - sal.v) < 0.011; if (x !== y) k = x ? 'cargo' : 'abono'; }
        if (!k) k = /deposito|abono|recibid|nomina|devolucion|intereses ganados/.test(sinAc(nom)) ? 'abono' : 'cargo';
        v = k === 'abono' ? m.v : -m.v; saldo = sal ? sal.v : saldo == null ? null : redondo(saldo + v);
      } else {
        const abono = m.neg || (!m.mas && /\b(?:abono|bonificacion|devolucion|reembolso|gracias|recibid|deposito)/.test(sinAc(nom)));
        v = credito ? (abono ? m.v : -m.v) : m.neg ? -m.v : m.mas || /deposito|abono|recibid|nomina/.test(sinAc(nom)) ? m.v : -m.v;
      }
      if (v) movs.push({ f: a.f, c: nom, v, tj: a.tj, msi: 0 });
    };
    for (let i = 0; i < R.length; i++) {
      const s = bajo[i], celdas = R[i];
      const cab = celdas.map((c) => sinAc(c.s));
      if (/meses sin intereses|meses con intereses/.test(s) && /diferid|compras a meses|compras y cargos/.test(s)) { cierra(); sec = 'msi'; cols = null; espera = false; const t = tarjetaEn(s); if (t) tar = t; continue; }
      if (/regulares|no a meses|desglose de movimientos|detalle de (?:movimientos|operaciones|compras)|movimientos del periodo|tus movimientos|movimientos de (?:la )?(?:tarjeta|cuenta)/.test(s) && !/\d\.\d\d/.test(s) && !/cuanto pagarias/.test(s)) { cierra(); sec = 'reg'; espera = false; const t = tarjetaEn(s); if (t) tar = t; continue; }
      const quien = (k) => cab.findIndex((c) => k.test(c) && c.length < 26);
      const ca = quien(/^(?:cargos?|retiros?|salidas?)\b/), ab = quien(/^(?:abonos?|depositos?|entradas?)\b/);
      if (ca >= 0 && ab >= 0 && !/\d\.\d\d/.test(s)) { cierra(); sec = sec || 'reg'; cols = { cargo: celdas[ca], abono: celdas[ab] }; const sa = quien(/^saldo\b/); if (sa >= 0) cols.saldo = celdas[sa]; else if (cab.some((c) => /^operacion$|^liquidacion$/.test(c))) cols.saldo = celdas[cab.findIndex((c) => /^operacion$|^liquidacion$/.test(c))]; continue; }
      const T = [...s.matchAll(new RegExp(`total (?:de |importe |de importe )?(cargos|retiros|abonos|depositos)[^\\d$+-]{0,25}(${MONTO_RE})`, 'g'))];
      if (T.length) { cierra(); if (!abierta && movs.length) espera = true; for (const t of T) tot[/car|ret/.test(t[1]) ? 'cargos' : 'abonos'].push(montoDe(t[2]).v); continue; }
      const sa0 = s.match(new RegExp(`saldo (?:anterior|inicial)[^\\d$-]{0,30}(${MONTO_RE})`)); if (sa0) { cierra(); saldo = montoDe(sa0[1]).v; continue; }
      if (/^(?:saldo final|notas? aclaratoria|atencion de quejas|programas? de|puntos\b|recompensas|cargos? (?:objetados|no reconocidos)|aclaraciones|saldo sobre el que|distribucion de|glosario|mensajes? importante|sello digital|cadena original|pagina \d|hoja \d)/.test(s)) { cierra(); if (!/^(?:pagina|hoja)/.test(s)) sec = null; continue; }
      const te = celdas.length < 4 && !/\d\.\d\d/.test(s) && /^(?:tarjeta|titular|adicional|numero de)/.test(s) ? tarjetaEn(s) : ''; if (te) { cierra(); tar = te; espera = false; continue; }

      let x = lin[i].match(new RegExp(mFecha.source, 'i'));
      if (x) {
        const f = fechaCon(x[1], fin);
        if (f && (sec || !estricta) && !espera && !(impreso && s === impreso)) {
          const y = x[2].match(new RegExp(mFecha.source, 'i')), dos = y && fechaCon(y[1], fin);
          // Fecha sola tras otra fecha sola: es la fecha de cargo del mismo movimiento.
          if (act && !act.n.length && !act.c.length && !x[2]) continue;
          cierra(); act = { f, sec: sec || 'reg', tj: tar, c: [], extra: [], n: [], t: s };
          const resto = dos ? y[2] : x[2], salta = lin[i].length - resto.length; let pos = 0, sg = '';
          for (const c of celdas) {
            const a = pos; pos += c.s.length + 2; if (pos <= salta) continue;
            let t = c.s.slice(Math.max(0, salta - a)).trim(); if (!t) continue;
            if (signo.test(t)) { sg = t; continue; }
            if (mSolo.test(t.toLowerCase())) { act.n.push({ ...montoDe(sg + t), x: c.x, x2: c.x2 }); sg = ''; continue; }
            let q; const fin2 = [];
            while ((q = t.match(new RegExp(mFin.source, 'i')))) { fin2.unshift({ ...montoDe(q[1]), x: c.x2 - 1, x2: c.x2 }); t = t.slice(0, q.index).trim(); }
            act.n.push(...fin2); if (t && (!act.n.length || fin2.length)) act.c.push(t);
          }
          continue;
        }
      }
      if (!act) continue;
      // Renglones que siguen: nombre partido, signo o monto aparte.
      let sg = act.sg || ''; act.sg = '';
      for (const c of celdas) {
        const t = c.s;
        if (signo.test(t)) { sg = t; continue; }
        if (mSolo.test(t.toLowerCase())) { if (!act.n.length || cols || act.sec === 'msi') act.n.push({ ...montoDe(sg + t), x: c.x, x2: c.x2 }); sg = ''; } else if (/[a-z]{2}/i.test(t)) { if (act.n.length || act.c.length) act.extra.push(t); else act.c.push(t); act.t += ` ${sinAc(t)}`; }
      }
      act.sg = sg; if (act.extra.length > 6) cierra();
    }
    cierra(); return { movs, tot };
  };
  const hoyS = iso(hoy()), PR = pruebasDe(R), clv = (c) => sinAc(limpiaC(c).replace(/^\d{1,2} de \d{1,2} |\s*-?\s*\d{1,2}\s*\/\s*\d{1,2}$/g, '')).replace(/[^a-z0-9]/g, '').slice(0, 9);
  /* Lo leído → tus movimientos, sin contar dos veces lo que el banco repite. */
  const arma = (P, suelto) => {
    let ca = 0, ab = 0, pagos = 0, fuera = 0; const filas = [], M = P.movs.filter((m) => m.f && Math.abs(m.v) < 1e8), meses = M.filter((m) => m.msi), conv = [], todosFuera = M.every((m) => m.msi || fueraDe(m.f, per));
    for (const m of M) {
      const t = sinAc(m.c); if (m.f > hoyS) { fuera++; continue; } if (NO_MOV.test(t) || (estado && suelto && /s\.? ?a\.? de c\.? ?v/.test(t))) continue;
      if (!m.msi) { if (fueraDe(m.f, per) && !todosFuera) continue; if (m.v < 0) ca += -m.v; else ab += m.v; if (todosFuera) fuera++; }
      if (credito && m.v > 0 && PAGO_EC.test(m.c)) { pagos++; continue; }
      // «Tu compra pasó a meses»: el banco la abona completa y la vuelve a cobrar por partes. La compra ya está en la tabla de meses.
      if (credito && !m.msi && /(?:\b(?:a|para) (?:\d+ )?meses|n?msi\b|diferid|trasp\.? a prom|financ\w*\.? compras)/.test(t) && (m.v > 0 || /^alta |trasp/.test(t))) { if (m.v > 0) conv.push(m.v); continue; }
      if (!m.msi && meses.length && /^\d{1,2} de \d{1,2} |\d\s*\/\s*\d{1,2}$/.test(t) && meses.some((q) => clv(q.c) === clv(m.c))) continue;
      const tipo = m.v > 0 ? 'deposito' : /retiro.*(?:cajero|atm|efectivo)|disposicion|^retiro/.test(t) ? 'retiro' : !credito && /transfer|spei|traspaso|orden de pago|pago interbancario|cuenta de tercero/.test(t) ? 'transferencia' : 'compra';
      filas.push({ f: m.f, h: '', m: Math.abs(m.v), tipo, c: m.c || (tipo === 'deposito' ? 'DEPÓSITO' : ''), tj: m.tj || '', ...(m.msi ? { msi: m.msi } : {}) });
    }
    for (const v of conv) if (meses.some((q) => igual(-q.v, v))) { const i = filas.findIndex((x) => !x.msi && x.tipo === 'compra' && igual(x.m, v)); if (i >= 0) filas.splice(i, 1); }
    ca = redondo(ca); ab = redondo(ab); let cuadra = cuadraCon(ca, ab, PR, true, false);
    // Un abono sin signo se leyó como compra: si con uno solo se corrige la cuenta, ése era.
    if (cuadra === false && credito) { const D = filas.filter((x) => x.tipo === 'compra' && !x.msi && /devolucion|reembolso|bonificacion|reversion|cancelacion|abono/.test(sinAc(x.c)) && cuadraCon(redondo(ca - x.m), redondo(ab + x.m), PR, true, false)); if (D.length === 1) { D[0].tipo = 'deposito'; cuadra = true; } }
    // Las compras a meses se comprueban aparte: cada una con su mensualidad y todas con el total del resumen.
    if (cuadra && meses.length) { const Q = meses.map((m) => (m.q || []).slice(1)), sum = (i) => redondo(Q.reduce((a, q) => a + (q[i] || 0), 0)), dice = (PR.mes.some((v) => v > 0) ? PR.mes : PR.pen).filter((v) => v > 0); if ((dice.length && ![0, 1, 2, 3].some((i) => dice.some((v) => igual(sum(i), v)))) || meses.some((m) => m.q.length > 2 && !m.q.slice(1).some((c) => Math.abs(c * m.msi - m.q[0]) <= m.msi * 0.01 + 0.02 || (m.int && c * m.msi > m.q[0])))) cuadra = null; }
    if (cuadra && !meses.length && PR.mes.some((v) => v > 0) && !filas.some((x) => /\d (?:de|\/) ?\d/.test(x.c))) cuadra = null;
    // Una mensualidad suelta («3/6») cuando el banco sí trae tabla de meses: su compra no se leyó.
    if (cuadra && credito && TABLA_MESES(bajo) && filas.some((x) => { const q = !x.msi && x.tipo !== 'deposito' && x.c.match(/(\d{1,2}) ?(?:\/|de) ?(\d{1,2})$/i); return q && +q[2] > 1 && +q[2] !== 11 && +q[1] <= +q[2]; })) cuadra = null;
    if (cuadra && (fuera || per.duda)) cuadra = null;
    return { filas, pagos, suelto, cuadra, ca, ab, fuera };
  };
  let mejor = null; const prueba = (y) => { if (y && (y.filas.length || y.pagos) && (!mejor || (y.cuadra && !mejor.cuadra))) mejor = y; return mejor && mejor.cuadra; };
  const deCredito = () => { for (const [e, a] of [[true, false], [true, true], [false, false], [false, true]]) if (prueba(arma(pasada(e, a), !e))) return true; return false; };
  const deCuenta = () => { const y = cuentaDe(R, per, PR, tj); return prueba(y && { ...y, pagos: 0, suelto: false, cuenta: true }); };
  if (credito) { if (!deCredito() && estado) { const m = mejor; if (!deCuenta()) mejor = m; } } else if (!deCuenta()) { const m = mejor; if (!deCredito()) mejor = m || mejor; }
  // Mensualidades, ajustes y compras en la misma lista: se prueba sumando todo entre los dos saldos.
  if (credito && estado && !per.duda && !(mejor && mejor.cuadra)) for (const s of [false, true]) { const n = conSaldos(s); if (n.cuadra && (n.filas.length || n.pagos)) return n; }
  const y = mejor || { filas: [], pagos: 0, suelto: true, cuadra: null, ca: 0, ab: 0 }, esCred = credito && !y.cuenta;
  return { filas: y.filas, pagos: y.pagos, suelto: y.suelto, estado, banco: comun.banco, tj, credito: esCred, ini, fin, duda: per.duda, corte: esCred ? comun.corte : 0, limite: esCred ? comun.limite : 0, aPagar: pag && fin ? difDias(fecha(fin), fecha(fechaCon(pag[1], iso(sumaDias(fecha(fin), 45))) || fin)) : 0,
    cuadra: y.cuadra, leido: y.ca, dice: PR.car.length ? Math.max(...PR.car) : 0, saldos: esCred && y.cuadra ? [PR.ini, PR.fin] : [] };
}

/* ── Lista copiada de la app del banco (o el texto de una captura) ──────── */
function leerLista(texto) {
  const T = [], hoyD = hoy(), F = new RegExp(`^(?:lun|mar|mie|jue|vie|sab|dom)?[a-z]*\\.?,? ?(${FECHA_RE})(?:[ ,·•-]*(?:a las )?\\d{1,2}:\\d{2}.*)?$`), M = new RegExp(`^(.*?)\\s*(${MONTO_RE.replace('(?!\\d)', '')})(?:\\s*(?:mxn?|m\\.?n\\.?))?$`, 'i');
  for (let l of texto.split(/\r?\n/)) {
    l = l.replace(/[\s\u00a0]+/g, ' ').trim(); if (!l) continue;
    const s = sinAc(l), r = s.match(/^(hoy|ayer)\b/), f = r ? iso(sumaDias(hoyD, r[1] === 'hoy' ? 0 : -1)) : (s.match(F) ? fechaCon(s.match(F)[1]) : null);
    if (f && !/\.\d\d$/.test(l)) { T.push({ t: 'f', v: f }); continue; }
    let x = l.match(new RegExp(`^(${FECHA_RE})\\s+(.+)$`, 'i')), resto = l;
    if (x && fechaCon(x[1])) { T.push({ t: 'f', v: fechaCon(x[1]), junto: true }); resto = x[2]; }
    const m = resto.match(M);
    if (m && (/[$.]/.test(m[2]))) { if (m[1] && /[a-z]{2}/i.test(m[1])) T.push({ t: 'c', v: m[1] }); const z = montoDe(m[2]); T.push({ t: 'm', v: z.neg ? -z.v : z.v, mas: z.mas }); continue; }
    if (/[a-z]{2}/i.test(resto) && !/^(?:movimientos|ver (?:todos|mas)|saldo|pendiente|aprobad|en proceso|tarjeta (?:digital|fisica)|compra$|buscar|filtr|mxn?$|\d{1,2}:\d{2})/.test(sinAc(resto))) T.push({ t: 'c', v: resto });
  }
  const n = (t) => T.filter((x) => x.t === t).length;
  if (n('m') < 2 || !n('f')) return [];
  // ¿La fecha encabeza el día o viene después de cada monto?
  let tras = 0; T.forEach((x, i) => { if (x.t === 'm' && T[i + 1] && T[i + 1].t === 'f' && !T[i + 1].junto) tras++; });
  const despues = tras >= n('m') * 0.8 && T.find((x) => x.t !== 'c').t === 'm', out = []; let f = null, c = [];
  T.forEach((x, i) => {
    if (x.t === 'f') { f = x.v; if (despues) c = []; } else if (x.t === 'c') c.push(x.v); else {
      const cual = despues ? T[i + 1] && T[i + 1].t === 'f' ? T[i + 1].v : f : f;
      if (cual && c.length) out.push([cual, limpiaC(c[0]), `${x.v < 0 ? '-' : x.mas ? '+' : ''}${Math.abs(x.v).toFixed(2)}`]); c = [];
    }
  });
  return out;
}
