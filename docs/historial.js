/* Mis Finanzas — traer tu historial: PDF del banco, fotos o capturas, Excel, listas y estados de cuenta en tu correo.
   Los archivos se abren en el teléfono; a tu cuenta sólo suben fecha, concepto, monto y los últimos números de la tarjeta. */
'use strict';

/* ── Leer imágenes ──────────────────────────────────────────────────────── */
let ojo = null, ojoT = null;
async function lectorImagenes() {
  clearTimeout(ojoT);
  if (!ojo) {
    const T = await import('./vendor/ojo/tesseract.esm.min.js').catch(() => { throw new Error('No pude abrir el lector de imágenes. Revisa tu internet.'); });
    const dir = new URL('vendor/ojo/', location.href.split(/[?#]/)[0]).href;
    ojo = await (T.createWorker || T.default.createWorker)('spa', 1, { workerPath: `${dir}worker.min.js`, corePath: dir.slice(0, -1), langPath: dir.slice(0, -1), workerBlobURL: false, gzip: true });
    await ojo.setParameters({ tessedit_pageseg_mode: '6', preserve_interword_spaces: '1' });
  }
  return ojo;
}
const soltarOjo = () => { clearTimeout(ojoT); ojoT = setTimeout(() => { if (ojo) ojo.terminate(); ojo = null; }, 60000); };
const arreglaNum = (s) => s.replace(/^([+-]?)[S§](?=\d)/, '$1$$').replace(/^([+-]?\$?\d{1,3}(?:[.,]\d{3})*)[.,](\d{2})$/, (x, a, b) => `${a.replace(/\./g, ',')}.${b}`).replace(/^—/, '-');
/* Un lienzo → lo mismo que da un PDF: cada palabra con su lugar. */
async function verLienzo(c, minimo = 25) {
  const { data } = await (await lectorImagenes()).recognize(c, {}, { blocks: true, text: false }), out = [];
  for (const b of data.blocks || []) for (const p of b.paragraphs) for (const l of p.lines) {
    const h = Math.max(6, l.bbox.y1 - l.bbox.y0);
    for (const w of l.words) if (w.confidence > minimo && w.text.trim()) out.push({ s: arreglaNum(w.text.trim()), x: w.bbox.x0, y: -(l.bbox.y0 + l.bbox.y1) / 2, w: w.bbox.x1 - w.bbox.x0, h: h * 0.8 });
  }
  return out;
}
const aImagen = (a) => new Promise((si, no) => { const r = new FileReader(); r.onerror = no; r.onload = () => { const i = new Image(); i.onload = () => si(i); i.onerror = no; i.src = r.result; }; r.readAsDataURL(a); });
async function verFoto(a) {
  const i = await aImagen(a).catch(() => { throw new Error('No pude abrir esa imagen. Prueba con una captura de pantalla.'); });
  const k = Math.min(4, Math.max(1700 / i.naturalWidth, 0.2)), alto = i.naturalHeight * k, c = document.createElement('canvas');
  c.width = Math.round(i.naturalWidth * k); const pags = [];
  for (let y = 0; y < alto; y += 3200) { // las capturas largas se leen por partes, con un traslape
    c.height = Math.round(Math.min(3300, alto - y)); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high';
    x.drawImage(i, 0, -y, c.width, alto); oscuroAClaro(x, c); pags.push(await verLienzo(c));
  }
  c.width = c.height = 1; soltarOjo(); return pags;
}
/* Pantalla oscura: se invierte para que las letras queden negras. */
function oscuroAClaro(x, c) {
  const d = x.getImageData(0, 0, c.width, c.height), p = d.data; let s = 0, n = 0;
  for (let i = 0; i < p.length; i += 4 * 97) { s += p[i] + p[i + 1] + p[i + 2]; n += 3; }
  if (s / n > 110) return;
  for (let i = 0; i < p.length; i += 4) { p[i] = 255 - p[i]; p[i + 1] = 255 - p[i + 1]; p[i + 2] = 255 - p[i + 2]; }
  x.putImageData(d, 0, 0);
}

/* ── Cualquier archivo → movimientos ────────────────────────────────────── */
const deLista = (L) => { const R = aMovimientos(entender([['Fecha', 'Concepto', 'Monto'], ...L]), false); return { filas: R.filas, pagos: R.pagos, banco: '', tj: '', credito: false, cuadra: null, lista: true }; };
function deRenglones(R, nombre) {
  const e = leerEstado(R, nombre); if (e.estado || (e.filas.length && !e.suelto)) return e; // un estado de cuenta nunca se lee como lista: sus totales parecerían compras
  const l = leerLista(R.map((c) => c.map((x) => x.s).join(' ')).join('\n')); return l.length > e.filas.length ? { ...e, ...deLista(l), banco: e.banco, tj: e.tj } : e;
}
async function leerPDF(buf, nombre, clave, avance) {
  const pags = await abrirPdf(buf, clave), texto = pags.reduce((a, p) => a + p.length, 0);
  let e = texto > 30 ? deRenglones(aRenglones(pags), nombre) : null;
  if (e && (e.filas.length || e.prestamo) && !(e.estado && e.cuadra === false)) return e;
  // Escaneado (o con letras que no se dejan copiar): se lee como imagen.
  const im = []; let n = 0;
  await pintarPdf(buf, clave, 12, async (c, tot) => { avance(`Leyendo la página ${++n} de ${tot} como imagen…`); im.push(await verLienzo(c)); }); soltarOjo();
  const v = deRenglones(aRenglones(im), nombre); if (e && e.filas.length) return v.cuadra ? { ...v, imagen: true } : e; // segunda lectura: sólo gana si ella sí cuadra
  return { ...v, imagen: true };
}
async function leerCualquiera(a, clave, avance = () => {}) {
  if (a.size > 25e6) throw new Error('El archivo es demasiado grande.');
  const buf = a.buf || await a.arrayBuffer(), u = new Uint8Array(buf.slice(0, 1024)), ini = String.fromCharCode(...u);
  if (ini.includes('%PDF-')) return leerPDF(buf, a.name || '', clave, avance);
  if (/^image\//.test(a.type || '') || /\.(png|jpe?g|webp|heic|heif)$/i.test(a.name || '')) { avance('Leyendo la imagen…'); return { ...deRenglones(aRenglones(await verFoto(a)), a.name || ''), imagen: true }; }
  const x = entender(await leerArchivo(a)); if (!x.datos.length) throw new Error('El archivo está vacío.');
  return { tabla: x };
}
/* El mismo movimiento en dos estados de cuenta cuenta una vez; dos cafés iguales del mismo día siguen siendo dos. */
function juntarFilas(listas) {
  const max = new Map(); const out = [];
  for (const L of listas) { const n = {}; for (const x of L) { const k = [x.f, x.m, x.tipo, sinAc(x.c), x.tj].join('|'); n[k] = (n[k] || 0) + 1; if (n[k] > (max.get(k) || 0)) { max.set(k, n[k]); out.push(x); } } }
  return out.sort((a, b) => a.f.localeCompare(b.f));
}
/* El banco manda el mismo PDF en varios correos (el aviso y el recordatorio): se reconoce por su contenido o por lo que dice. */
async function huella(buf) { try { return [...new Uint8Array(await crypto.subtle.digest('SHA-256', buf))].map((b) => b.toString(16)).join(''); } catch (e) { return ''; } }
const mismoEstado = (a, b) => !!(a.estado && b.estado && !a.prestamo === !b.prestamo && a.banco === b.banco && a.tj === b.tj && a.fin && a.fin === b.fin && a.leido === b.leido && a.dice === b.dice && a.filas.length === b.filas.length && a.pagos === b.pagos && a.filas.every((x, i) => x.f === b.filas[i].f && x.m === b.filas[i].m));
/* Te cambiaron el plástico: otro número, misma cuenta. Se sabe porque el saldo con que cierra un mes es con el que abre el siguiente. */
function mismaCuenta(L) {
  const g = {}, raiz = (t) => { while (g[t] && g[t] !== t) t = g[t]; return t; }, T = L.filter((e) => e.credito && e.banco && e.cuadra && e.fin && /^\d/.test(e.tj || '') && (e.saldos || []).length === 2).sort((a, b) => a.fin.localeCompare(b.fin));
  for (const a of T) for (const b of T) {
    if (a.tj === b.tj || a.banco !== b.banco || b.fin <= a.fin) continue; const d = difDias(fecha(a.fin), fecha(b.ini || b.fin)); if (b.ini ? Math.abs(d) > 3 : d < 26 || d > 35) continue;
    if ([].concat(a.saldos[1]).some((v) => v > 0 && [].concat(b.saldos[0]).some((w) => Math.abs(v - w) < 0.055))) g[raiz(a.tj)] = raiz(b.tj);
  }
  return raiz;
}
/* ¿De cuál de tus tarjetas es? Por sus números o, si cambiaron (tarjeta digital, reposición), porque ya tengo esas mismas compras. */
function tarjetaDe(tj, filas) {
  const S = E.tarjetasVistas || [], sirve = (k) => tj && (k === tj || (k.length === 3 && tj.endsWith(k)) || (tj.length === 3 && k.endsWith(tj)));
  const ya = S.find((k) => k === tj) || S.find(sirve) || mismaTj()[tj]; if (ya) return ya;
  const n = {}; let vistos = 0;
  for (const x of filas) { const g = new Set(E.movs.filter((m) => m.tj && Math.abs((m.original || m.m) - x.m) < 0.01 && Math.abs(difDias(fecha(m.f), fecha(x.f))) <= 3).map((m) => m.tj)); if (g.size) vistos++; for (const k of g) n[k] = (n[k] || 0) + 1; }
  const m = Object.entries(n).sort((a, b) => b[1] - a[1])[0];
  return m && m[1] >= 3 && m[1] >= vistos * 0.7 ? m[0] : tj;
}

/* Sin número de tarjeta, la clave es el banco: así dos bancos en la misma tanda no se mezclan. */
const claveBanco = (b, credito) => `${b.toUpperCase()}${credito ? '' : 'DEB'}`;
function conClave(r) { if (!r.banco) return r; const k = `#${claveBanco(r.banco, r.credito)}`; return { ...r, tj: r.tj || k, filas: r.filas.map((x) => ({ ...x, tj: x.tj || r.tj || k })) }; }
const bancoDe = (k) => { const f = ((E.perfil && E.perfil.tarjetas_banco) || {})[k], n = f && f.banco ? f.banco : Object.keys(BANCOS_N).find((b) => BANCOS_N[b] === fichaTarjeta(k).banco); return n || ''; };
/* A qué tarjeta va cada estado de cuenta. Nunca a una de otro banco. */
function destino(t, e, filas, de) {
  const S = E.tarjetasVistas.filter((k) => k !== 'EFECTIVO');
  if (t && t[0] !== '#') return tarjetaDe(t, filas);
  if (!t) return de || tarjetaDe('', filas);
  const suyas = S.filter((k) => bancoDe(k) === e.banco); if (de && suyas.includes(de)) return de;
  const x = tarjetaDe('', filas); if (suyas.includes(x)) return x;
  const c = t.slice(1); return suyas.includes(c) || !suyas.length ? c : suyas.length === 1 ? suyas[0] : c;
}

/* ── Pantallas ──────────────────────────────────────────────────────────── */
function hojaHistorial(tj) {
  const F = tj && fichaTarjeta(tj); E.est = { L: [], pide: [], mal: [], mapa: {}, de: tj || '' };
  abrirHoja(`${cabHoja(F ? `Lo anterior de ${esc(F.corto || F.nombre)}` : 'Traer mi historial')}
    <p class="texto-2" style="margin-top:0">Sube tus <b>estados de cuenta</b> y anoto todo lo que gastaste antes de usar la app. Puedes elegir varios meses juntos. No repito lo que ya tienes.</p>
    <label class="btn primario ancho" for="esArch">${ic('i-mas')}Elegir PDF, fotos o Excel</label><input id="esArch" class="solo-lector" type="file" multiple accept=".pdf,application/pdf,image/*,.csv,.txt,.tsv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet">
    ${conCorreo() ? `<button class="btn ancho" style="margin-top:10px" data-acc="esCorreo">${ic('i-buscar')}Buscarlos en mi correo</button>` : ''}
    <button class="btn ancho liso" data-acc="esPegar">Pegar una lista</button>${errorHoja()}
    <details class="tarjeta plana lisa como-ec"><summary>¿Dónde los descargo?</summary><ol><li>Abre la app o la página de tu banco y entra a tu tarjeta o cuenta.</li><li>Busca <b>Estados de cuenta</b> o <b>Documentos</b>.</li><li>Descarga el PDF de cada mes que quieras y guárdalo en Archivos.</li></ol><p>¿No te deja? Toma capturas de la lista de movimientos y súbelas aquí.</p></details>
    <p class="texto-3 peq" style="margin:14px 2px 0">Los archivos y su contraseña se quedan en tu teléfono.</p>`);
  $('#esArch').addEventListener('change', (e) => { const L = [...e.target.files]; if (L.length) leerTodos(L); });
}
const hojaAvance = (t) => abrirHoja(`${cabHoja('Leyendo')}<div class="centro es-lee"><span class="gira">${ic('i-actualizar')}</span><p id="esAv" role="status">${esc(t)}</p><p class="texto-3 peq">No cierres la app.</p></div>`);
async function leerTodos(archivos, clave) {
  const I = E.est, vez = (I.vez = (I.vez || 0) + 1); I.claves = [...new Set([...(I.claves || []), clave].filter(Boolean))];
  hojaAvance('Abriendo…'); let n = 0; const pide = [];
  for (const a of archivos) {
    n++; const dice = (t) => { const p = $('#esAv'); if (p) p.textContent = archivos.length > 1 ? `${n} de ${archivos.length} · ${t}` : t; }; dice('Leyendo…');
    if (I !== E.est || vez !== I.vez || !$('#esAv')) return; // se cerró la hoja
    try {
      const f = a.traer ? await a.traer() : a; let r = null, falta = null;
      const h = await huella(f.buf || await f.arrayBuffer()), antes = h && (I.vistos || {})[h]; if (antes) { if (f.idCorreo) antes.ids.push(f.idCorreo); I.reps = (I.reps || 0) + 1; continue; }
      for (const c of [undefined, ...[...I.claves].reverse()]) { try { r = await leerCualquiera(f, c, dice); falta = null; break; } catch (e) { if (!e.clave) throw e; falta = e; } }
      if (falta) { pide.push(f); continue; }
      if (r.tabla) { if (archivos.length === 1) { E.imp = { ...r.tabla, alReves: false }; pintarImportar(); return; } const R = aMovimientos(r.tabla, false); r = { filas: R.filas, pagos: R.pagos, banco: '', tj: '', cuadra: null }; }
      if (!r.filas.length && !r.pagos && !r.prestamo) throw new Error('No encontré movimientos.');
      const y = conClave(r), igualA = I.L.find((e) => mismoEstado(e, y)); if (igualA) { if (f.idCorreo) igualA.ids.push(f.idCorreo); if (h) (I.vistos = I.vistos || {})[h] = igualA; I.reps = (I.reps || 0) + 1; continue; }
      const nuevo = { ...y, nombre: f.name || '', ids: f.idCorreo ? [f.idCorreo] : [] }; I.L.push(nuevo); if (h) (I.vistos = I.vistos || {})[h] = nuevo;
    } catch (e) { I.mal.push([a.name || a.nombre || 'Archivo', e.message || 'No pude leerlo']); }
  }
  if (I !== E.est || vez !== I.vez || !$('#esAv')) return;
  if (pide.length) { I.pide = pide; hojaClavePdf(!!clave); } else pintarEstados();
}
function hojaClavePdf(otra) {
  const P = E.est.pide;
  abrirHoja(`${cabHoja('Tu PDF tiene contraseña')}<p class="texto-2" style="margin-top:0">${P.length === 1 ? `<b>${esc(P[0].name || 'El archivo')}</b> pide` : `${P.length} archivos piden`} la contraseña que puso tu banco. Suele ser tu RFC, tu CURP o una que tú elegiste; el correo del banco lo explica.</p>
    <label class="campo"><span>Contraseña del PDF</span><input id="esClave" type="password" autocomplete="off" autocapitalize="off" spellcheck="false"></label><p class="sube peq" ${otra ? '' : 'hidden'}>Esa no abre ${P.length === 1 ? 'el archivo' : 'estos archivos'}. Revisa mayúsculas.</p>
    <button class="btn primario ancho" data-acc="esAbrir">Abrir</button><button class="btn ancho liso" data-acc="esSinClave">Seguir sin ${P.length === 1 ? 'este' : 'estos'}</button>
    <p class="texto-3 peq">Se usa aquí para abrirlo. No se guarda ni se envía.</p>`);
  const i = $('#esClave'); i.addEventListener('keydown', (e) => { if (e.key === 'Enter') ACC.esAbrir(); }); setTimeout(() => i.focus(), 250);
}
function pintarEstados() {
  const I = E.est; I.pide = [];
  const malos = I.mal.length ? `<div class="es-mal">${I.mal.map(([n, t]) => `<p><b>${esc(n)}</b>: ${esc(t)}</p>`).join('')}</div>` : '';
  if (!I.L.length) { abrirHoja(`${cabHoja('No encontré movimientos')}${malos}<p class="texto-2">Prueba con el PDF original del banco o con capturas de la lista de movimientos, donde se vean la fecha y el monto.</p><button class="btn primario ancho" data-acc="traerHistorial" data-tj="${esc(I.de)}">Intentar con otro</button>`); return; }
  // Sólo entra lo que cuadra con el banco. Lo demás espera a que lo revises.
  const T0 = I.L, duda = (e) => !e.prestamo && e.estado && e.cuadra !== true, L = T0.filter((e) => !e.prestamo && (!duda(e) || e.va)), D = T0.filter((e) => duda(e) && !e.va), C = T0.filter((e) => e.prestamo);
  const deQuien = (t) => L.find((e) => e.filas.some((x) => x.tj === t)) || {};
  const tjs = [...new Set(L.flatMap((e) => (e.filas.length ? e.filas.map((x) => x.tj) : [])))];
  for (const t of tjs) if (!(t in I.mapa)) I.mapa[t] = destino(t, deQuien(t), L.flatMap((e) => e.filas.filter((x) => x.tj === t)), I.de);
  if (!I.unidas) { I.unidas = true; const raiz = mismaCuenta(L), Y = E.tarjetasVistas; for (const t of tjs) { const r = raiz(t); if (r === t && !tjs.some((k) => k !== t && raiz(k) === t)) continue; const F = tjs.filter((k) => raiz(k) === r), ya = I.mapa[r] && Y.includes(I.mapa[r]) ? I.mapa[r] : F.map((k) => I.mapa[k]).find((k) => Y.includes(k)); I.mapa[t] = ya || r; } }
  const R = sinAMano(juntarFilas(L.map((e) => e.filas.map((x) => ({ ...x, de: x.tj, tj: I.mapa[x.tj] || '' }))))); I.filas = R.filas.filter((x) => !(I.fuera || new Set()).has(claveFila(x)));
  const g = I.filas.filter((x) => x.tipo !== 'deposito'), d = I.filas.filter((x) => x.tipo === 'deposito'), pagos = L.reduce((a, e) => a + (e.pagos || 0), 0), msi = I.filas.filter((x) => x.msi).length;
  const S = E.tarjetasVistas.filter((k) => k !== 'EFECTIVO'), nomT = (k) => { const F = fichaTarjeta(k); return /^\d/.test(k) ? `${F.nombre} ·${k}` : F.nombre; };
  const cual = (t) => { const v = I.mapa[t], e = deQuien(t), sn = t[0] === '#', c = sn ? t.slice(1) : t, B = BANCOS_N[e.banco] || (e.banco ? cap(e.banco) : 'Tarjeta'); return `<label class="campo"><span>${sn ? `¿Cuál es tu tarjeta de ${esc(B)}?` : /^\d+$/.test(t) ? `La que termina en ${esc(t)}` : '¿De qué tarjeta es?'}</span><select data-es="${esc(t)}">${c && !S.includes(c) ? `<option value="${esc(c)}" ${v === c ? 'selected' : ''}>${esc(B)}${sn ? '' : ` ·${esc(t)}`} (nueva)</option>` : ''}${S.map((k) => `<option value="${esc(k)}" ${v === k ? 'selected' : ''}>${esc(nomT(k))}</option>`).join('')}${t ? '' : `<option value="" ${v ? '' : 'selected'}>No sé</option>`}</select></label>`; };
  const linea = (e) => `<div class="item"><span class="cuerpo">${esc(BANCOS_N[e.banco] || e.nombre || 'Archivo')}${/^\d/.test(e.tj || '') ? ` ·${esc(e.tj)}` : ''}<div class="texto-3 peq">${e.ini ? `${corta(e.ini)} al ${corta(e.fin)} ${e.fin.slice(0, 4)}` : esc(e.nombre)}${e.imagen ? ' · leído de una imagen' : ''}</div></span><span class="texto-2 peq es-ok ${e.cuadra ? 'baja' : e.cuadra === false ? 'sube' : ''}">${e.filas.length} mov.${e.cuadra ? `<br>${ic('i-check')}cuadra` : e.cuadra === false ? '<br>no cuadra' : ''}</span></div>`;
  const elige = (t) => !t || (t[0] === '#' && S.filter((k) => bancoDe(k) === deQuien(t).banco).length > 1), sola = tjs.filter((t) => !elige(t));
  abrirHoja(`${cabHoja(L.length || C.length ? 'Listo para agregar' : 'No agregué nada')}
    ${L.length ? `<div class="imp-res"><div><b>${g.length}</b><span>${g.length === 1 ? 'gasto' : 'gastos'} · ${fmt(suma(g))}</span></div><div><b>${d.length}</b><span>${d.length === 1 ? 'ingreso' : 'ingresos'} · ${fmt(suma(d))}</span></div></div>
    <div class="tarjeta plana lista-aj es-arch">${L.map(linea).join('')}</div>` : ''}
    ${C.map(({ prestamo: p }) => `<div class="tarjeta plana es-cred"><span class="cr-ic cr-${p.tipo}">${ic(tipoCr(p.tipo).ic)}</span><span class="cuerpo"><b>${esc(nombreCr(p.tipo, quienCr(p.banco)))}</b><small>${[p.falta && `debes ${fmt(p.falta)}`, p.cuota && `pagas ${fmt(p.cuota)}`, p.de && p.van != null && `van ${p.van} de ${p.de}`].filter(Boolean).join(' · ')}</small></span>${ic('i-check')}</div>`).join('')}
    ${D.length ? `<details class="es-pend"><summary>${D.length === 1 ? 'Dejé fuera un estado de cuenta que no pude comprobar' : `Dejé fuera ${D.length} estados de cuenta que no pude comprobar`}</summary>${D.map((e) => `<div class="tarjeta plana es-duda"><b>${esc(BANCOS_N[e.banco] || e.nombre || 'Archivo')}${e.ini ? ` · ${esc(corta(e.ini))} al ${esc(corta(e.fin))}` : ''}</b><p>${e.cuadra === false && e.dice ? `No lo agregué: el banco dice ${fmt2(e.dice)} en cargos y yo leí ${fmt2(e.leido)}.` : e.duda ? 'No lo agregué: no encontré de qué año es.' : 'No lo agregué: no pude comprobar que esté completo.'}</p>${e.filas.length ? `<button class="btn" data-acc="esAceptar" data-i="${T0.indexOf(e)}">Revisar ${e.filas.length} ${e.filas.length === 1 ? 'movimiento' : 'movimientos'}</button>` : ''}</div>`).join('')}</details>` : ''}
    ${L.some((e) => e.va) ? '<p class="sube peq">Uno de estos archivos no cuadró con el total del banco. Quita de la lista lo que no sea tuyo.</p>' : ''}
    ${L.some((e) => e.imagen) ? '<p class="texto-2 peq">Lo leído de una imagen puede traer algún número mal. Dale una mirada a la lista.</p>' : ''}
    ${tjs.filter(elige).map(cual).join('')}
    ${sola.length ? `<details class="es-pend"><summary>Van a ${esc([...new Set(sola.map((t) => (S.includes(I.mapa[t]) ? nomT(I.mapa[t]) : `${BANCOS_N[deQuien(t).banco] || 'tarjeta nueva'}${/^\d/.test(I.mapa[t]) ? ` ·${I.mapa[t]}` : ''}`)))].join(', '))}</summary>${sola.map(cual).join('')}</details>` : ''}
    ${pagos || R.aMano || msi || I.reps ? `<p class="texto-3 peq">${[msi && `${msi} ${msi === 1 ? 'compra' : 'compras'} a meses: se ${msi === 1 ? 'reparte' : 'reparten'} mes por mes.`, pagos && `No cuento ${pagos} ${pagos === 1 ? 'pago' : 'pagos'} de tu tarjeta como ingreso.`, R.aMano && `${R.aMano} ya ${R.aMano === 1 ? 'estaba anotado' : 'estaban anotados'} a mano.`, I.reps && `${I.reps === 1 ? 'Un archivo venía repetido' : `${I.reps} archivos venían repetidos`} y ${I.reps === 1 ? 'lo' : 'los'} conté una vez.`].filter(Boolean).join(' ')}</p>` : ''}
    ${malos}
    ${I.filas.length ? `<details ${I.verLista ? 'open' : ''} id="esLista"><summary class="texto-2" style="cursor:pointer;padding:8px 2px">Ver los ${I.filas.length.toLocaleString('es-MX')} movimientos</summary><div class="tarjeta plana lista-aj">${[...I.filas].reverse().slice(0, 300).map((x) => `<div class="item"><span class="cuerpo">${esc(bonito(x.c) || 'Sin nombre')}<div class="texto-3 peq">${esc(fDia(x.f))} ${x.f.slice(0, 4)}${x.msi ? ` · ${x.msi} meses` : ''}</div></span><b class="num ${x.tipo === 'deposito' ? 'baja' : ''}">${x.tipo === 'deposito' ? '+' : ''}${fmt2(x.m)}</b><button class="icono-btn liso" data-acc="esQuitar" data-k="${esc(claveFila(x))}" aria-label="No agregar este">${ic('i-x')}</button></div>`).join('')}</div></details>` : ''}
    ${I.filas.length || C.length ? `<button class="btn primario ancho" data-acc="esGuardar">${I.filas.length ? `Agregar ${I.filas.length.toLocaleString('es-MX')} ${I.filas.length === 1 ? 'movimiento' : 'movimientos'}` : 'Guardar el crédito'}</button>` : ''}${errorHoja()}`);
  document.querySelectorAll('[data-es]').forEach((s) => s.addEventListener('change', () => { I.mapa[s.dataset.es] = s.value; pintarEstados(); }));
  if ($('#esLista')) $('#esLista').addEventListener('toggle', (e) => { I.verLista = e.target.open; });
}
const corta = (s) => `${+s.slice(8)} ${MESES[+s.slice(5, 7) - 1]}`;
const claveFila = (x) => [x.f, x.m, x.tipo, x.c, x.de].join('|');

async function guardarEstados(d, b) {
  const I = E.est, creds = I.L.filter((e) => e.prestamo); b.textContent = 'Agregando…'; I.L = I.L.filter((e) => !e.prestamo && (e.va || !e.estado || e.cuadra === true));
  if (creds.length) { let n = ''; for (const e of creds.sort((x, y) => x.prestamo.al.localeCompare(y.prestamo.al))) n = ponerPrestamo(e.prestamo); const ids = creds.flatMap((e) => e.ids || []); if (ids.length) E.aj.estados = [...new Set([...(E.aj.estados || []), ...ids])].slice(-400); guardarAjustes(); if (!I.filas.length) { E.est = null; preparar(); cerrarHoja(); E.verCr = true; ir('tarjetas'); avisar(`${n}: listo`); return; } }
  const filas = I.filas, fichas = {}, lotes = []; let nuevos = 0, rep = 0;
  for (const e of I.L) { const t = e.filas.length && I.mapa[e.tj]; if (t && t === e.tj.replace('#', '') && e.banco && !E.tarjetasVistas.includes(t)) fichas[t] = { banco: e.banco, tipo: e.credito ? 'credito' : 'debito' }; }
  try { for (let i = 0; i < filas.length; i += 4000) { const r = await llamar('importar', { filas: filas.slice(i, i + 4000).map(({ f, h, m, tipo, c, tj }) => ({ f, h, m, tipo, c, tj })), ...(i ? {} : { fichas }) }); nuevos += r.nuevos; rep += r.repetidos; lotes.push(r.lote); } } catch (e) { b.textContent = 'Intentar otra vez'; throw e; }
  // Lo que el estado de cuenta dice de la tarjeta sólo llena lo que tú no has puesto.
  crea(E.aj, 'cortes', {});
  for (const e of [...I.L].sort((x, y) => (y.fin || '').localeCompare(x.fin || ''))) { const t = I.mapa[e.tj]; if (!e.credito || !t) continue; if (e.corte && !E.aj.cortes[t]) E.aj.cortes[t] = { corte: Math.min(28, e.corte), pago: e.aPagar > 0 && e.aPagar <= 60 ? e.aPagar : 20 }; if (e.limite) { const mia = (E.aj.limites || {})[t], al = (E.aj.limitesAl || {})[t]; if (mia == null || (al && (e.fin || '') > al)) ponerLinea(t, e.limite, e.fin); } }
  const ids = I.L.flatMap((e) => e.ids || []); if (ids.length) E.aj.estados = [...new Set([...(E.aj.estados || []), ...ids])].slice(-400);
  const nuevaT = Object.keys(fichas)[0]; if (nuevaT) E.tj = nuevaT;
  E.est = null; cerrarHoja(); await cargarTodo();
  const puestos = [];
  for (const x of filas.filter((y) => y.msi)) { const m = E.movs.find((y) => !y.msi && y.tipo !== 'deposito' && y.tj === (x.tj || y.tj) && Math.abs((y.original || y.m) - x.m) < 0.01 && Math.abs(difDias(fecha(y.f), fecha(x.f))) <= 3 && !(E.aj.cambios[y.id] || {}).msi && !puestos.includes(y.id)); if (m) { E.aj.cambios[m.id] = { ...(E.aj.cambios[m.id] || {}), msi: x.msi }; puestos.push(m.id); } }
  guardarAjustes(); preparar(); repintar();
  const ya = rep ? ` ${rep.toLocaleString('es-MX')} ya ${rep === 1 ? 'estaba' : 'estaban'}.` : '';
  avisar(nuevos ? `${nuevos.toLocaleString('es-MX')} movimientos agregados.${ya}` : `No había nada nuevo.${ya}`, nuevos ? async () => {
    try { for (const l of lotes) await llamar('importar', { deshacer: l }); for (const id of puestos) if (E.aj.cambios[id]) delete E.aj.cambios[id].msi; if (ids.length) E.aj.estados = E.aj.estados.filter((x) => !ids.includes(x)); guardarAjustes(); await recargarMovs(); avisar('Se quitaron'); } catch (e) { avisar(e.message); }
  } : null, 9000);
}

/* ── Estados de cuenta que ya llegaron a tu correo ──────────────────────── */
async function hojaEstadosCorreo() {
  crea(E, 'est', { L: [], pide: [], mal: [], mapa: {}, de: '' }); hojaAvance('Buscando en tu correo…');
  let L; try { L = (await llamar('correo', { accion: 'estados' })).lista; } catch (e) { if ($('#esAv')) { hojaHistorial(E.est.de); decirError(e.message); } return; }
  if (!$('#esAv')) return;
  const ya = new Set(E.aj.estados || []), B = {}; for (const x of L) (B[x.banco] = B[x.banco] || []).push(x);
  E.est.correo = L; const orden = Object.keys(B).sort((a, b) => B[b].length - B[a].length);
  abrirHoja(`${cabHoja('En tu correo')}${L.length ? `<p class="texto-2" style="margin-top:0">Encontré estos estados de cuenta en PDF. Elige de qué banco los leo.</p>
    <div class="tarjeta plana lisa">${orden.map((b) => { const n = B[b].filter((x) => !ya.has(x.id)).length, f = B[b].map((x) => x.f).sort(); return `<button class="fila" data-acc="esBanco" data-b="${esc(b)}"><span class="cat-ic" style="--c:var(--dato)">${ic('i-tarjeta')}</span><span class="cuerpo"><span class="t1">${esc(BANCOS_N[b] || (b === 'spin' ? 'Spin by OXXO' : b))}</span><span class="t2">${n ? `${n} ${n === 1 ? 'nuevo' : 'nuevos'}` : 'Ya los leí'} · ${esc(fMes(mesDe(f[0])))}${mesDe(f[0]) !== mesDe(f[f.length - 1]) ? ` a ${esc(fMes(mesDe(f[f.length - 1])))}` : ''}</span></span>${ic('i-der')}</button>`; }).join('')}</div>`
    : '<p class="texto-2" style="margin-top:0">Tus bancos no te mandan el PDF por correo; casi todos sólo avisan que ya está listo. Descárgalo en la app de tu banco y súbelo aquí.</p>'}
    <button class="btn ancho ${L.length ? 'liso' : 'primario'}" style="margin-top:12px" data-acc="traerHistorial" data-tj="${esc(E.est.de)}">Elegir archivos</button>`);
}
function leerDeCorreo(b) {
  const ya = new Set(E.aj.estados || []), T = E.est.correo.filter((x) => x.banco === b), N = T.filter((x) => !ya.has(x.id));
  leerTodos((N.length ? N : T).slice(0, 36).map((x) => ({ nombre: `${BANCOS_N[b] || b}, ${fMes(mesDe(x.f))}`, traer: async () => { const r = await llamar('correo', { accion: 'bajar', id: x.id }), s = atob(r.b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return { buf: u.buffer, size: u.length, name: `${BANCOS_N[b] || b}, ${fMes(mesDe(x.f))}.pdf`, type: 'application/pdf', idCorreo: x.id }; } })));
}
function hojaPegarLista() {
  abrirHoja(`${cabHoja('Pegar una lista')}<p class="texto-2" style="margin-top:0">Copia tus movimientos de la app o la página de tu banco y pégalos aquí.</p>
    <label class="campo"><span>Movimientos</span><textarea id="esTexto" rows="8" maxlength="200000" placeholder="12 dic  OXXO  $45.00&#10;11 dic  Uber  $98.50"></textarea></label><button class="btn primario ancho" data-acc="esLeerLista">Leer</button>${errorHoja()}`);
  setTimeout(() => $('#esTexto') && $('#esTexto').focus(), 250);
}
/* Tarjetas de las que sólo conozco lo reciente: se sugiere completar. */
const tarjetasCortas = () => misTarjetas().filter((F) => !F.externa && !(E.aj.noTraer || []).includes(F.tj)).filter((F) => { const f = E.movs.reduce((a, m) => (m.tj === F.tj && m.f < a ? m.f : a), '9'); return f > iso(sumaDias(hoy(), -75)); });
const ACC_HISTORIAL = {
  traerHistorial: (d) => hojaHistorial(d.tj || ''),
  esCorreo: hojaEstadosCorreo, esBanco: (d) => leerDeCorreo(d.b), esPegar: hojaPegarLista,
  esLeerLista: () => { const L = leerLista($('#esTexto').value); if (!L.length) return decirError('No encontré movimientos con fecha y monto en ese texto.'); E.est.L.push({ ...deLista(L), nombre: 'Lista pegada' }); pintarEstados(); },
  esAbrir: () => { const c = $('#esClave').value; if (!c) { $('#esClave').focus(); return; } leerTodos(E.est.pide, c); },
  esSinClave: () => { for (const f of E.est.pide) E.est.mal.push([f.name, 'pedía contraseña']); pintarEstados(); },
  esQuitar: (d) => { crea(E.est, 'fuera', new Set()); E.est.fuera.add(d.k); const h = $('#hoja .hoja') || $('#hoja'), y = h.scrollTop; pintarEstados(); h.scrollTop = y; },
  esAceptar: (d) => { E.est.L[+d.i].va = true; E.est.verLista = true; pintarEstados(); },
  esGuardar: (d, b) => ocupado(b, () => guardarEstados(d, b)),
};

/* ── Conectar cualquier correo ──────────────────────────────────────────── */
const conCorreo = () => !!(E.perfil && E.perfil.gmail_conectado) || (E.buzones || []).length > 0;
const CORREOS = {
  icloud: { n: 'iCloud', d: 'icloud.com, me.com o mac.com', url: 'https://account.apple.com/account/manage', p: ['Entra con tu cuenta de Apple y abre <b>Iniciar sesión y seguridad</b>.', 'Toca <b>Contraseñas específicas de apps</b> y crea una.', 'Cópiala y pégala abajo.'] },
  yahoo: { n: 'Yahoo', d: 'También Prodigy', url: 'https://login.yahoo.com/account/security', p: ['Abre <b>Seguridad de la cuenta</b> en Yahoo.', 'Toca <b>Generar contraseña de aplicación</b>.', 'Cópiala y pégala abajo.'] },
  otro: { n: 'Otro correo', d: 'AOL, Zoho, el de tu dominio…', url: '', p: ['Crea una <b>contraseña de aplicación</b> en los ajustes de seguridad de tu correo.', 'Si tu correo no las tiene, usa la contraseña de ese correo.'] },
};
function hojaConectarCorreo() {
  const f = (acc, v, n, d) => `<button class="fila" data-acc="${acc}" data-v="${v}"><span class="cat-ic" style="--c:var(--dato)">${ic('i-correo')}</span><span class="cuerpo"><span class="t1">${n}</span><span class="t2">${d}</span></span>${ic('i-der')}</button>`;
  abrirHoja(`${cabHoja('¿Dónde te escribe tu banco?')}<p class="texto-2" style="margin-top:0">Leo <b>sólo</b> los correos de tus bancos. Nunca envío ni borro nada.</p>
    <div class="tarjeta plana lisa">${E.perfil.gmail_conectado ? '' : f(miGmail() ? 'conectarGmailYa' : 'conectarSoloGmail', '', 'Gmail', miGmail() ? `${esc(miGmail())}, con el que entraste` : 'Con tu cuenta de Google')}<div id="cxMs" hidden>${f('coMs', '', 'Outlook', 'También Hotmail y Live')}</div>${Object.entries(CORREOS).map(([k, c]) => f('coForma', k, c.n, c.d)).join('')}</div>`);
  // Microsoft se abre en otra ventana: su dirección se pide desde antes para que el toque la abra al momento.
  E.ms = ''; llamar('correo', { accion: 'ms' }).then((r) => { E.ms = r.url || ''; const x = $('#cxMs'); if (x && E.ms) x.hidden = false; }).catch(() => {});
}
function hojaClaveCorreo(k, servidor, entrar) {
  const c = CORREOS[k] || CORREOS.otro, v = E.coV || {};
  abrirHoja(`${cabHoja(`${entrar ? 'Entra con' : 'Conecta'} ${c.n === 'Otro correo' ? 'tu correo' : c.n}`)}<ol class="pasos-c">${c.p.map((x) => `<li>${x}</li>`).join('')}</ol>${c.url ? `<a class="btn ancho" target="_blank" rel="noopener" href="${c.url}">Crear la contraseña en ${k === 'icloud' ? 'Apple' : c.n}</a>` : ''}
    <form id="coF" style="margin-top:14px"><label class="campo"><span>Tu correo</span><input id="coC" type="email" autocomplete="email" autocapitalize="off" value="${esc(v.correo || '')}" required></label>
    <label class="campo"><span>Contraseña de aplicación</span><input id="coP" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" required></label>
    ${servidor ? `<label class="campo"><span>Servidor IMAP</span><input id="coS" autocapitalize="off" spellcheck="false" placeholder="imap.tudominio.com" required></label><p class="texto-3 peq">Lo encuentras en la ayuda de tu correo, en «Configurar en otra app».</p>` : ''}
    <button class="btn primario ancho" type="submit">${entrar ? 'Entrar' : 'Conectar'}</button></form>${errorHoja()}<p class="texto-3 peq">Se guarda cifrada y sólo sirve para leer. La puedes borrar cuando quieras desde ${k === 'icloud' ? 'Apple' : 'tu correo'} o en Ajustes.</p>`);
  $('#coF').addEventListener('submit', (e) => {
    e.preventDefault(); const b = $('#coF button'), correo = $('#coC').value.trim(), clave = $('#coP').value;
    ocupado(b, async () => {
      if (entrar) return abrirPase(await llamar('entrar', { accion: 'clave', correo, clave }));
      const r = await llamar('correo', { accion: 'conectar', correo, clave, servidor: servidor ? $('#coS').value.trim() : '' });
      if (r.falta) { E.coV = { correo }; hojaClaveCorreo(k, true); $('#coP').value = clave; return; }
      E.coV = null; cerrarHoja(); await cargarTodo(); repintar(); avisar(`${correo} conectado`); sincronizarAhora(true);
    });
  });
}
/* Regreso de Microsoft. Si es otra ventana, la persona confirma el número para que nadie conecte su correo a otra cuenta. */
async function volverDeMicrosoft(v) {
  const mio = leer('mf_ms') === v.estado, entrar = v.estado[0] === 'n'; guardar('mf_ms', null);
  if (entrar && mio) guardar('mf_pareo', null);
  if (entrar && (mio || !v.code)) {
    if (!v.code) { pantallaBloqueo('No se dio el permiso en Microsoft. Puedes intentarlo otra vez.'); return true; }
    pintarCargando('Entrando…');
    try { await abrirPase(await llamar('entrar', { accion: 'microsoft', ...v })); } catch (e) { pantallaBloqueo(e.message || 'No se pudo entrar.'); }
    return true;
  }
  if (!v.code) { if (mio) { E.alEntrar = 'No se dio el permiso en Microsoft.'; return false; } pantallaVuelveALaApp(); return true; }
  if (mio) { pintarCargando('Conectando…'); try { await llamar('correo', { accion: 'microsoft', ...v }); E.alEntrar = 'Outlook conectado'; } catch (e) { E.alEntrar = e.message; } return false; }
  E.paseMs = v; pantallaConfirmaPase(v.estado.slice(1)); document.querySelector('[data-acc="confirmarPase"]').dataset.acc = 'confirmarMs'; return true;
}
document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState !== 'visible' || !E.esperaMs) return;
  const n = E.buzones.length; await cargarTodo().catch(() => {});
  if (E.buzones.length > n) { E.esperaMs = false; guardar('mf_ms', null); cerrarHoja(); repintar(); avisar('Outlook conectado'); sincronizarAhora(true); }
});
const ACC_CORREO = {
  coForma: (d) => { E.coV = null; hojaClaveCorreo(d.v, false, d.entrar === '1'); },
  coMs: () => {
    if (!E.ms) return; const estado = new URL(E.ms).searchParams.get('state'); guardar('mf_ms', estado);
    if (!esApp()) { location.href = E.ms; return; }
    E.esperaMs = true; window.open(E.ms, '_blank');
    abrirHoja(`${cabHoja('Termina en Microsoft')}<p class="texto-2">Elige tu cuenta en la ventana que se abrió. Te preguntará si ves este número:</p><p class="centro"><b class="num-pase grande">${numeroPase(estado.slice(1))}</b></p><p class="texto-2">Toca <b>Sí</b>, cierra esa ventana y regresa aquí.</p>`);
  },
  confirmarMs: (d, b) => ocupado(b, async () => { try { await (E.paseMs.estado[0] === 'n' ? llamar('entrar', { accion: 'microsoft', pase: true, ...E.paseMs }) : llamar('correo', { accion: 'microsoft', ...E.paseMs })); } catch (e) { const p = $('#lvError'); p.textContent = e.message; p.hidden = false; return; } pantallaVuelveALaApp(); }),
  quitarCorreo: (d, b) => { if (!confirm('¿Quitar este correo? Tus movimientos se quedan.')) return; ocupado(b, async () => { await llamar('correo', { accion: 'quitar', id: d.id }); await cargarTodo(); repintar(); avisar('Correo quitado'); }); },
};
