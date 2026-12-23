/* Mis Finanzas — traer movimientos de un archivo (CSV, Excel) y pegar un aviso del banco.
   El archivo se lee en el teléfono: a la cuenta sólo suben fecha, concepto y monto. */
'use strict';
const sinAc = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

/* ── Leer el archivo → filas de celdas ──────────────────────────────────── */
function leerCSV(t) {
  t = t.replace(/^\ufeff/, '');
  const cab = t.split(/\r?\n/, 25).join('\n'), sep = [',', ';', '\t', '|'].map((c) => [cab.split(c).length, c]).sort((a, b) => b[0] - a[0])[0][1];
  const filas = []; let fila = [], c = '', dentro = false;
  for (let i = 0; i < t.length; i++) {
    const x = t[i];
    if (dentro) { if (x !== '"') c += x; else if (t[i + 1] === '"') { c += '"'; i++; } else dentro = false; } else if (x === '"' && !c.trim()) { dentro = true; c = ''; } else if (x === sep) { fila.push(c); c = ''; } else if (x === '\n') { fila.push(c); filas.push(fila); fila = []; c = ''; } else if (x !== '\r') c += x;
  }
  if (c || fila.length) { fila.push(c); filas.push(fila); }
  return filas;
}
async function leerXLSX(buf) {
  const v = new DataView(buf), td = new TextDecoder(); let fin = buf.byteLength - 22;
  while (fin >= 0 && v.getUint32(fin, true) !== 0x06054b50) fin--;
  if (fin < 0 || !window.DecompressionStream) throw new Error('No pude abrir este Excel. Guárdalo como CSV e intenta otra vez.');
  const arch = {}; let p = v.getUint32(fin + 16, true);
  for (let n = v.getUint16(fin + 10, true); n--;) {
    const ln = v.getUint16(p + 28, true), nom = td.decode(new Uint8Array(buf, p + 46, ln));
    arch[nom] = { m: v.getUint16(p + 10, true), t: v.getUint32(p + 20, true), real: v.getUint32(p + 24, true), en: v.getUint32(p + 42, true) };
    p += 46 + ln + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  const xml = async (nom) => {
    const a = arch[nom]; if (!a) return null;
    if (a.real > 6e7) throw new Error('El archivo es demasiado grande.');
    const ini = a.en + 30 + v.getUint16(a.en + 26, true) + v.getUint16(a.en + 28, true), datos = new Uint8Array(buf, ini, a.t);
    const t = a.m === 0 ? td.decode(datos) : await new Response(new Blob([datos]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
    return new DOMParser().parseFromString(t, 'application/xml');
  };
  const de = (n, e) => [...n.getElementsByTagNameNS('*', e)];
  const ss = await xml('xl/sharedStrings.xml'), textos = ss ? de(ss, 'si').map((x) => de(x, 't').map((y) => y.textContent).join('')) : [];
  let mejor = [];
  for (const nom of Object.keys(arch).filter((k) => /^xl\/worksheets\/[^/]+\.xml$/.test(k)).slice(0, 8)) { // la hoja con más renglones
    const filas = de(await xml(nom), 'row').map((r) => {
      const f = [];
      for (const c of de(r, 'c')) {
        const col = [...(c.getAttribute('r') || '').replace(/\d/g, '')].reduce((a, x) => a * 26 + x.charCodeAt(0) - 64, 0) - 1, t = c.getAttribute('t'), val = de(c, 'v')[0];
        f[col < 0 ? f.length : Math.min(col, 200)] = t === 'inlineStr' ? de(c, 't').map((y) => y.textContent).join('') : t === 's' ? textos[+val?.textContent] ?? '' : val ? val.textContent : '';
      }
      return Array.from(f, (x) => x ?? '');
    });
    if (filas.length > mejor.length) mejor = filas;
  }
  return mejor;
}
async function leerArchivo(a) {
  if (a.size > 12e6) throw new Error('El archivo es demasiado grande.');
  const buf = await a.arrayBuffer(), u = new Uint8Array(buf.slice(0, 8));
  if (u[0] === 0x50 && u[1] === 0x4b) return leerXLSX(buf);
  if (u[0] === 0x25 && u[1] === 0x50) throw new Error('Todavía no leo PDF. En la página de tu banco busca «Descargar en Excel» o «CSV».');
  if (u[0] === 0xd0 && u[1] === 0xcf) throw new Error('Es un Excel antiguo. Ábrelo y guárdalo como .xlsx o CSV.');
  let t; try { t = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch { t = new TextDecoder('windows-1252').decode(buf); }
  if (u[0] === 0xff && u[1] === 0xfe) t = new TextDecoder('utf-16le').decode(buf);
  if (/<table/i.test(t)) return [...new DOMParser().parseFromString(t, 'text/html').querySelectorAll('tr')].map((r) => [...r.children].map((c) => c.textContent.trim()));
  return leerCSV(t);
}

/* ── Entender las columnas ──────────────────────────────────────────────── */
const MES_N = { ene: 1, jan: 1, feb: 2, mar: 3, abr: 4, apr: 4, may: 5, jun: 6, jul: 7, ago: 8, aug: 8, sep: 9, set: 9, oct: 10, nov: 11, dic: 12, dec: 12 };
function aFecha(s, mesPrimero) {
  s = sinAc(s); let a, m, d, x;
  if ((x = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/))) [a, m, d] = [+x[1], +x[2], +x[3]];
  else if ((x = s.match(/^(\d{1,2})[-/. ](?:de )?([a-z]{3})[a-z]*\.?[-/. ]*(?:de(?:l)? )?(\d{2,4})/)) && MES_N[x[2]]) [a, m, d] = [+x[3], MES_N[x[2]], +x[1]];
  else if ((x = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})(?!\d)/))) [a, m, d] = mesPrimero ? [+x[3], +x[1], +x[2]] : [+x[3], +x[2], +x[1]];
  else if (/^\d{5}(\.\d+)?$/.test(s) && +s > 36500 && +s < 73000) { const f = new Date(Math.floor(+s - 25569) * 864e5); [a, m, d] = [f.getUTCFullYear(), f.getUTCMonth() + 1, f.getUTCDate()]; } else return null;
  if (a < 100) a += 2000;
  const f = new Date(a, m - 1, d);
  return a >= 2000 && f.getMonth() === m - 1 && f.getDate() === d ? iso(f) : null;
}
function aMonto(s) {
  s = String(s ?? '').replace(/[\s\u00a0]/g, ''); if (!/\d/.test(s)) return null;
  const neg = /^\(.*\)$/.test(s) || /-/.test(s) || /cr$/i.test(s); s = s.replace(/[^\d.,]/g, '');
  const c = s.lastIndexOf(','), p = s.lastIndexOf('.');
  if (c > p && s.length - c !== 4) s = s.replace(/\./g, '').replace(',', '.'); else s = s.replace(/,/g, '');
  const v = Math.round(parseFloat(s) * 100) / 100;
  return isNaN(v) ? null : neg ? -v : v;
}
const COLS = [
  ['f', /^(fecha|dia|date)|fecha/, /corte|limite|vencimiento/], ['h', /^(hora|time)/],
  ['c', /texto original|concepto|descripci|comercio|detalle|description|establecimiento|merchant|movimiento|beneficiario/, /tipo|fecha|numero|no\./],
  ['cargo', /cargo|retiro|debito|debit|egreso|gasto|salida/, /fecha|descrip|concepto/], ['abono', /abono|deposito|credito|credit|ingreso|entrada/, /fecha|descrip|concepto|limite|tarjeta/],
  ['m', /monto|importe|amount|cantidad|valor/], ['tipo', /^tipo|type/], ['tj', /tarjeta|terminacion|card/],
];
function entender(filas) {
  filas = filas.map((f) => f.map((c) => String(c ?? '').trim())).filter((f) => f.some(Boolean));
  let cab = -1; const col = {};
  for (let i = 0; i < Math.min(filas.length, 60) && cab < 0; i++) {
    const t = filas[i].map(sinAc);
    if (t.some((x) => /fecha|^dia$|date/.test(x) && x.length < 40) && t.some((x) => /monto|importe|amount|cantidad|cargo|retiro|abono|valor|debit/.test(x) && x.length < 40)) cab = i;
  }
  if (cab >= 0) {
    const t = filas[cab].map(sinAc), usadas = new Set();
    for (const [k, si, no] of COLS) {
      let j = k === 'c' ? t.findIndex((x) => x === 'texto original') : -1;
      if (j < 0) j = t.findIndex((x, n) => !usadas.has(n) && si.test(x) && !(no && no.test(x)));
      if (j >= 0) { col[k] = j; usadas.add(j); }
    }
  }
  const datos = filas.slice(cab + 1), ancho = Math.max(0, ...datos.slice(0, 200).map((f) => f.length));
  // Sin encabezados claros se adivina por lo que trae cada columna.
  const parte = (j, fn) => datos.slice(0, 200).filter((f) => fn(f[j] || '')).length;
  const mejor = (fn, fuera) => { let b = -1, n = 0; for (let j = 0; j < ancho; j++) if (!fuera.includes(j)) { const x = parte(j, fn); if (x > n) { n = x; b = j; } } return b; };
  if (col.f == null) col.f = mejor((x) => aFecha(x), []);
  if (col.m == null && col.cargo == null && col.abono == null) col.m = mejor((x) => /^[-($\s]*[\d,]+\.\d{2}\)?$/.test(x), [col.f]);
  if (col.c == null) { let b = -1, n = 0; for (let j = 0; j < ancho; j++) if (![col.f, col.m, col.cargo, col.abono].includes(j)) { const x = datos.slice(0, 200).reduce((a, f) => a + (/[a-z]{3}/i.test(f[j] || '') ? Math.min(40, f[j].length) : 0), 0); if (x > n) { n = x; b = j; } } col.c = b; }
  return { cab: cab >= 0 ? filas[cab] : null, datos, col, ancho };
}
const PAGO_TARJETA = /pago.{0,12}(gracias|recibido)|su pago|gracias por su pago/i;
function aMovimientos({ datos, col }, alReves) {
  const fechas = datos.map((f) => f[col.f] || ''), mesPrimero = fechas.some((x) => { const y = x.match(/^(\d{1,2})[-/.](\d{1,2})[-/.]\d{2,4}/); return y && +y[2] > 12; });
  const hoyS = iso(hoy()), sueltos = [];
  let fuera = 0, pagos = 0;
  for (const f of datos) {
    const fe = aFecha(f[col.f], mesPrimero), c = (f[col.c] || '').replace(/\s+/g, ' ').trim();
    let v = null, seguro = false; // seguro: el archivo dice si entra o sale
    if (col.cargo != null && aMonto(f[col.cargo])) { v = -Math.abs(aMonto(f[col.cargo])); seguro = true; } else if (col.abono != null && aMonto(f[col.abono])) { v = Math.abs(aMonto(f[col.abono])); seguro = true; } else if (col.m != null && col.m >= 0) v = aMonto(f[col.m]);
    if (!fe || !v || fe > hoyS) { if (fe || v) fuera++; continue; }
    const t = col.tipo != null ? sinAc(f[col.tipo]) : '';
    if (/deposito|abono|ingreso|credit|entrada/.test(t)) { v = Math.abs(v); seguro = true; } else if (/compra|cargo|retiro|debit|gasto|transfer|egreso/.test(t)) { v = -Math.abs(v); seguro = true; }
    const h = col.h != null ? (f[col.h] || '').match(/^(\d{1,2}):(\d{2})/) : null, tj = col.tj != null ? ((f[col.tj] || '').match(/(\d{3,4})\s*$/) || [])[1] : '';
    sueltos.push({ f: fe, h: h ? `${h[1].padStart(2, '0')}:${h[2]}` : '', c, v, seguro, t, tj: tj || '' });
  }
  // Sin decirlo el archivo: lo que más se repite son gastos (en tarjeta de crédito vienen en positivo).
  const dud = sueltos.filter((x) => !x.seguro), voltear = dud.filter((x) => x.v > 0).length > dud.length / 2;
  const filas = [];
  for (const x of sueltos) {
    const v = (x.seguro || !voltear ? x.v : -x.v) * (alReves ? -1 : 1);
    if (v > 0 && PAGO_TARJETA.test(x.c)) { pagos++; continue; } // pagar tu tarjeta no es un ingreso
    const tipo = v > 0 ? 'deposito' : /retiro.*(cajero|atm|efectivo)|disposicion|^retiro$/.test(sinAc(x.c)) || /^retiro/.test(x.t) && col.tipo != null && col.cargo == null ? 'retiro' : /transfer|spei/.test(`${sinAc(x.c)} ${x.t}`) ? 'transferencia' : 'compra';
    filas.push({ f: x.f, h: x.h, m: Math.abs(v), tipo, c: x.c || (tipo === 'deposito' ? 'DEPÓSITO' : ''), tj: x.tj });
  }
  // Lo que ya anotaste a mano tampoco se repite.
  const mano = (E.aj.manuales || []).map((m) => `${m.f}|${m.m}|${m.tipo === 'deposito'}`); let aMano = 0;
  const libres = filas.filter((x) => { const i = mano.indexOf(`${x.f}|${x.m}|${x.tipo === 'deposito'}`); if (i < 0) return true; mano.splice(i, 1); aMano++; return false; });
  return { filas: libres, fuera, pagos, aMano };
}

/* ── Pantallas ──────────────────────────────────────────────────────────── */
function hojaImportar() {
  E.imp = null;
  abrirHoja(`${cabHoja('Traer de Excel o del banco')}
    <p class="texto-2" style="margin-top:0">Descarga tus movimientos en la página de tu banco como <b>Excel</b> o <b>CSV</b>, o usa el archivo de otra app. Reconozco las columnas y no repito lo que ya tienes.</p>
    <label class="btn primario ancho" for="impArch">Elegir archivo</label><input id="impArch" class="solo-lector" type="file" accept=".csv,.txt,.tsv,.xlsx,.xls,text/csv,text/plain,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel">
    ${errorHoja()}<p class="texto-3 peq" style="margin:14px 0 0">El archivo se lee aquí. A tu cuenta sólo suben fecha, concepto, monto y los últimos números de la tarjeta.</p>`);
  $('#impArch').addEventListener('change', async (e) => {
    const a = e.target.files[0]; if (!a) return;
    decirError('');
    try {
      const x = entender(await leerArchivo(a));
      if (!x.datos.length) throw new Error('El archivo está vacío.');
      E.imp = { ...x, alReves: false }; pintarImportar();
    } catch (err) { decirError(err.message || 'No pude leer el archivo.'); e.target.value = ''; }
  });
}
function pintarImportar() {
  const I = E.imp, R = aMovimientos(I, I.alReves); I.R = R;
  const g = R.filas.filter((x) => x.tipo !== 'deposito'), d = R.filas.filter((x) => x.tipo === 'deposito'), fs = R.filas.map((x) => x.f).sort();
  const opc = (k, nada) => `${nada ? '<option value="">No viene</option>' : ''}${Array.from({ length: I.ancho }, (_, j) => `<option value="${j}" ${I.col[k] === j ? 'selected' : ''}>${esc((I.cab && I.cab[j]) || `Columna ${j + 1}`).slice(0, 40)}</option>`).join('')}`;
  const partes = [R.pagos && `${R.pagos} ${R.pagos === 1 ? 'pago' : 'pagos'} de tu tarjeta, porque no ${R.pagos === 1 ? 'es ingreso' : 'son ingresos'}`, R.aMano && `${R.aMano} que ya anotaste a mano`, R.fuera && `${R.fuera} ${R.fuera === 1 ? 'renglón' : 'renglones'} sin fecha o monto`].filter(Boolean);
  abrirHoja(`${cabHoja('Revisa antes de agregar')}
    ${R.filas.length ? `<div class="imp-res"><div><b>${g.length}</b><span>${g.length === 1 ? 'gasto' : 'gastos'} · ${fmt(suma(g))}</span></div><div><b>${d.length}</b><span>${d.length === 1 ? 'ingreso' : 'ingresos'} · ${fmt(suma(d))}</span></div></div>
    <p class="texto-3 peq" style="margin:10px 2px">Del ${esc(fDiaLargo(fs[0]))} al ${esc(fDiaLargo(fs[fs.length - 1]))}.${partes.length ? ` No incluyo ${partes.join('; ')}.` : ''}</p>
    <div class="tarjeta plana lista-aj imp-muestra">${R.filas.slice(0, 5).map((x) => `<div class="item"><span class="cuerpo">${esc(bonito(x.c) || 'Sin nombre')}<div class="texto-3 peq">${esc(fDia(x.f))}</div></span><b class="${x.tipo === 'deposito' ? 'baja' : ''}">${x.tipo === 'deposito' ? '+' : ''}${fmt2(x.m)}</b></div>`).join('')}</div>`
    : '<p class="sube">No encontré movimientos. Dime cuál columna es cada cosa:</p>'}
    <details ${R.filas.length ? '' : 'open'} style="margin:12px 0"><summary class="texto-2 peq" style="cursor:pointer;padding:6px 2px">¿Algo no cuadra?</summary>
      <label class="campo"><span>Fecha</span><select data-imp="f">${opc('f')}</select></label><label class="campo"><span>Concepto</span><select data-imp="c">${opc('c')}</select></label>
      ${I.col.cargo != null || I.col.abono != null ? `<div class="dos"><label class="campo"><span>Lo que sale</span><select data-imp="cargo">${opc('cargo', 1)}</select></label><label class="campo"><span>Lo que entra</span><select data-imp="abono">${opc('abono', 1)}</select></label></div>` : `<label class="campo"><span>Monto</span><select data-imp="m">${opc('m')}</select></label>`}
      <button class="btn ancho" data-acc="impVoltear">Gastos e ingresos están al revés</button></details>
    <button class="btn primario ancho" data-acc="impGuardar" ${R.filas.length ? '' : 'disabled'}>Agregar ${R.filas.length.toLocaleString('es-MX')} movimientos</button>${errorHoja()}`);
  document.querySelectorAll('[data-imp]').forEach((s) => s.addEventListener('change', () => { if (s.value === '') delete I.col[s.dataset.imp]; else I.col[s.dataset.imp] = +s.value; pintarImportar(); }));
}
async function recargarMovs() { await cargarTodo(); repintar(); }

function hojaPegar(texto = '') {
  abrirHoja(`${cabHoja('Pegar un aviso del banco')}
    <p class="texto-2" style="margin-top:0">Copia el mensaje o la notificación de cualquier banco y pégalo aquí. Yo saco el monto y el comercio.</p>
    <label class="campo"><span>Aviso</span><textarea id="pgTexto" rows="5" maxlength="2000" placeholder="Compra por $120.00 en OXXO con tu tarjeta *1234">${esc(texto)}</textarea></label>
    <button class="btn primario ancho" data-acc="pegarGuardar">Anotar</button>${errorHoja()}`);
  if (!texto) setTimeout(() => $('#pgTexto') && $('#pgTexto').focus(), 250);
}
/* Android: «Compartir» un mensaje con la app. El service worker lo guarda en el teléfono; nunca va en la dirección. */
async function textoCompartido() {
  try { const c = await caches.open('mf-compartido'), r = await c.match('texto'); if (!r) return ''; const t = await r.text(); await c.delete('texto'); return t.slice(0, 2000); } catch { return ''; }
}

const ACC_IMPORTAR = {
  importar: hojaImportar,
  pegar: () => hojaPegar(),
  impVoltear: () => { E.imp.alReves = !E.imp.alReves; pintarImportar(); },
  impGuardar: (d, b) => ocupado(b, async () => {
    b.textContent = 'Agregando…';
    let tot;
    try {
      if (E.imp.R.filas.length > 5000) throw new Error('Son más de 5,000 movimientos. Divide el archivo, por ejemplo por año.');
      tot = await llamar('importar', { filas: E.imp.R.filas });
    } catch (e) { b.textContent = 'Intentar otra vez'; throw e; }
    E.imp = null; cerrarHoja(); await recargarMovs();
    const ya = tot.repetidos ? ` ${tot.repetidos.toLocaleString('es-MX')} ya ${tot.repetidos === 1 ? 'estaba' : 'estaban'}.` : '';
    avisar(tot.nuevos ? `${tot.nuevos.toLocaleString('es-MX')} movimientos agregados.${ya}` : `No había nada nuevo.${ya}`, tot.nuevos ? async () => {
      try { await llamar('importar', { deshacer: tot.lote }); await recargarMovs(); avisar('Se quitaron'); } catch (e) { avisar(e.message); }
    } : null, 9000);
  }),
  pegarGuardar: (d, b) => ocupado(b, async () => {
    const texto = $('#pgTexto').value.trim();
    if (!texto) { $('#pgTexto').focus(); throw new Error('Pega primero el aviso.'); }
    const r = await llamar('importar', { texto });
    if (!r.id) throw new Error(r.estado === 'rechazado' ? 'Ese pago fue rechazado: no lo anoté.' : 'No encontré una compra o un retiro en ese texto. Puedes anotarlo a mano con el botón +.');
    cerrarHoja(); await recargarMovs();
    if (r.estado === 'nuevo') { hojaDetalle(r.id); avisar('Anotado'); } else avisar('Ese pago ya estaba anotado');
  }),
};
