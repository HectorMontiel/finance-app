/* Mis Finanzas — créditos que no son tarjeta: de auto, hipoteca, personal, de nómina…
   Se detectan solos por el nombre del cobro, por el correo del banco o por su estado de cuenta; y también se anotan a mano.
   Todo sale de tus movimientos: aquí no se vuelve a sumar nada. */
'use strict';

const TIPOS_CR = {
  automotriz: { n: 'De auto', t: 'Crédito de auto', ic: 'cr-auto' }, hipotecario: { n: 'De casa', t: 'Crédito de casa', ic: 'cr-casa' }, personal: { n: 'Personal', t: 'Préstamo personal', ic: 'cr-persona' },
  nomina: { n: 'De nómina', t: 'Crédito de nómina', ic: 'cr-nomina' }, tienda: { n: 'De tienda', t: 'Crédito de tienda', ic: 'cr-tienda' }, educativo: { n: 'Escuela', t: 'Crédito educativo', ic: 'cr-escuela' }, otro: { n: 'Otro', t: 'Crédito', ic: 'c-creditos' },
};
/* Quién cobra: financieras con nombre propio. Procredit / Finanzia es como BBVA cobra sus créditos de auto. */
const PRESTAMISTAS = [
  [/\bprocredit\b|\bfinanzia\b/, 'bbva', 'automotriz', 'BBVA'], [/nr ?finance|credi ?nissan/, 'nissan', 'automotriz', 'Nissan'], [/gm ?financial|ally credit/, 'gm', 'automotriz', 'GM Financial'], [/toyota (?:financial|services de)|\btfsm\b/, 'toyota', 'automotriz', 'Toyota'],
  [/volkswagen (?:leasing|bank|financial|servicios)|\bvw (?:leasing|fs|bank)/, 'vw', 'automotriz', 'Volkswagen'], [/ford credit/, 'ford', 'automotriz', 'Ford'], [/honda (?:de mexico )?(?:finance|financ)/, 'honda', 'automotriz', 'Honda'], [/bmw financial|mercedes[- ]benz financ|daimler financ/, 'lujo', 'automotriz', ''], [/stellantis fin|fc financial|fca financ|psa financ/, 'stellantis', 'automotriz', 'Stellantis'], [/autoestrene/, 'banorte', 'automotriz', 'Banorte'], [/\bcetelem\b/, 'cetelem', 'automotriz', 'Cetelem'], [/creditas\b|\bkavak (?:capital|cred)|\bunifin\b/, 'auto', 'automotriz', ''],
  [/\binfonavit\b/, 'infonavit', 'hipotecario', 'Infonavit'], [/\bfovissste\b/, 'fovissste', 'hipotecario', 'Fovissste'], [/\bhipotecaria\b|\bhir casa\b|\bion financiera\b|tu ?casa express|\bbhipo/, 'hipoteca', 'hipotecario', ''],
  [/\bkueski\b(?! ?pay)/, 'kueski', 'personal', 'Kueski'], [/\bcrediclub\b|\bcreditea\b|\byotepresto\b|\bdineria\b|\bmoneyman\b|\bvivus\b|\btala\b (?:mobile|mex)|\bbaubap\b|\bprestadero\b|\bavafin\b|\bklar prestamo|\bdoopla\b|didi prestamos/, 'linea', 'personal', ''], [/financiera independencia|\bcompartamos\b|\bprovident\b|\bcaja libertad\b.*prest/, 'micro', 'personal', ''],
  [/\bconsubanco\b|\bcredifiel\b|\bfonacot\b|\bconsupago\b/, 'nomina', 'nomina', ''], [/\bfinae\b|\blaudex\b/, 'escuela', 'educativo', ''], [/\baplazo\b|\bcoppel (?:abono|credito)|abono (?:a )?coppel|abono elektra/, 'tienda', 'tienda', ''],
];
/* Palabras que lo dicen sin importar el banco. Nunca el pago de una tarjeta ni una disposición que entra. */
const DICE_CR = [[/(?:credito|prestamo|mensualidad|pago)(?: de| del| al?)? ?(?:tu |su )?(?:auto(?:motriz|movil)?|coche|vehiculo)\b|\bcredi ?auto|auto ?credit/, 'automotriz'], [/hipotec|(?:credito|mensualidad) (?:de )?(?:casa|vivienda|inmobiliario)/, 'hipotecario'], [/(?:credito|prestamo|adelanto) (?:de |sobre )?nomina|credi ?nomina|nomi ?credito/, 'nomina'], [/(?:credito|prestamo) (?:educativo|estudiantil)/, 'educativo'], [/(?:credito|prestamo) (?:personal|simple|al consumo|en efectivo)|pago (?:de |del |a )?prestamo|credi ?personal/, 'personal']];
const textoCr = (c) => { const t = sinAc(c).replace(/[^a-z0-9 .-]/g, ' '); return /tarjeta|\btdc\b|\bseguro\b/.test(t) ? '' : t; };
const MEMO_CR = new Map();
/* Concepto del cobro → { banco, tipo, n } o nada. */
function prestamistaDe(c) {
  if (MEMO_CR.has(c)) return MEMO_CR.get(c);
  const t = textoCr(c); let r = null;
  if (t) { const p = PRESTAMISTAS.find(([re]) => re.test(t)), d = DICE_CR.find(([re]) => re.test(t)); if (p) r = { banco: p[1], tipo: d ? d[1] : p[2], n: p[3] || bonito(normComercio(c)) }; else if (d) { const b = Object.keys(BANCOS_N).find((k) => t.includes(k)); r = { banco: b || 'x', tipo: d[1], n: b ? BANCOS_N[b] : '' }; } }
  MEMO_CR.set(c, r); return r;
}
const claveCr = (banco, tipo) => `cr:${banco}:${tipo}`;
const tipoCr = (t) => TIPOS_CR[t] || TIPOS_CR.otro;
const nombreCr = (tipo, quien) => `${tipoCr(tipo).t}${quien ? ` ${quien}` : ''}`;
const quienCr = (banco) => BANCOS_N[banco] || (PRESTAMISTAS.find((p) => p[1] === banco) || [])[3] || '';

/* Pagos que el banco confirmó por correo. Si el dinero salió de otra cuenta como transferencia, es ese mismo pago. */
function pagosAvisados(base) {
  const de = new Map(), extra = [], usados = new Set(), C = (E.perfil && E.perfil.creditos) || {};
  for (const [k, c] of Object.entries(C)) for (const p of c.pagos || []) {
    const cr = { banco: c.banco, tipo: c.tipo, n: quienCr(c.banco) }, dias = (m) => Math.round((fecha(p.f) - fecha(m.f)) / 864e5);
    const m = base.filter((x) => x.tipo !== 'deposito' && !usados.has(x.id) && Math.abs(x.m - p.m) < 0.01 && dias(x) >= -3 && dias(x) <= 3).sort((a, b) => Math.abs(dias(a)) - Math.abs(dias(b)))[0];
    if (m) { usados.add(m.id); de.set(m.id, cr); } else extra.push({ id: `cr:${k}:${p.f}:${p.m}`, f: p.f, h: p.h || '', m: p.m, tipo: 'compra', c: nombreCr(c.tipo, cr.n).toUpperCase(), tj: '', fmt: 'CR' });
  }
  return { de, extra };
}
/* ¿Este movimiento es el pago de un crédito? Lo que tú dijiste manda. */
function creditoDeMov(m, k, avisados) {
  if (m.tipo === 'deposito' || m.tipo === 'retiro') return null;
  if ((E.aj.credito || {})[k] === 0) return null;
  // Mandar dinero a una cuenta de Compartamos no es pagarle un préstamo: sólo vale si el banco lo confirmó.
  const a = avisados.get(m.id) || (m.tipo === 'transferencia' && /·\s*\d{3,4}\s*$/.test(m.c) ? null : prestamistaDe(m.c)); if (!a) return null;
  const g = a.banco === 'x' ? `cr:${k}` : claveCr(a.banco, a.tipo); return { g, tipo: (E.aj.creditoTipo || {})[g] || a.tipo, n: a.n };
}

/* ── Todos tus créditos, juntos ─────────────────────────────────────────── */
function creditos() {
  if (E.creds) return E.creds;
  const G = {}, P = (E.perfil && E.perfil.creditos) || {}, out = [], h = iso(hoy());
  for (const m of [...E.movs].reverse()) if (m.credito) crea(G, m.credito, []).push(m);
  const mios = E.aj.deudas || [], kP = (g) => { const x = Object.values(P).find((c) => claveCr(c.banco, c.tipo) === g); return x || null; };
  for (const g of new Set([...Object.keys(G), ...Object.values(P).map((c) => claveCr(c.banco, c.tipo)), ...mios.map((x) => x.g || `id:${x.id}`)])) {
    if ((E.aj.sinCredito || {})[g]) continue;
    const x = mios.find((y) => (y.g || `id:${y.id}`) === g) || null, p = kP(g), M = G[g] || []; if (!x && !p && M.length < 2 && !(M[0] && prestamistaDe(M[0].c)) && !M.some((m) => m.crMio)) continue;
    const tipo = (E.aj.creditoTipo || {})[g] || (x && x.tipo) || (M.length && M[M.length - 1].sub_cr) || (p && p.tipo) || 'otro', u = M[M.length - 1], banco = (x && x.banco) || (p && p.banco) || (/^cr:([a-z]+):/.exec(g) || [])[1] || '';
    const ult = M.slice(-3).map((m) => m.bruto || m.m).sort((a, b) => a - b), cuota = (x && +x.cuota) || (ult.length ? ult[Math.floor(ult.length / 2)] : (p && p.m) || 0), dias = M.slice(-6).map((m) => +m.f.slice(8)).sort((a, b) => a - b);
    const dia = (dias.length < 3 || (x && x.diaMio) ? x && +x.dia : 0) || (dias.length ? dias[Math.floor(dias.length / 2)] : p && p.f ? +p.f.slice(8) : 0), tras = (f) => M.filter((m) => m.f > f).length;
    // Cuántos van: lo último que dijo el banco (o tú) más los pagos que llegaron después.
    const dichos = [p && p.van && p.de ? { van: p.van, de: p.de, f: p.f } : null, x && x.van != null && x.de ? { van: x.van, de: x.de, f: x.vanAl || x.al } : null].filter(Boolean).sort((a, b) => b.f.localeCompare(a.f))[0];
    // El estado de cuenta trae el número del recibo que toca, no el último pagado: si el banco ya había confirmado uno, se cuenta desde ahí.
    const desdeP = p && p.van && p.de && M.length ? p.van + tras(p.f) : null, alX = x && x.van != null ? x.van + tras(x.vanAl || x.al) : null;
    const van = dichos ? Math.min(dichos.de, desdeP != null && alX === desdeP + 1 ? desdeP : dichos.van + (M.length ? tras(dichos.f) : mesesPasados(dichos.f, dia, h))) : null, de = dichos ? dichos.de : null;
    let falta = null, aprox = false, masMenos = false; const iM = x && x.tasa ? (x.tasa / 1200) * (tipo === 'hipotecario' ? 1 : 1.16) : 0;
    if (x && x.falta > 0) { falta = x.falta; const n = M.length ? tras(x.al) : mesesPasados(x.al, dia, h); for (let i = 0; i < n && falta > 0; i++) { falta = redondo(Math.max(0, falta - Math.max(0, cuota - falta * iM))); masMenos = !iM; } } else if (de && cuota) { falta = redondo((de - van) * cuota); aprox = masMenos = true; }
    // Con la tasa se sabe cuántos pagos faltan; sin ella, sólo el mínimo (los intereses alargan).
    const plazo = falta != null && cuota ? (iM ? (cuota > falta * iM ? -Math.log(1 - (falta * iM) / cuota) / Math.log(1 + iM) : null) : falta / cuota) : null, quedan = de ? de - van : plazo == null ? null : Math.ceil(plazo - 1e-9), alMenos = !de && !iM && quedan > 0, este = (dia && M.some((m) => Math.abs(difDias(fecha(m.f), fecha(diaEn(mesDe(h), dia)))) <= 12)) || (dia && !M.length && diaEn(mesDe(h), dia) <= h);
    let k = mesDe(h); if (dia && (este || (diaEn(k, dia) < h && difDias(fecha(diaEn(k, dia)), hoy()) > 5))) k = mesMas(k, 1);
    const acabo = quedan === 0, viejo = !x && !dichos && u && difDias(fecha(u.f), hoy()) > 75, sigue = dia && cuota && !acabo && !viejo ? (diaEn(k, dia) < h ? h : diaEn(k, dia)) : null;
    out.push({ g, id: x ? x.id : '', x, p, tipo, banco, n: (x && x.n) || nombreCr(tipo, M.length && M[M.length - 1].cr_n ? M[M.length - 1].cr_n : quienCr(banco)), cuota, dia, van, de, quedan, falta, aprox, masMenos, alMenos, pagado: redondo(M.reduce((a, m) => a + m.m, 0)), pagos: M.length, M, sigue, fin: quedan > 0 && sigue ? diaEn(mesMas(mesDe(sigue), quedan - 1), dia) : null, acabo: acabo || !!viejo, solo: !x, num: (p && p.num) || (x && x.num) || '', linea: lineaCr(g, x, p), total: lineaCr(g, x, p) || (x && x.total) || 0, tasa: (x && x.tasa) || 0 });
  }
  return (E.creds = out.sort((a, b) => (a.acabo ? 1 : 0) - (b.acabo ? 1 : 0) || b.cuota - a.cuota));
}
const mesesPasados = (al, dia, h) => { let n = 0; for (let k = mesDe(al), i = 0; dia && k <= mesDe(h) && i < 600; k = mesMas(k, 1), i++) { const f = diaEn(k, dia); if (f > al && f <= h) n++; } return n; };
/* Los pagos que vienen; si ya se prevén como cobro de cada mes, no se cuentan dos veces. */
function pagosDeuda(desde, hasta) {
  const out = [], R = recurrentes();
  for (const c of creditos()) {
    if (!c.sigue || !c.cuota || R.some((r) => (!r.credito && Math.abs(r.monto - c.cuota) <= Math.max(2, c.cuota * 0.01) && Math.abs(r.dia - c.dia) <= 4))) continue;
    for (let i = 0, f = c.sigue, tope = c.quedan == null ? 600 : c.quedan, falta = c.falta && !c.aprox ? c.falta : Infinity; i < tope && f < hasta; i++, f = diaEn(mesMas(mesDe(f), 1), c.dia)) { const m = Math.min(c.cuota, falta); falta -= m; if (f >= desde && m > 0) out.push({ credito: c.g, nombre: c.n, cat: 'creditos', monto: redondo(m), f, van: tope - i }); }
  }
  return out;
}

/* ── Pantallas ──────────────────────────────────────────────────────────── */
function vistaCreditos() {
  const C = creditos(), V = C.filter((c) => !c.acabo), mes = V.reduce((a, c) => a + c.cuota, 0), falta = V.reduce((a, c) => a + (c.falta || 0), 0), pago = +E.aj.pago_monto ? E.aj.pago_monto * (E.aj.frecuencia === 'mensual' ? 1 : E.aj.frecuencia === 'quincenal' ? 2 : 26 / 12) : 0;
  return `${C.length ? `<div class="tarjeta ex-cima"><div class="ex-total"><small>Pagas cada mes</small><b class="num" data-cuenta>${fmt(mes)}</b><small>${[pago && `${Math.round((100 * mes) / pago)} % de lo que ganas`, falta && `te faltan ${V.some((c) => c.masMenos) ? 'unos ' : ''}${fmt(falta)}`].filter(Boolean).join(' · ')}</small></div></div>${C.map(tarjetaCr).join('')}` : vacio('cr-auto', 'Sin créditos', 'Los de auto, casa o personales aparecen solos cuando tu banco los cobra')}
    <button class="btn ancho ${C.length ? '' : 'primario'}" style="margin-top:14px" data-acc="nuevaDeuda">${ic('i-mas')}Agregar un crédito</button><button class="btn ancho liso" data-acc="traerHistorial">Subir su estado de cuenta</button>`;
}
const pcCr = (c) => (c.de ? (100 * c.van) / c.de : c.total && c.falta != null ? Math.max(0, 100 * (1 - c.falta / c.total)) : 0);
const pieCr = (c) => (c.acabo ? 'Terminado' : c.de ? `Van ${c.van} de ${c.de} pagos` : c.quedan ? `Quedan ${c.quedan} ${c.quedan === 1 ? 'pago' : 'pagos'}${c.alMenos ? ' o más' : ''}` : `${c.pagos} ${c.pagos === 1 ? 'pago anotado' : 'pagos anotados'}`);
function tarjetaCr(c) {
  const T = tipoCr(c.tipo), pc = pcCr(c);
  return `<button class="tarjeta cred cr-${c.tipo}" data-acc="verCredito" data-g="${esc(c.g)}"><span class="arriba"><span class="cr-ic">${ic(T.ic)}</span><span class="cr-n"><b>${esc(c.n)}</b><small>${c.acabo ? 'Ya no hay pagos' : c.sigue ? `Siguiente: ${esc(fDia(c.sigue))}` : 'Cada mes'}</small></span><span class="cr-m"><b class="num">${fmt(c.cuota)}</b><small>al mes</small></span></span>
    ${pc || c.de ? `<span class="tope"><i style="width:${Math.max(2, Math.min(100, pc)).toFixed(1)}%"></i></span>` : ''}<span class="abajo"><span>${pieCr(c)}</span><span>${c.falta ? `Faltan ${c.masMenos ? 'unos ' : ''}<b class="num">${fmt(c.falta)}</b>${c.linea && !c.aprox ? ` de ${fmt(c.linea)}` : ''}` : c.acabo ? '' : 'Completar'}</span></span></button>`;
}
function bloqueDeudas(siempre) {
  const C = creditos(); if (!C.length && !siempre) return '';
  return `<div class="seccion"><h2>Créditos</h2><button class="enlace" data-acc="nuevaDeuda">Agregar</button></div>${C.length ? C.map(tarjetaCr).join('') : `<button class="tarjeta dato" data-acc="nuevaDeuda"><span class="cat-ic" style="--c:${CATS.creditos.c}">${ic('cr-auto')}</span><span><b>¿Pagas un coche, una casa o un préstamo?</b><small>Agrégalo y te digo cuánto te falta</small></span>${ic('i-der')}</button>`}`;
}
const chipsCr = (tipo, acc, g) => `<div class="tipos-cr" role="group" aria-label="Tipo de crédito">${Object.entries(TIPOS_CR).map(([k, t]) => `<button type="button" class="${k === tipo ? 'on' : ''}" aria-pressed="${k === tipo}" data-acc="${acc}" data-v="${k}" ${g ? `data-g="${esc(g)}"` : ''}>${ic(t.ic)}<span>${t.n}</span></button>`).join('')}</div>`;
/* El de fin de mes que cayó el día 1 es del mes anterior. */
const mesCr = (f, dia) => (dia >= 25 && +f.slice(8) <= 7 ? mesMas(mesDe(f), -1) : mesDe(f));
/* Todos los pagos, del último al primero, con su número. El que ningún correo avisó se dice, no se esconde. */
function pagosCr(c) {
  const out = []; let n = c.van, ant = null;
  for (const m of [...c.M].sort((a, b) => b.f.localeCompare(a.f))) {
    if (ant && n != null) {
      const salto = Math.max(1, Math.round(difDias(fecha(m.f), fecha(ant)) / 30.4));
      for (let i = 1; i < salto && n - i > 0; i++) out.push({ n: n - i, k: mesMas(mesDe(ant.slice(8) < '08' ? iso(sumaDias(fecha(ant), -8)) : ant), -i) });
      n = Math.max(1, n - salto);
    }
    out.push({ n, m, k: mesDe(m.f) }); ant = m.f;
  }
  return out;
}
function histCr(c) {
  const P = pagosCr(c); if (!P.length) return '';
  const fila = (p) => (p.m ? `<button class="fila" data-acc="detalle" data-id="${esc(p.m.id)}"><span class="cuerpo"><span class="t1">${p.n ? `Pago ${p.n}` : 'Pago'}</span><span class="t2">${esc(fDia(p.m.f))} ${p.m.f.slice(0, 4)}</span></span><span class="monto num">${fmt2(p.m.bruto || p.m.m)}</span></button>`
    : `<div class="fila"><span class="cuerpo"><span class="t1 texto-2">Pago ${p.n}</span><span class="t2">${esc(cap(fMes(p.k)))} · ningún correo lo avisó</span></span></div>`);
  const A = [...new Set(P.map((p) => p.k.slice(0, 4)))];
  return `<h4>Historial de pagos</h4>${A.map((a, i) => { const L = P.filter((p) => p.k.slice(0, 4) === a); return `<details class="viejas" ${i ? '' : 'open'}><summary>${a} · ${fmt(L.reduce((s, p) => s + (p.m ? p.m.bruto || p.m.m : 0), 0))}</summary><div class="tarjeta plana lisa">${L.map(fila).join('')}</div></details>`; }).join('')}`;
}
function hojaCredito(g) {
  const c = creditos().find((x) => x.g === g); if (!c) return hojaDeuda();
  const f = (n, v, d) => `<div class="mosaico plano"><div class="et">${n}</div><div class="va num">${v}</div><div class="de">${d}</div></div>`, K = Array.from({ length: 12 }, (_, i) => mesMas(mesDe(iso(hoy())), i - 11)), V = K.map((k) => suma(c.M.filter((m) => mesCr(m.f, c.dia) === k)));
  abrirHoja(`${cabHoja(c.n)}
    <div class="cr-cima cr-${c.tipo}"><span class="cr-ic">${ic(tipoCr(c.tipo).ic)}</span><div><small>${c.acabo ? 'Terminado' : c.falta ? `Te falta pagar${c.masMenos ? ', más o menos' : ''}` : 'Pagas cada mes'}</small><b class="num">${fmt(c.falta || c.cuota)}</b></div>${c.de ? `<div class="cr-ani" style="--pc:${pcCr(c).toFixed(1)}"><b class="num">${c.van}</b><small>de ${c.de}</small></div>` : ''}</div>
    <div class="mosaicos">${c.falta ? f('Cada mes', fmt(c.cuota), c.dia ? `cerca del día ${c.dia}` : '') : f('Cobro', c.dia ? `Día ${c.dia}` : '—', 'más o menos')}${f('Siguiente', c.sigue ? esc(fDia(c.sigue)) : '—', c.quedan ? `quedan ${c.quedan} ${c.quedan === 1 ? 'pago' : 'pagos'}${c.alMenos ? ' o más' : ''}` : '')}
      ${f('Has pagado', fmt(c.pagado), `${c.pagos} ${c.pagos === 1 ? 'pago anotado' : 'pagos anotados'}`)}${f('Terminas en', c.fin ? esc(MESES[+c.fin.slice(5, 7) - 1] + ' ' + c.fin.slice(0, 4)) : '—', c.fin ? (c.alMenos ? 'o después, por los intereses' : '') : 'dime cuántos faltan')}</div>
    ${c.falta == null || c.aprox ? `<button class="tarjeta dato corte-falta" data-acc="editarCredito" data-g="${esc(g)}"><span class="cat-ic" style="--c:var(--dato)">${ic('i-regla')}</span><span><b>${c.aprox ? '¿Sabes cuánto debes hoy?' : '¿Cuánto te falta?'}</b><small>${c.aprox ? 'Calculé con tus mensualidades; el saldo real suele ser menor' : 'Escríbelo o sube su estado de cuenta'}</small></span>${ic('i-der')}</button>` : ''}
    ${bloqueLineaCr(c)}
    ${V.some(Boolean) ? `<div class="tarjeta lisa" style="background:var(--sup-2)">${graficaColumnas(K.map((k, i) => ({ et: MESES[+k.slice(5) - 1], tip: cap(fMes(k)), v: V[i], actual: true })), { alto: 130 })}</div>` : ''}
    ${histCr(c)}
    <h4>¿Qué tipo de crédito es?</h4>${chipsCr(c.tipo, 'tipoCredito', g)}
    <div class="dos" style="margin-top:16px"><button class="btn" data-acc="editarCredito" data-g="${esc(g)}">Cambiar datos</button><button class="btn" data-acc="traerHistorial">Subir su estado</button></div>
    <button class="btn ancho liso peligro" data-acc="quitarCredito" data-g="${esc(g)}">${c.solo ? 'No es un crédito' : 'Quitar'}</button>`);
}
function hojaDeuda(id, g) {
  const c = creditos().find((y) => (g ? y.g === g : id && y.id === id)) || null; E.crTipo = c ? c.tipo : 'automotriz'; const v = (x) => (x || x === 0 ? esc(x) : '');
  abrirHoja(`${cabHoja(c ? c.n : 'Agregar crédito')}<div id="crTipos">${chipsCr(E.crTipo, 'elegirTipoCr')}</div>
    <div class="dos"><label class="campo"><span>Pagas cada mes</span><input id="deC" inputmode="decimal" value="${v(c && c.cuota)}" placeholder="$0" autocomplete="off"></label><label class="campo"><span>El día</span><input id="deD" inputmode="numeric" value="${v(c && c.dia)}" placeholder="15" autocomplete="off"></label></div>
    <div class="dos"><label class="campo"><span>Pagos que te faltan</span><input id="deQ" inputmode="numeric" value="${v(c && c.quedan)}" placeholder="Si lo sabes" autocomplete="off"></label><label class="campo"><span>Cuánto debes hoy</span><input id="deF" inputmode="decimal" value="${v(c && !c.aprox ? c.falta : '')}" placeholder="Si lo sabes" autocomplete="off"></label></div>
    <div class="dos"><label class="campo"><span>Cuánto te autorizaron</span><input id="deL" inputmode="decimal" value="${v((c && c.linea) || '')}" placeholder="Línea o préstamo" autocomplete="off"></label><label class="campo"><span>Tasa anual %</span><input id="deT" inputmode="decimal" value="${v((c && c.tasa) || '')}" placeholder="Si la sabes" autocomplete="off"></label></div>
    <label class="campo"><span>Nombre</span><input id="deN" value="${esc(c ? c.n : '')}" placeholder="${esc(tipoCr(E.crTipo).t)}" maxlength="40" autocomplete="off"></label>
    <p class="texto-3 peq">Cada pago se descuenta solo. Si das uno extra, corrige aquí cuánto debes.</p>
    <button class="btn primario ancho" data-acc="guardarDeuda" data-id="${esc(c ? c.id : '')}" data-g="${esc(c ? c.g : '')}">Guardar</button>${c && c.id ? `<button class="btn ancho liso peligro" data-acc="quitarCredito" data-g="${esc(c.g)}">Quitar</button>` : c ? '' : '<button class="btn ancho liso" data-acc="traerHistorial">Mejor subo su estado de cuenta</button>'}`);
}
/* Desde cualquier cobro: «esto es un crédito». */
const bloqueEsCredito = (m) => (m.tipo === 'deposito' || m.tipo === 'retiro' || m.msi || m.trozo ? '' : m.credito ? `<h4>¿Qué tipo de crédito es?</h4>${chipsCr(m.sub_cr, 'tipoCredito', m.credito)}<button class="btn ancho" data-acc="verCredito" data-g="${esc(m.credito)}" style="margin-bottom:12px">Ver este crédito</button>` : '');

/* ── Estado de cuenta de un crédito ─────────────────────────────────────── */
/* El monto de un rótulo: a su derecha o en el renglón de abajo. */
function valorDe(R, re, entero) {
  for (let i = 0; i < R.length; i++) {
    const cel = R[i], j = cel.findIndex((c) => re.test(sinAc(c.s))); if (j < 0) continue;
    if (entero) { const s = sinAc(cel.slice(j).map((c) => c.s).join(' ')), x = s.slice(s.search(re)).replace(re, ' ').match(/(\d{1,3})(?![\d.,]*\d)/); if (x) return +x[1]; const y = R[i + 1] && [...R[i + 1]].sort((a, b) => Math.abs(a.x - cel[j].x) - Math.abs(b.x - cel[j].x))[0], z = y && y.s.match(/^(\d{1,3})(?:\s|$)/); if (z) return +z[1]; continue; }
    const n = montosDe(cel).nums.filter((z) => z.x >= cel[j].x)[0]; if (n) return n.v;
    const ab = R[i + 1] && montosDe(R[i + 1]); if (ab && ab.nums.length) return ab.nums.sort((a, b) => Math.abs((a.x + a.x2) / 2 - (cel[j].x + cel[j].x2) / 2) - Math.abs((b.x + b.x2) / 2 - (cel[j].x + cel[j].x2) / 2))[0].v;
  }
  return null;
}
function leerPrestamo(R, bajo, todo, per, banco, archivo) {
  if (/pago para no generar intereses|limite de credito|compras y cargos diferidos|\bclabe\b.*saldo promedio|detalle de movimientos realizados/.test(todo)) return null;
  const señas = [/saldo insoluto|capital insoluto|saldo de(?:l)? capital/, /(?:numero|no\.?|num\.?) de (?:credito|prestamo|contrato)/, /mensualidad|pago mensual|erogacion|amortizacion/, /plazo/, /(?:monto|importe) (?:original |total |inicial )?del credito|credito (?:original|otorgado)/, /(?:pago|recibo|mensualidad)\w* ?(?:numero|num\.?|no\.?)?:? ?\d{1,3} (?:de|\/) \d{1,3}/, /seguro de (?:vida|danos|auto|desempleo)/, /tasa (?:de interes )?(?:ordinaria|anual|fija)/, /(?:credito|prestamo)s? (?:de |al )?(?:auto|hipotec|personal|nomina|consumo|simple|vivienda)/].filter((r) => r.test(todo)).length;
  if (señas < 4) return null;
  const tipo = (DICE_CR.map(([re, t]) => [(todo.match(new RegExp(re.source, 'g')) || []).length, t]).sort((a, b) => b[0] - a[0])[0]), auto = /vehiculo|automovil|no\.? de serie|\bvin\b|enganche|seguro de auto/.test(todo), casa = /vivienda|inmueble|seguro de danos|avaluo|hipotec/.test(todo);
  const x = todo.match(/(?:pago|recibo|mensualidad|amortizacion|parcialidad)\w*[^\d$]{0,22}(\d{1,3})\s*(?:de|\/)\s*(\d{1,3})(?![\d.,/-])/), de = (x && +x[2]) || valorDe(R, /plazo(?: (?:total|original|del credito|contratado|en meses))?:?/, true) || 0;
  let van = x ? +x[1] : valorDe(R, /(?:pagos|mensualidades|amortizaciones) (?:realizad[oa]s|efectuad[oa]s|cubiert[oa]s|pagad[oa]s)/, true); const porPagar = valorDe(R, /(?:pagos|mensualidades|amortizaciones|plazo) (?:pendientes|por (?:pagar|vencer)|restantes?|remanente)/, true); if (van == null && porPagar != null && de) van = de - porPagar;
  const num = (todo.match(/(?:numero|no\.?|num\.?) de (?:credito|prestamo|contrato):?\s*([\d -]{6,26})/) || [])[1] || (String(archivo).match(/^(\d{10,20})_20\d{4}/) || [])[1] || '', ta = todo.match(/tasa[^%\d]{0,60}(\d{1,2}(?:\.\d{1,4})?) ?%/);
  const falta = valorDe(R, /saldo insoluto(?: (?:de capital|del principal|al corte|actual))?|capital insoluto|saldo (?:total )?(?:del|de) (?:capital|credito|principal)|saldo (?:final|al corte|actual|deudor)/), cuota = valorDe(R, /(?:total |monto |importe )?(?:a pagar|del pago)|pago (?:mensual|total|del mes|requerido)|mensualidad(?: total| del mes)?$|erogacion mensual|monto de la mensualidad/), total = valorDe(R, /(?:monto|importe) (?:original |total |inicial )?(?:del|de) (?:credito|prestamo)|credito (?:original|otorgado)|monto (?:otorgado|dispuesto|original)/), lim = todo.match(new RegExp(`(?:fecha limite de pago|pagar antes del?|vencimiento)[^\\d]{0,25}(${FECHA_RE})`)), f = lim && fechaCon(lim[1], iso(sumaDias(fecha(per.fin || iso(hoy())), 45)));
  if (!falta && !cuota && !de) return null;
  return { banco, tipo: tipo[0] ? tipo[1] : auto ? 'automotriz' : casa ? 'hipotecario' : 'otro', num: num.replace(/\D/g, '').slice(-4), falta: falta || 0, cuota: cuota || 0, total: total || 0, tasa: ta && +ta[1] < 100 ? +ta[1] : 0, van: van != null && de && van <= de ? (x && f && per.fin && f > per.fin && van > 0 ? van - 1 : van) : null, de: de >= 2 && de <= 480 ? de : 0, dia: f ? +f.slice(8) : 0, al: per.fin || iso(hoy()) };
}
/* Lo que dijo el estado de cuenta completa el crédito que ya se conocía. */
function ponerPrestamo(p) {
  const C = creditos(), c = C.find((x) => p.num && x.num === p.num) || C.find((x) => x.banco === p.banco && x.tipo === p.tipo) || C.filter((x) => x.banco === p.banco && x.solo)[0], x = c && c.x; if (x && x.al > p.al) return c.n;
  const g = c ? c.g : claveCr(p.banco || 'x', p.tipo), y = { ...(x || { id: idNuevo(), n: '' }), g, tipo: (c && (E.aj.creditoTipo || {})[g]) || (p.tipo === 'otro' && c ? c.tipo : p.tipo), banco: p.banco, falta: p.falta || (x && x.falta) || 0, cuota: p.cuota || (x && x.cuota) || 0, dia: p.dia || (x && x.dia) || 0, total: Math.max(p.total, p.falta, (x && x.total) || 0), tasa: p.tasa || (x && x.tasa) || 0, num: p.num || (x && x.num) || '', al: p.al, ...(p.de && p.van != null ? { van: p.van, de: p.de, vanAl: p.al } : {}) };
  E.aj.deudas = [...(E.aj.deudas || []).filter((z) => z.id !== y.id), y]; if (p.total && !(E.aj.lineasCr || {})[g]) { crea(E.aj, 'lineasCr', {}); E.aj.lineasCr[g] = p.total; } E.creds = null; return y.n || nombreCr(y.tipo, quienCr(y.banco));
}

const ACC_CREDITOS = {
  nuevaDeuda: () => hojaDeuda(), editarDeuda: (d) => hojaDeuda(d.id), editarCredito: (d) => hojaDeuda('', d.g), verCredito: (d) => hojaCredito(d.g),
  verCreditos: (d) => { E.verCr = d.v === '1'; repintar(); },
  elegirTipoCr: (d) => { E.crTipo = d.v; $('#crTipos').innerHTML = chipsCr(d.v, 'elegirTipoCr'); $('#deN').placeholder = tipoCr(d.v).t; },
  tipoCredito: (d) => { conDeshacer(tipoCr(d.v).t, () => { crea(E.aj, 'creditoTipo', {}); E.aj.creditoTipo[d.g] = d.v; for (const x of E.aj.deudas || []) if (x.g === d.g) x.tipo = d.v; }); hojaCredito(d.g); },
  guardarDeuda: (d) => {
    const n = $('#deN').value.trim(), falta = numero($('#deF').value) || 0, cuota = numero($('#deC').value), dia = parseInt($('#deD').value, 10), linea = redondo(Math.max(0, numero($('#deL').value) || 0)), q = parseInt($('#deQ').value, 10);
    // Si ya lo había detectado, es el mismo: se completa en vez de repetirlo.
    const c = creditos().find((x) => (d.g ? x.g === d.g : x.solo && x.tipo === E.crTipo && !x.acabo && Math.abs(x.cuota - cuota) <= cuota * 0.08));
    if (!(cuota > 0) || !(dia >= 1 && dia <= 31)) { avisar('Falta cuánto pagas cada mes o el día'); return; }
    if (falta / cuota > 480 || q > 480) { avisar('Con ese pago tardarías más de 40 años: revisa las cantidades'); return; }
    conDeshacer('Crédito guardado', () => {
      const v = c && c.x, van = c && c.van != null ? c.van : c ? c.pagos : 0, h = iso(hoy()), auto = nombreCr(E.crTipo, c ? quienCr(c.banco) : '');
      const x = { ...(v || {}), ...(c && dia === c.dia ? {} : { diaMio: 1 }), id: (v && v.id) || idNuevo(), n: n || (c ? '' : auto), tipo: E.crTipo, cuota, dia, falta, al: h, tasa: Math.min(99, Math.max(0, numero($('#deT').value) || 0)), total: Math.max(falta, (v && v.total) || 0), ...(c && !c.g.startsWith('id:') ? { g: c.g, banco: c.banco } : {}), ...(q >= 0 ? { van, de: van + q, vanAl: h } : {}) };
      if (c && n === c.n && !(v && v.n)) x.n = ''; if (!(q >= 0)) { delete x.van; delete x.de; } if (c) { crea(E.aj, 'creditoTipo', {}); E.aj.creditoTipo[c.g] = E.crTipo; }
      E.aj.deudas = [...(E.aj.deudas || []).filter((y) => y.id !== x.id), x]; if (linea !== (c ? c.linea : 0)) { crea(E.aj, 'lineasCr', {}); E.aj.lineasCr[x.g || `id:${x.id}`] = linea; }
    });
  },
  quitarCredito: (d) => conDeshacer('Quitado de tus créditos', () => {
    const c = creditos().find((x) => x.g === d.g); if (c && c.x) E.aj.deudas = E.aj.deudas.filter((x) => x.id !== c.x.id);
    if (c && !c.g.startsWith('id:')) { crea(E.aj, 'sinCredito', {}); E.aj.sinCredito[c.g] = 1; if (c.solo) { crea(E.aj, 'credito', {}); for (const m of c.M) E.aj.credito[m.k] = 0; } }
  }),
};
