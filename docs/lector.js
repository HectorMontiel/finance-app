/* Mis Finanzas — leer el estado de cuenta de cualquier banco sin conocerlo.
   Se intenta de varias maneras y manda la que cuadra al centavo con los saldos o totales que imprime el banco.
   Si ninguna cuadra, se dice: nada se da por bueno sólo porque «parece» un movimiento. */
'use strict';

/* Letras pegadas o signos raros que cambian de banco a banco. */
const alinea = (R) => R.map((f) => f.map((c) => ({ ...c, s: c.s.replace(/\(([+-])\)\s*(?=\$|\d)/g, '$1').replace(/^(\d{1,2}[-/][A-Za-z]{3}[-/]20\d\d)(?=\d{6,}|[A-Za-z])/, '$1 ').replace(/([a-z]{3})\.\/(20\d\d)/gi, '$1/$2') })));
/* Palabra por palabra con su lugar, aunque el PDF las haya juntado en un solo texto. */
function palabrasDe(celdas) {
  const out = [];
  for (const c of celdas) { const k = c.s.length ? (c.x2 - c.x) / c.s.length : 0; for (const m of c.s.matchAll(/\S+/g)) out.push({ s: m[0], x: c.x + k * m.index, x2: c.x + k * (m.index + m[0].length) }); }
  return out;
}
/* Montos de un renglón con su lugar; `libre` es lo que queda de texto. */
function montosDe(celdas) {
  const nums = [], libre = []; let sg = '';
  for (const c of celdas) {
    if (/^[-+−–]$/.test(c.s)) { sg = c.s; continue; } if (/^\$$/.test(c.s)) continue;
    const k = c.s.length ? (c.x2 - c.x) / c.s.length : 0; let fin = 0, txt = '';
    for (const m of c.s.matchAll(new RegExp(MONTO_RE, 'gi'))) {
      const antes = c.s[m.index - 1], tras = c.s.slice(m.index + m[0].length);
      if ((antes && /[\w./%]/.test(antes)) || /^(?:\d|\s?%|\.\d|\s?(?:usd|eur|gtq|gbp|cad|udis?)\b)/i.test(tras) || /(?:usd|eur|gtq|gbp|cad|t\.?c\.?|cambio|udis?)\s*\$?\s*$/i.test(c.s.slice(0, m.index))) continue;
      txt += ` ${c.s.slice(fin, m.index)}`; fin = m.index + m[0].length;
      const z = montoDe((m.index === 0 && sg ? sg : '') + m[0]); nums.push({ ...z, x: c.x + k * m.index, x2: c.x + k * fin }); sg = '';
    }
    txt += ` ${c.s.slice(fin)}`; if (txt.trim()) libre.push({ s: txt.replace(/\s+/g, ' ').trim(), x: c.x, x2: c.x2 }); sg = '';
  }
  return { nums, libre };
}

/* ── De qué fechas habla ────────────────────────────────────────────────── */
function periodoDe(bajo, archivo) {
  const F = `(${FECHA_RE})`, sep = '\\s*(?:al?|-|–|/|hasta(?: el)?)\\s*', T = bajo.join('  ').replace(/([a-z]{3})\.\/(20\d\d)/g, '$1/$2'), con = (s) => /20\d\d|[-/ ]\d\d$/.test(s.trim()); let x, fin = null, ini = null;
  for (const re of [new RegExp(`periodo[^\\d]{0,30}${F}${sep}${F}`), new RegExp(`(?:\\bdel?|resumen del:?)\\s*(?:dia )?${F}${sep}${F}`), new RegExp(`${F}\\s+al\\s+${F}`)]) {
    for (const m of T.matchAll(new RegExp(re.source, 'g'))) if (con(m[2]) && (fin = fechaCon(m[2])) && fin <= iso(sumaDias(hoy(), 40))) { ini = fechaCon(m[1], fin); break; } else fin = null;
    if (fin) break;
  }
  if (!fin && (x = T.match(new RegExp(`estado de cuenta al:?\\s*${F}`))) && con(x[1])) fin = fechaCon(x[1]);
  // «del 01 al 30 de junio 2026»: el primer día va sin mes
  if (!fin) for (const m of T.matchAll(new RegExp(`(?<![\\d/.:-])(\\d{1,2})\\s*(?:al|- )\\s*${F}`, 'g'))) { if (!con(m[2])) continue; fin = fechaCon(m[2]); if (fin && +m[1] >= 1 && +m[1] <= 31) { ini = `${fin.slice(0, 8)}${pad(+m[1])}`; if (ini > fin) ini = null; } if (fin) break; }
  const cor = (x = T.match(new RegExp(`(?:fecha de corte|estado de cuenta al|corte al|saldos? al)[^\\d]{0,25}${F}`))) && con(x[1]) ? fechaCon(x[1]) : null;
  if (!fin) fin = cor; let duda = false;
  if (!fin) { // sólo el año de otra fecha del documento o el nombre del archivo
    const L = bajo.filter((l) => !/limite de pago|certifica|folio|sello|timbr|vigencia|vence|nacimiento|contrat|publicad|diario oficial/.test(l)).flatMap((l) => [...l.matchAll(new RegExp(F, 'g'))].map((m) => m[1])).filter((s) => /20\d\d/.test(s)).map((s) => fechaCon(s)).filter((f) => f && f <= iso(hoy())).sort();
    x = String(archivo).match(/(20\d\d)[-_ ]?(0[1-9]|1[0-2])(?!\d)/);
    const F0 = new RegExp(`^${F}`), dd = bajo.map((l) => l.match(F0)).filter(Boolean); if (dd.filter((m) => /20\d\d|[-/.]\d\d$/.test(m[1].slice(4))).length < dd.length * 0.6) duda = true; // los renglones no traen año y el documento no dice de cuándo es
    if (L.length) fin = L[L.length - 1]; else if (x) { fin = `${x[1]}-${x[2]}-${pad(new Date(+x[1], +x[2], 0).getDate())}`; } else duda = true;
  }
  // «11 FEB - 11 MAR (28 días)»: sin año, pero termina el día del corte
  if (fin && !ini && !duda) for (const m of T.matchAll(new RegExp(`${F}${sep}${F}`, 'g'))) if (fechaCon(m[2], fin) === fin && (ini = fechaCon(m[1], fin)) && ini < fin && difDias(fecha(ini), fecha(fin)) < 100) break; else ini = null;
  if (ini && (ini > fin || difDias(fecha(ini), fecha(fin)) > 400)) ini = null;
  return { ini, fin, cor, duda };
}
/* Lo que el banco imprime para comprobar: saldos y totales, estén a la derecha o debajo del rótulo. */
const ROTULOS = {
  ini: /^(?:[-+=(). ]*)(?:saldo (?:final )?(?:del |de |al )?(?:periodo |corte |mes )?(?:del periodo |del mes )?(?:anterior|inicial|previo)|saldo inicio|saldo de apertura|balance inicial|adeudo (?:del |al )?(?:periodo |corte )?anterior|saldo al inicio)/,
  fin: /^(?:[-+=(). ]*)(?:saldo (?:final|actual|al corte|al cierre|nuevo|de cierre|total(?: al corte| del periodo)?$|disponible al corte|deudor total|cargos regulares)|nuevo saldo|balance final|pago para no generar intereses|saldo al (?:\d|fin|corte|cierre))/,
  car: /^(?:[-+=(). ]*)(?:total (?:de |importe |importe de )*(?:cargos|retiros|salidas|egresos)|(?:cargos|retiros|salidas|egresos)(?: \/ ?(?:cargos|retiros))?(?: del periodo| totales| en el periodo)?\W*$|(?:compras y )?cargos regulares|(?:compras|gastos)(?: y (?:cargos|disposiciones))?(?: del periodo)?\W*$)/,
  abo: /^(?:[-+=(). ]*)(?:total (?:de |importe |importe de )*(?:abonos|depositos|entradas|ingresos)|(?:depositos|abonos|entradas|ingresos)(?: \/ ?(?:depositos|abonos))?(?: del periodo| totales| en el periodo)?\W*$|pagos y abonos|pagos? (?:y (?:creditos|devoluciones)|recibidos?))/,
  pen: /^saldo (?:de )?(?:cargos|compras) a meses/, mes: /^[-+ ]*cargos (?:y |de )?compras a meses/, int: /^[-+ ]*(?:monto (?:total )?de )?intereses\b(?!.*gan)/, com: /^[-+ ]*(?:monto (?:total )?de )?comisiones\b/, iva: /^[-+ ]*i\.?v\.?a\.? (?:de )?interes/,
};
function pruebasDe(R) {
  const P = {}; for (const k in ROTULOS) P[k] = []; let pend = null;
  const pon = (t, n) => { const s = sinAc(t).replace(/[:.\d\s]*$/, '').replace(/\s+/g, ' ').trim(); for (const k in ROTULOS) if (ROTULOS[k].test(s)) { P[k].push(n.neg && (k === 'ini' || k === 'fin') ? -n.v : n.v); return true; } return false; };
  for (const f of R) {
    const { nums, libre } = montosDe(f), s = f.map((c) => c.s).join(' ');
    if (pend && nums.length && !libre.some((l) => /[a-z]{3}/i.test(l.s))) { if (nums.length === pend.length) pend.forEach((l, i) => pon(l.s, nums[i])); else if (nums.length < pend.length) for (const n of nums) { const l = [...pend].sort((a, b) => Math.abs((a.x + a.x2) / 2 - (n.x + n.x2) / 2) - Math.abs((b.x + b.x2) / 2 - (n.x + n.x2) / 2))[0]; pon(l.s, n); } pend = null; continue; }
    pend = null; if (new RegExp(`^(?:${FECHA_RE})\\b`, 'i').test(sinAc(s)) && !/saldo/i.test(s)) continue; // un movimiento no es un total
    if (!nums.length) { if (libre.length > 1 && libre.filter((l) => Object.values(ROTULOS).some((r) => r.test(sinAc(l.s)))).length > 1) pend = libre; else if (libre.length === 1 && /^[^\d]{5,60}$/.test(s) && Object.values(ROTULOS).some((r) => r.test(sinAc(s)))) pend = libre; continue; }
    // rótulo → el primer monto a su derecha, antes de otro rótulo
    const L = libre.map((l) => ({ ...l, s: l.s.replace(new RegExp(`^(?:${FECHA_RE})\\s+`, 'i'), '') })).filter((l) => /[a-z]{3}/i.test(l.s));
    const T = nums.length === 2 && L.length === 1 && /^total(?:es)?\b/.test(sinAc(L[0].s)); if (T) { (P.dos = P.dos || []).push([nums[0].v, nums[1].v]); continue; }
    L.forEach((l, i) => { const sig = L[i + 1], n = nums.find((z) => z.x >= l.x && (!sig || z.x < sig.x)); if (n) pon(l.s, n); });
  }
  return P;
}
const igual = (a, b) => Math.abs(a - b) < 0.015;
/* true: cuadra con el banco · false: no cuadra · null: el papel no trae con qué comparar */
function cuadraCon(ca, ab, P, credito, cadena) {
  const uno = (L, v) => (L.length ? L.some((x) => igual(x, v)) : null), pares = P.dos || [];
  if (cadena) return true;
  const extra = [0]; for (const L of [P.com, P.int, P.iva, P.mes]) { const v = L.find((x) => x > 0); if (v) for (const e of [...extra]) extra.push(redondo(e + v)); }
  const cs = P.car.flatMap((x) => (credito ? extra.map((e) => redondo(x + e)) : [x])), t1 = uno([...cs, ...(P.car.length > 1 ? [P.car.reduce((a, b) => a + b, 0)] : [])], ca), t2 = uno([...P.abo, ...(P.abo.length > 1 ? [P.abo.reduce((a, b) => a + b, 0)] : [])], ab);
  if (t1 && t2) return true; if (pares.some(([a, b]) => (igual(a, ca) && igual(b, ab)) || (igual(a, ab) && igual(b, ca)))) return true;
  let s = null; for (const i of P.ini) for (const f of P.fin) { const d = redondo(credito ? i + ca - ab - f : i + ab - ca - f); if ((credito ? extra : [0]).some((e) => igual(d, -e))) { if (ca || ab) return true; } else s = false; }
  if (t1 === false || t2 === false || s === false || pares.length) return false;
  return t1 && !ab ? true : t2 && !ca ? true : null;
}

/* ── Cuentas: renglones con cargo, abono y saldo ────────────────────────── */
const COL = { cargo: /^(?:cargos?|retiros?|salidas?|egresos?)\b/, abono: /^(?:abonos?|depositos?|entradas?|ingresos?)\b/, saldo: /^(?:saldos?|balance)\b/, monto: /^(?:montos?|importes?|valor|cantidad)\b/ };
const INI_RE = ROTULOS.ini, FIN_RE = /^(?:[-+=(). ]*)(?:saldo (?:final|al corte|al cierre|de cierre|total)|balance final|total(?:es)?(?:\W*$|\W* [\d$]| (?:de|del|importe|movimientos|cargos|abonos|retiros|depositos)\b)|sello digital|cadena original|saldo promedio|con estos movimientos)/;
const RUIDO = /^(?:pagina\b|hoja\b|\d+ (?:de|\/) \d+$|estado de cuenta\b|no\.? de c(?:uenta|liente)|r\.?f\.?c|continua|linea directa|emitido por|sus ahorros|une\b|banco .{0,40}s\.? ?a\.?|fecha\b.*(?:concepto|descripcion|detalle)|dia\b.*(?:concepto|descripcion))/;
function columnas(f) {
  if (montosDe(f).nums.length) return null;
  const W = palabrasDe(f).map((w) => ({ ...w, t: sinAc(w.s).replace(/^[^a-z]+/, '') })), c = {}; if (W.length > 22) return null;
  // «Retiro/Cargo», «Monto del depósito»: manda la palabra que dice si entra o sale
  for (const w of W) for (const k of ['cargo', 'abono', 'saldo', 'monto']) if (!c[k] && COL[k].test(w.t)) { c[k] = w; break; }
  if (c.monto && (c.cargo || c.abono)) delete c.monto;
  const conFecha = W.some((w) => /^(?:fecha|dia|oper)/.test(w.t)); if (c.cargo && c.abono) return { ...c, conFecha, dia: W[0] && /^dia$/.test(W[0].t) };
  return conFecha && c.monto && W.length > 2 ? { ...c, conFecha, dia: /^dia$/.test(W[0].t) } : null;
}
function leerCuenta(R, per, op, P) {
  const mesP = '(?:ene|feb|mar|abr|may|jun|jul|ago|sep|oct|nov|dic)', F1 = new RegExp(`^(${FECHA_RE})(?![\\d,.])\\s*`, 'i'), F2 = new RegExp(`^(${mesP})[a-z]*\\.?\\s+(\\d{1,2})(?![\\d/.,])\\s*`, 'i'), FM = new RegExp(`^(${mesP})[a-z]*\\.?(?=\\s|$)`, 'i');
  const f0 = (s) => { if (!s) return null; if (op.mmdd) { const x = s.match(/^(\d{1,2})[-/](\d{1,2})$/); if (x) return fechaCon(`${x[2]}/${x[1]}`, per.fin); } return fechaCon(s, per.fin); };
  const conDia = (d) => { if (!per.fin || !(d >= 1 && d <= 31)) return null; for (let k = mesDe(per.fin), i = 0; i < 3; i++, k = mesMas(k, -1)) { const x = `${k}-${pad(d)}`; if (x <= per.fin && (!per.ini || x >= per.ini)) return iso(fecha(x)).slice(0, 7) === k ? x : null; } return null; };
  let cols = op.libre ? { libre: true } : null, cerro = false, act = null, ini = null, fin = null, mesS = ''; const A = [];
  const cierra = () => { if (act && act.n.length) A.push(act); act = null; };
  for (const fila of R) {
    const cab = columnas(fila), s0 = fila.map((c) => c.s).join(' '), b = sinAc(s0);
    if (cab) { if (cerro && A.length) { if (!op.seguido) break; } if (act && !act.n.length && !A.length) act = null; if (!cols || cols.libre || cab.cargo || !cols.cargo) cols = cab; cerro = false; continue; }
    if (!cols) { if (INI_RE.test(b)) { const z = montosDe(fila).nums; if (z.length && ini == null) ini = z[z.length - 1].neg ? -z[z.length - 1].v : z[z.length - 1].v; } continue; }
    // ¿Empieza con fecha? «12 JUN», «JUN. 12», sólo el día o el mes en un renglón y el día en el otro.
    let s = s0, f = null, x, cor = 0;
    const c0 = fila[0].s, unido = fila.length < 2 || !FM.test(c0) || c0.length > 5 || /^\d{1,2}$/.test(fila[1].s); // «FEB.» y «7 ELEVEN» no es el 7 de febrero
    if (cols.dia && (x = s.match(/^(\d{1,2})(?=\s+\S*[\w$])\s*/)) && !(F1.test(s) && /20\d\d/.test(s.match(F1)[1])) && (f = conDia(+x[1]))) cor = x[0].length;
    else if ((x = s.match(F1)) && (f = f0(x[1]))) { cor = x[0].length; const y = s.slice(cor).match(F1), g = y && f0(y[1]); if (g) cor += y[0].length; } else if (unido && (x = s.match(F2)) && (f = f0(`${x[2]} ${x[1]}`))) cor = x[0].length;
    else if ((x = s.match(FM)) && montosDe(fila).nums.length && !cols.dia) { mesS = x[1]; f = '?'; cor = x[0].length; } else if (mesS && act && act.f === '?' && (x = s.match(/^(\d{1,2})(?!\d|[.,/])\s*/))) { act.f = f0(`${x[1]} ${mesS}`); mesS = ''; const t = s.slice(x[0].length).trim(); if (t) act.x.push(t); continue; }
    let q = cor, fl = []; for (const c of fila) { if (q >= c.s.length + (fl.length ? 0 : 1)) { q -= c.s.length + 1; continue; } if (q > 0) { const k = (c.x2 - c.x) / c.s.length; fl.push({ s: c.s.slice(q).trim(), x: c.x + k * q, x2: c.x2 }); q = 0; } else fl.push(c); } fl = fl.filter((c) => c.s);
    let { nums, libre } = montosDe(fl); const txt = libre.map((l) => l.s).join(' ').trim(), t = sinAc(txt);
    if (INI_RE.test(t)) { const v = nums.length ? (nums[nums.length - 1].neg ? -1 : 1) * nums[nums.length - 1].v : null; if (A.length || (act && act.n.length)) { cierra(); const u = A[A.length - 1]; if (v != null && u && u.n.length > 1 && igual(u.n[u.n.length - 1].v, Math.abs(v))) continue; if (op.seguido || !cerro) { if (f && !op.seguido) break; continue; } break; } if (v != null) ini = v; act = null; continue; }
    if (f && f !== '?' ? /^saldo (?:final|al corte|total)/.test(t) : FIN_RE.test(t) || FIN_RE.test(b)) { if (/saldo final|balance final|saldo al c/.test(b) && nums.length) fin = nums[nums.length - 1].v; cierra(); if (A.length) cerro = true; continue; }
    if (cerro) continue;
    if (cols.cargo) { // lo que cae a la izquierda de las columnas es parte del concepto
      const izq = Math.min(cols.cargo.x, cols.abono.x) - 45; nums = nums.filter((z) => z.x2 > izq);
    }
    if (!cols.libre && !op.ancho) { const CC = [cols.cargo, cols.abono, cols.saldo, cols.monto].filter(Boolean); nums = nums.filter((z) => CC.some((q) => Math.abs(q.x2 - z.x2) < 60 || Math.abs((q.x + q.x2) / 2 - (z.x + z.x2) / 2) < 45)); }
    if (f) { cierra(); act = { f, c: txt ? [txt] : [], x: [], n: nums, t: b }; continue; }
    if (!act || RUIDO.test(b)) continue;
    if (nums.length && (!act.n.length || (act.n.length < 2 && cols.saldo && nums.length === 1 && !libre.length))) { act.n.push(...nums); if (txt) act.x.push(txt); continue; }
    if (nums.length && cols.cargo && txt && /[a-z]{3}/.test(t) && nums.length <= 2 && op.mismoDia) { const g = act.f; cierra(); act = { f: g, c: [txt], x: [], n: nums, t: b }; continue; }
    if (txt && act.x.length < 5) act.x.push(txt);
  }
  cierra();
  if (!cols || !A.length) return { M: [], cadena: false };
  // Qué número es el movimiento, cuál el saldo y si entra o sale.
  const M = []; for (const a of A) {
    if (!a.f || a.f === '?') continue; if (op.conSaldo && a.n.length < 2) continue; const N = a.n.filter((z) => z.v > 0 || a.n.length > 1); if (!N.length) continue; let m, sal = null, k = '';
    if (cols.cargo) {
      const cerca = (z) => ['cargo', 'abono', 'saldo'].filter((c) => cols[c]).map((c) => [Math.min(Math.abs(cols[c].x2 - z.x2), Math.abs((cols[c].x + cols[c].x2) / 2 - (z.x + z.x2) / 2)), c]).sort((p, r) => p[0] - r[0])[0][1];
      const D = N.map((z) => ({ ...z, k: cerca(z) })); sal = cols.saldo && D.length > 1 ? D[D.length - 1] : null; if (!cols.saldo && D.length > 1) sal = D[D.length - 1].k !== D[0].k && D[D.length - 1].v ? null : D[D.length - 1]; m = D.find((z) => z !== sal && z.v > 0); if (!m) { if (sal && D.length > 1) continue; m = D[0]; } k = m.k === 'saldo' ? '' : m.k; if (m.k === 'saldo' && D.length === 1) continue;
    } else { sal = (cols.saldo || (cols.libre && N.length > 1)) && N.length > 1 ? N[N.length - 1] : null; m = N.filter((z) => z !== sal).pop() || N[0]; k = m.neg ? 'cargo' : m.mas ? 'abono' : ''; if (cols.libre && !k && !sal) continue; }
    if (!m.v) continue; M.push({ f: a.f, c: a.c.join(' '), x: a.x, m: m.v, k, s: sal ? (sal.neg ? -sal.v : sal.v) : null });
  }
  // El saldo corrido confirma cada renglón, vaya el estado de cuenta del más viejo al más nuevo o al revés.
  const sg = (r) => (r.k === 'abono' ? r.m : r.k === 'cargo' ? -r.m : 0), pal = (r) => (/deposito|abono|recibid|nomina|devolucion|intereses (?:ganados|pagados)|reembolso|entrada/.test(sinAc(`${r.c} ${r.x[0] || ''}`)) ? 'abono' : 'cargo');
  const pasos = { directa: (i) => (i ? M[i - 1].s : ini), reves: (i) => (i < M.length - 1 ? M[i + 1].s : ini), antes: null };
  if (fin == null && P.fin.length) fin = P.fin[0]; if (ini == null && P.ini.length) ini = P.ini[0];
  let mejor = { n: -1 }; const todosS = M.length > 0 && M.every((r) => r.s != null);
  if (todosS) {
    for (const [n, p] of Object.entries(pasos)) { let ok = 0; const ks = M.map((r, i) => { const d = p ? (p(i) == null ? null : redondo(r.s - p(i))) : i ? redondo(M[i - 1].s - r.s) : fin != null ? redondo(fin - r.s) : null; if (d == null) return ''; if (igual(Math.abs(d), r.m)) { ok++; return d > 0 ? 'abono' : 'cargo'; } return 'x'; }); if (ok > mejor.n) mejor = { n: ok, ks, orden: n }; }
    if (mejor.n >= Math.max(1, M.length * 0.6)) M.forEach((r, i) => { if (mejor.ks[i] === 'abono' || mejor.ks[i] === 'cargo') r.k = mejor.ks[i]; });
  }
  let acum = null; // La cadena sólo vale si además llega al saldo final que imprime el banco.
  const u = M.length && (mejor.orden === 'directa' ? M[M.length - 1].s : mejor.orden === 'reves' ? M[0].s : fin), cad = mejor.ks && M.length > 1 && mejor.ks.every((k) => k && k !== 'x') && (mejor.orden === 'antes' || ini != null) && P.fin.some((v) => igual(v, u)) && P.ini.length > 0 && (mejor.orden !== 'antes' || P.ini.some((v) => igual(v, M[M.length - 1].s)));
  if (!todosS && cols.saldo && ini != null) { // el saldo sólo sale de vez en cuando
    acum = ini; let desde = 0; for (let i = 0; i < M.length; i++) { if (!M[i].k) M[i].k = pal(M[i]); acum = redondo(acum + sg(M[i])); if (M[i].s != null) { const d = redondo(M[i].s - acum); if (d) { const j = M.slice(desde, i + 1).filter((r) => igual(-2 * sg(r), d)); if (j.length === 1) j[0].k = sg(j[0]) > 0 ? 'cargo' : 'abono'; } acum = M[i].s; desde = i + 1; } }
  }
  for (const r of M) if (!r.k) r.k = pal(r);
  return { M, cadena: !!cad && todosS };
}
function comoFilas(M, tj) {
  const filas = []; for (const r of M) {
    let c = limpiaC(r.c) || limpiaC(r.x.join(' ')); if (/^(?:pago|spei|transf|traspaso|deposito|retiro|cargo|compra|abono|envio)\b/i.test(c) && r.x.length && c.length < 34) c = limpiaC(`${c} ${r.x.slice(0, 2).join(' ')}`);
    const t = sinAc(c), dep = r.k === 'abono'; filas.push({ f: r.f, h: '', m: r.m, tipo: dep ? 'deposito' : /retiro.*(?:cajero|atm|efectivo)|disposicion|^retiro/.test(t) ? 'retiro' : /transfer|spei|traspaso|orden de pago|pago interbancario|cuenta de tercero/.test(t) ? 'transferencia' : 'compra', c: c || (dep ? 'DEPÓSITO' : 'CARGO'), tj });
  } return filas;
}
/* Todas las maneras de leer una cuenta; se queda la que cuadra. */
function cuentaDe(R, per, P, tj) {
  let mejor = null; const letra = /\b(?:en vigor|aviso|consulte|improcedente|condusef|disposicion oficial)\b/, sale = (r) => fueraDe(r.f, per, 8) || (per.fin && r.f > iso(sumaDias(fecha(per.fin), 1))) || letra.test(sinAc(r.c));
  // «05/04»: ¿4 de mayo o 5 de abril? Lo dice el periodo.
  const nd = R.map((f) => (f[0].s.match(/^(\d{1,2})[-/](\d{1,2})(?![-/\d])/) || []).slice(1)).filter((x) => x.length), en = (i, j) => nd.filter((x) => { const f = +x[j] <= 12 && fechaCon(`${x[i]}/${x[j]}`, per.fin); return f && f <= per.fin && (!per.ini || f >= per.ini); }).length, mes1 = nd.length && per.fin && en(1, 0) > en(0, 1);
  for (const op of [{}, { mismoDia: true }, { seguido: true }, { mismoDia: true, seguido: true }, { conSaldo: true }, { mmdd: true }, { mmdd: true, conSaldo: true }, { mmdd: true, mismoDia: true }, { mmdd: true, seguido: true }, { ancho: true }, { ancho: true, mismoDia: true }, { libre: true }, { libre: true, mmdd: true }]) {
    if (nd.length && !!op.mmdd !== !!mes1) continue; const L = leerCuenta(R, per, op, P), dentro = L.M.filter((r) => !sale(r)), M = dentro.length && !L.cadena ? dentro : L.M, cadena = L.cadena; if (!M.length) continue;
    const ca = redondo(M.reduce((a, r) => a + (r.k === 'cargo' ? r.m : 0), 0)), ab = redondo(M.reduce((a, r) => a + (r.k === 'abono' ? r.m : 0), 0)), fuera = M.filter(sale).length;
    let cuadra = cuadraCon(ca, ab, P, false, cadena), up = 0, dn = 0; M.forEach((r, i) => { if (i && r.f > M[i - 1].f) up++; if (i && r.f < M[i - 1].f) dn++; }); if (fuera || per.duda || Math.min(up, dn) > 1 + M.length * 0.15) cuadra = cuadra ? null : cuadra;
    const y = { M, cuadra, ca, ab, fuera }; if (cuadra) return { ...y, filas: comoFilas(M, tj) }; if (op.libre) continue;
    if (!mejor || (mejor.fuera > fuera)) mejor = y;
  }
  return mejor && { ...mejor, filas: comoFilas(mejor.M, tj) };
}
const fueraDe = (f, per, holgura = 45) => !!per.fin && (f > iso(sumaDias(fecha(per.fin), 6)) || (per.ini ? f < iso(sumaDias(fecha(per.ini), -holgura)) : f < iso(sumaDias(fecha(per.fin), -70 - holgura))));
