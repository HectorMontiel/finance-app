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
  for (const items of pags) {
    const filas = [];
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
const FECHA_RE = `\\d{1,2}[-/. ](?:de )?(?:${MESES_RE}|\\d{1,2})(?:[-/. ](?:de(?:l)? )?(?:20\\d\\d|\\d\\d)(?!\\d|[.,]\\d))?|20\\d\\d-\\d\\d-\\d\\d`;
const MONTO_RE = '(?:[-+−–(]\\s*)?(?:mxn?\\s*)?\\$?\\s*(?:[-+−–]\\s*)?(?:\\d{1,3}(?:,\\d{3})+|\\d+)\\.\\d{2}(?!\\d)\\)?(?:\\s*(?:cr|[-+−–])(?![\\w$]))?';
const BANCOS_EC = [['bbva', /bbva|bancomer/g], ['banamex', /banamex/g], ['santander', /santander/g], ['nu', /nu m[eé]xico|nu\.com\.mx/g], ['mercadopago', /mercado ?pago/g], ['plata', /plata ?card|banco plata/g], ['spin', /spin by oxxo|spinbyoxxo/g], ['hsbc', /hsbc/g], ['banorte', /banorte/g], ['scotiabank', /scotiabank/g], ['amex', /american express/g], ['rappi', /rappi ?(?:pay|card)|tarjetas del futuro/g], ['stori', /stori\b/g], ['inbursa', /inbursa/g], ['hey', /hey,? banco/g], ['klar', /klar\b/g], ['invex', /invex/g], ['uala', /ual[aá]\b/g], ['afirme', /afirme/g], ['banregio', /banregio/g], ['liverpool', /liverpool/g]];
const montoDe = (s) => { const t = String(s).replace(/[−–]/g, '-'), n = parseFloat(t.replace(/[^\d.]/g, '')); return { v: Math.round(n * 100) / 100, neg: /-|\(|cr/i.test(t), mas: /\+/.test(t) }; };
/* Fecha con o sin año. Sin año: el más cercano que no pase del fin del periodo. */
function fechaCon(s, fin) {
  s = sinAc(s).replace(/ de(l)? /g, ' ').replace(/\s+/g, ' ');
  const con = aFecha(s.replace(/^(\d{1,2})[ .]([a-z])/, '$1-$2').replace(/([a-z])\.?[ .](\d)/, '$1-$2')); if (con) return con;
  const x = s.match(/^(\d{1,2})[-/. ]([a-z]{3}|\d{1,2})/); if (!x) return null;
  const m = MES_N[x[2]] || +x[2], tope = fecha(fin || iso(hoy())); if (!(m >= 1 && m <= 12)) return null;
  for (let a = tope.getFullYear() + 1, i = 0; i < 3; i++, a--) { const f = new Date(a, m - 1, +x[1]); if (f.getMonth() === m - 1 && f <= sumaDias(tope, 5)) return iso(f); }
  return null;
}
const limpiaC = (s) => s.replace(/\b[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}\b/g, ' ').replace(/\b(?:RFC|AUT|REF(?:ERENCIA)?|FOLIO|TARJETA DIGITAL)\b[:.]?\s*[\d*]*/gi, ' ').replace(/[\d*]{7,}/g, ' ').replace(/\b(?:USD|EUR)\s*[\d.,]+.*$/i, ' ').replace(/\s+/g, ' ').replace(/^[\s.;:*-]+|[\s;:*-]+$/g, '').slice(0, 80);
const PAGO_EC = /\bpago\b(?!.{0,20}\b(?:de )?(?:luz|agua|servicio))|su pago|abono.{0,12}(?:spei|transfer)/i;

/* ¿Es un estado de cuenta completo? Trae saldos, totales y letra chica que no son movimientos. */
const esEstadoC = (t) => [/fecha de corte/, /pago minimo/, /limite de credito/, /saldo (?:inicial|anterior)/, /saldo (?:final|total|al corte)/, /estado de cuenta/, /limite de pago/, /periodo:? *\d/, /comisiones/].filter((r) => r.test(t)).length >= 3;
const NO_MOV = /^(?:saldo\b|sub ?total|totale?s?\b|pago (?:minimo|para no)|intereses (?:a pagar|de saldo)|limite\b|(?:de )?iva\b|impuesto al valor|comisiones cobradas|compras(?: a meses)?$|pagos a tu tarjeta en|abonos y devoluciones|resumen\b|tipo de cambio|cambio \(|tasa\b|cat\b|credito disponible|\$)/;

/* ── Nu, diseño con «Saldo inicial / final del periodo» ─────────────────── */
const GIRO_NU = /^(?:supermercados?|restaurantes?|transporte|servicios?|salud|ropa|otros|hogar|casa|ocio|entretenimiento|educaci[oó]n|electr[oó]nicos|viajes?|mascotas|belleza|ajuste)\s+(?=\S{2})/i;
function leerNu(lin, base) {
  const bajo = lin.map(sinAc), $ = '([-+−–]?\\s*\\$\\s*[-−–]?\\s*[\\d,]+\\.\\d{2})', DIA = '(\\d{1,2} (?:ene|feb|mar|abr|may|jun|jul|ago|sep|oct|nov|dic)[a-z]*\\.?(?: 20\\d\\d)?)';
  const uno = (re, ult) => { const m = bajo.map((l) => l.match(re)).filter(Boolean); if (!m.length) return null; const z = montoDe(m[ult ? m.length - 1 : 0][1]); return z.neg ? -z.v : z.v; };
  const ini = uno(new RegExp(`saldo inicial del periodo[^$]*?${$}`)), fin = uno(new RegExp(`saldo final del periodo[^$]*?${$}`), 1), total = fin == null ? uno(new RegExp(`saldo total del periodo[^$]*?${$}`), 1) : fin;
  const mSuelto = new RegExp(`^${$}$`), mReg = new RegExp(`^${DIA}\\s+(.+?)\\s*${$}$`, 'i'), mDia = new RegExp(`^${DIA}(?:\\s+(.+))?$`, 'i'), mMsi = new RegExp(`^${DIA}\\s+(.+?)\\s*${$}\\s+[\\d.]+ ?%\\s+(\\d{1,2})\\s*\\/\\s*(\\d{1,2})\\b`, 'i');
  const movs = [], meses = []; let esp = null, cerro = false; // después del saldo final sólo quedan las compras a meses y la letra chica
  for (let i = 0; i < lin.length; i++) {
    const l = lin[i].replace(/\s+/g, ' ').trim(); let x;
    if ((x = l.match(mMsi))) { esp = null; meses.push({ f: fechaCon(x[1], base.fin), c: x[2].trim(), v: montoDe(x[3]).v, n: +x[5] }); continue; }
    if (/^saldo final del periodo/.test(sinAc(l))) cerro = true;
    if (cerro) { esp = null; continue; }
    if ((x = l.match(mReg)) && !/\$|\d%/.test(x[2])) { esp = null; movs.push({ f: fechaCon(x[1], base.fin), c: x[2].trim(), z: montoDe(x[3]) }); continue; }
    // El concepto pasó al siguiente renglón: el monto llega solo o con lo que faltaba.
    if ((x = l.match(mDia)) && !/\$|\bal\b| - \d/.test(x[2] || '')) { esp = { f: fechaCon(x[1], base.fin), c: x[2] || '', k: 0 }; continue; }
    if (!esp) continue;
    if ((x = l.match(mSuelto)) || (x = l.match(new RegExp(`^([^$]+?)\\s*${$}$`)))) {
      const c = `${esp.c} ${x[2] ? x[1] : ''}`.trim(), z = montoDe(x[2] || x[1]); if (c && !NO_MOV.test(sinAc(x[2] ? x[1] : c))) movs.push({ f: esp.f, c, z }); esp = null;
    } else if (++esp.k > 2 || /\$/.test(l)) esp = null; else esp.c = `${esp.c} ${l}`.trim();
  }
  const M = movs.filter((m) => m.f && m.z.v && !NO_MOV.test(sinAc(m.c)) && !/limite de credito/.test(sinAc(m.c)));
  for (const m of M) m.v = m.z.neg ? m.z.v : -m.z.v;
  const dif = () => redondo(ini - M.reduce((a, m) => a + m.v, 0) - total);
  // Una devolución sin signo: el saldo del banco dice si suma o resta.
  if (ini != null && total != null) for (const m of M) if (m.v < 0 && /devolucion|reembolso|bonificacion|reversion/.test(sinAc(m.c)) && Math.abs(dif() - 2 * m.z.v) < 0.1) { m.v = m.z.v; break; }
  const filas = []; let pagos = 0, plan = 0; const nom = (c) => limpiaC(c.replace(GIRO_NU, '').replace(/\s*-?\s*\d{1,2}\s*\/\s*\d{1,2}$/, '')), clave = (c) => sinAc(nom(c)).replace(/[^a-z0-9]/g, '').slice(0, 9);
  for (const m of M) {
    const t = sinAc(m.c);
    if (/plan de pagos/.test(t)) { plan++; continue; } // la compra ya se contó cuando la hiciste; pasarla a pagos fijos no es otro gasto
    if (m.v > 0 && (PAGO_EC.test(t) || /gracias/.test(t))) { pagos++; continue; }
    if (/\d\/\d{1,2}$/.test(t) && meses.some((q) => clave(q.c) === clave(m.c))) continue; // mensualidad: entra la compra completa, repartida
    filas.push({ f: m.f, h: '', m: m.z.v, tipo: m.v > 0 ? 'deposito' : 'compra', c: nom(m.c) || (m.v > 0 ? 'DEVOLUCIÓN' : ''), tj: base.tj });
  }
  for (const q of meses) if (q.f && q.v && q.n > 1 && !/plan de pagos|disposicion/.test(sinAc(q.c))) filas.push({ f: q.f, h: '', m: q.v, tipo: 'compra', c: nom(q.c), tj: base.tj, msi: q.n });
  const cargos = redondo(M.reduce((a, m) => a + (m.v < 0 ? -m.v : 0), 0));
  return { ...base, filas, pagos, plan, suelto: false, estado: true, credito: true, cuadra: ini == null || total == null ? null : Math.abs(dif()) <= 0.1, leido: cargos, dice: total || 0 };
}

function leerEstado(R, archivo = '') {
  const lin = R.map((c) => c.map((x) => x.s).join('  ')), bajo = lin.map(sinAc), todo = bajo.join(' '), F = `(${FECHA_RE})`;
  const credito = /tarjeta de credito|pago para no generar intereses|limite de credito|compras y cargos diferidos/.test(todo) && !/detalle de movimientos realizados|saldo promedio diario/.test(todo.replace(/tarjeta de credito.*?saldo promedio/, ''));
  // El banco se busca fuera de los movimientos: «MERCADO PAGO» puede ser un comercio. Lo que sale arriba pesa más.
  const letra = bajo.filter((l) => !new RegExp(`^${F}`).test(l)), dondeB = `${letra.join(' ')} ${sinAc(archivo)} ${`${letra.slice(0, 8).join(' ')} `.repeat(3)}`;
  const banco = BANCOS_EC.map(([k, re]) => [(dondeB.match(re) || []).length, k]).sort((a, b) => b[0] - a[0])[0];
  const per = todo.match(new RegExp(`periodo:?\\s*(?:del?\\s*)?${F}\\s*(?:al?|-|hasta)\\s*${F}`)) || todo.match(new RegExp(`\\bdel?\\s*${F}\\s*al\\s*${F}`));
  const cor = todo.match(new RegExp(`fecha de corte:?\\s*(?:[a-z]+,? )?${F}`));
  const fin = (per && fechaCon(per[2])) || (cor && fechaCon(cor[1])) || null, ini = per ? fechaCon(per[1], fin) : null;
  const tarjetaEn = (s) => { const x = s.match(/(?:tarjeta|cuenta|contrato|titular|adicional|digital)[^\d*x•]{0,40}((?:[\dx*•]{4}[ -]?){3}\d{3,4}|[x*•.]{2,14} ?\d{3,4}|\d{10,18})(?!\d)/); return x ? x[1].replace(/\D/g, '').slice(-4) : ''; };
  let tj = ''; for (const s of bajo) if ((tj = /clabe/.test(s) ? '' : tarjetaEn(s))) break;
  const lim = todo.match(/limite de credito:?\s*\$?\s*([\d,]+\.\d\d)/), pag = todo.match(new RegExp(`fecha limite de pago:?\\d?\\s*(?:[a-z]+,? )?${F}`));

  const estado = esEstadoC(todo), comun = { banco: banco[0] ? banco[1] : '', tj, ini, fin, corte: cor ? +(fechaCon(cor[1]) || '').slice(8) || 0 : 0, limite: lim ? montoDe(lim[1]).v : 0, aPagar: 0 };
  if (banco[0] && banco[1] === 'nu' && /saldo inicial del periodo/.test(todo) && /saldo (?:final|total) del periodo/.test(todo) && !/compras regulares/.test(todo)) { const n = leerNu(lin.map((l) => l.replace(/\s+/g, ' ')), { ...comun, corte: comun.corte || (fin ? +fin.slice(8) : 0), aPagar: pag && fin ? Math.max(0, difDias(fecha(fin), fecha(fechaCon(pag[1], iso(sumaDias(fecha(fin), 45))) || fin))) : 0 }); if (n.filas.length || n.pagos) return n; }

  const mFecha = new RegExp(`^${F}\\s*(.*)$`), mSolo = new RegExp(`^${MONTO_RE}$`), mFin = new RegExp(`(?:^|\\s)(${MONTO_RE})$`), signo = /^[-+−–]$/;
  const pasada = (estricta) => {
    let sec = null, cols = null, act = null, tar = tj, saldo = null; const movs = [], tot = { cargos: [], abonos: [] };
    const cierra = () => {
      const a = act; act = null; if (!a || !a.n.length) return;
      const c = limpiaC(a.c.join(' ')) || limpiaC(a.extra.join(' '));
      const generico = /^(?:pago|spei|transf|traspaso|deposito|retiro|cargo|compra)\b/i.test(c) && a.extra.length;
      const nom = generico ? limpiaC(`${c} ${a.extra.slice(0, 2).join(' ')}`) : c;
      if (a.sec === 'msi') { const q = a.t.match(/\b(\d{1,2})\s*(?:de|\/)\s*(\d{1,2})\b(?!\s*[-/]\s*\d)/); movs.push({ f: a.f, c: nom.replace(/\s*\d{1,2}\s*(?:de|\/)\s*\d{1,2}$/i, ''), v: -a.n[0].v, tj: a.tj, msi: q && +q[2] > 1 && +q[2] <= 60 ? +q[2] : 0 }); return; }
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
      if (/meses sin intereses|meses con intereses/.test(s) && /diferid|compras a meses|compras y cargos/.test(s)) { cierra(); sec = 'msi'; cols = null; const t = tarjetaEn(s); if (t) tar = t; continue; }
      if (/regulares|no a meses|desglose de movimientos|detalle de (?:movimientos|operaciones|compras)|movimientos del periodo|tus movimientos|movimientos de (?:la )?(?:tarjeta|cuenta)/.test(s) && !/\d\.\d\d/.test(s) && !/cuanto pagarias/.test(s)) { cierra(); sec = 'reg'; const t = tarjetaEn(s); if (t) tar = t; continue; }
      const quien = (k) => cab.findIndex((c) => k.test(c) && c.length < 26);
      const ca = quien(/^(?:cargos?|retiros?|salidas?)\b/), ab = quien(/^(?:abonos?|depositos?|entradas?)\b/);
      if (ca >= 0 && ab >= 0 && !/\d\.\d\d/.test(s)) { cierra(); sec = sec || 'reg'; cols = { cargo: celdas[ca], abono: celdas[ab] }; const sa = quien(/^saldo\b/); if (sa >= 0) cols.saldo = celdas[sa]; else if (cab.some((c) => /^operacion$|^liquidacion$/.test(c))) cols.saldo = celdas[cab.findIndex((c) => /^operacion$|^liquidacion$/.test(c))]; continue; }
      const T = [...s.matchAll(new RegExp(`total (?:de |importe |de importe )?(cargos|retiros|abonos|depositos)[^\\d$+-]{0,25}(${MONTO_RE})`, 'g'))];
      if (T.length) { cierra(); for (const t of T) tot[/car|ret/.test(t[1]) ? 'cargos' : 'abonos'].push(montoDe(t[2]).v); continue; }
      const sa0 = s.match(new RegExp(`saldo (?:anterior|inicial)[^\\d$-]{0,30}(${MONTO_RE})`)); if (sa0) { cierra(); saldo = montoDe(sa0[1]).v; continue; }
      if (/^(?:saldo final|notas? aclaratoria|atencion de quejas|programas? de beneficios|pagina \d)/.test(s)) { cierra(); if (!/^pagina/.test(s)) sec = null; continue; }
      const te = celdas.length < 4 && !/\d\.\d\d/.test(s) && /^(?:tarjeta|titular|adicional|numero de)/.test(s) ? tarjetaEn(s) : ''; if (te) { cierra(); tar = te; continue; }

      let x = lin[i].match(new RegExp(mFecha.source, 'i'));
      if (x) {
        const f = fechaCon(x[1], fin);
        if (f && (sec || !estricta) && !(per && s.includes(per[2]))) {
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
  let P = pasada(true); const suelto = !P.movs.length; if (suelto) P = pasada(false);
  const hoyS = iso(hoy()), filas = [], suma_ = { cargos: 0, abonos: 0 }; let pagos = 0;
  for (const m of P.movs) {
    if (!m.f || m.f > hoyS || Math.abs(m.v) >= 1e8) continue;
    if (!m.msi) suma_[m.v < 0 ? 'cargos' : 'abonos'] += Math.abs(m.v);
    if (NO_MOV.test(sinAc(m.c)) || (estado && suelto && /s\.? ?a\.? de c\.? ?v/.test(sinAc(m.c)))) continue;
    if (credito && m.v > 0 && PAGO_EC.test(m.c)) { pagos++; continue; }
    const t = sinAc(m.c), tipo = m.v > 0 ? 'deposito' : /retiro.*(?:cajero|atm|efectivo)|disposicion|^retiro/.test(t) ? 'retiro' : !credito && /transfer|spei|traspaso|cuenta de tercero/.test(t) ? 'transferencia' : 'compra';
    filas.push({ f: m.f, h: '', m: Math.abs(m.v), tipo, c: m.c || (tipo === 'deposito' ? 'DEPÓSITO' : ''), tj: m.tj || '', ...(m.msi ? { msi: m.msi } : {}) });
  }
  // ¿Lo que leí suma lo mismo que el total impreso por el banco?
  const cuadraCon = (v, L) => !L.length ? null : [...L, L.reduce((a, b) => a + b, 0)].some((x) => Math.abs(x - v) < 0.02);
  const c1 = cuadraCon(suma_.cargos, P.tot.cargos), c2 = cuadraCon(suma_.abonos, P.tot.abonos);
  return { filas, pagos, suelto, estado, banco: banco[0] ? banco[1] : '', tj, credito, ini, fin, corte: credito && cor ? +(fechaCon(cor[1]) || '').slice(8) || 0 : 0, limite: credito && lim ? montoDe(lim[1]).v : 0, aPagar: pag && fin ? difDias(fecha(fin), fecha(fechaCon(pag[1], iso(sumaDias(fecha(fin), 45))) || fin)) : 0,
    cuadra: c1 == null && c2 == null ? null : c1 !== false && c2 !== false, leido: redondo(suma_.cargos), dice: P.tot.cargos.length ? Math.max(...P.tot.cargos) : 0 };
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
