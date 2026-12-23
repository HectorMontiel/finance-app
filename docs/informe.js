/* Mis Finanzas — reporte del mes en PDF, hecho dentro del teléfono. Se carga antes que app.js. */
'use strict';

/* Un PDF mínimo: letra Helvetica (la trae cualquier lector), rectángulos y varias páginas. */
const ANCHOS = { ' ': 278, i: 222, l: 222, j: 222, t: 278, f: 278, r: 333, I: 278, '.': 278, ',': 278, ':': 278, '·': 278, m: 833, w: 722, M: 833, W: 944, $: 556, '-': 333, c: 500, k: 500, s: 500, v: 500, x: 500, y: 500, z: 500 };
const anchoTxt = (s, t) => ([...s].reduce((a, c) => a + (ANCHOS[c] || (/[A-ZÁÉÍÓÚÑ]/.test(c) ? 690 : 556)), 0) * t) / 1000;
function crearPDF() {
  const W = 612, H = 792, hojas = [];
  let o = [];
  // Letras del español en WinAnsi; lo que no existe ahí se cambia por «?».
  const limpio = (s) => [...String(s).replace(/−/g, '-').replace(/[«»]/g, '"')].map((c) => { const n = c.charCodeAt(0); return n >= 32 && n < 127 ? (/[\\()]/.test(c) ? '\\' + c : c) : n >= 160 && n < 256 ? '\\' + n.toString(8) : '?'; }).join('');
  const rgb = (h) => [1, 3, 5].map((i) => (parseInt(h.slice(i, i + 2), 16) / 255).toFixed(3)).join(' ');
  const api = {
    hoja: () => { o = []; hojas.push(o); },
    txt: (s, x, y, t = 10, { neg = false, c = '#15172b', der = false } = {}) => { s = String(s); o.push(`BT /F${neg ? 2 : 1} ${t} Tf ${rgb(c)} rg ${(der ? x - anchoTxt(s, t) * (neg ? 1.06 : 1) : x).toFixed(1)} ${(H - y).toFixed(1)} Td (${limpio(s)}) Tj ET`); },
    caja: (x, y, w, h, c) => { o.push(`${rgb(c)} rg ${x.toFixed(1)} ${(H - y - h).toFixed(1)} ${Math.max(0, w).toFixed(1)} ${h.toFixed(1)} re f`); },
    fin: () => {
      const obj = ['<< /Type /Catalog /Pages 2 0 R >>', `<< /Type /Pages /Count ${hojas.length} /Kids [${hojas.map((_, i) => `${5 + i * 2} 0 R`).join(' ')}] >>`, ...['Helvetica', 'Helvetica-Bold'].map((f) => `<< /Type /Font /Subtype /Type1 /BaseFont /${f} /Encoding /WinAnsiEncoding >>`)];
      hojas.forEach((h, i) => { const s = h.join('\n'); obj.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${6 + i * 2} 0 R >>`, `<< /Length ${s.length} >>\nstream\n${s}\nendstream`); });
      let r = '%PDF-1.4\n'; const pos = [];
      obj.forEach((x, i) => { pos.push(r.length); r += `${i + 1} 0 obj\n${x}\nendobj\n`; });
      const xref = r.length;
      return `${r}xref\n0 ${obj.length + 1}\n0000000000 65535 f \n${pos.map((p) => `${String(p).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${obj.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
    },
  };
  return api;
}
const recorta = (s, t, w) => { s = String(s); if (anchoTxt(s, t) <= w) return s; while (s && anchoTxt(s + '...', t) > w) s = s.slice(0, -1); return s + '...'; };
function informeDe(k) {
  const d = k + '-01', h = mesMas(k, 1) + '-01', p = crearPDF(), dinero = (v) => (v < 0 ? '-' : '') + fmtMX2.format(Math.abs(v)).replace('MX$', '$'), gris = '#5f6478';
  const L = E.movs.filter((m) => m.f >= d && m.f < h), G = L.filter(esGasto), g = suma(G), i = suma(L.filter(esIngreso)), ant = suma(gastos(mesMas(k, -1) + '-01', d));
  p.hoja();
  p.txt('Mis Finanzas', 48, 58, 11, { neg: true, c: '#cf0069' }); p.txt(cap(fMes(k)), 48, 88, 26, { neg: true }); p.txt(`Hecho el ${fDiaLargo(iso(hoy()))}`, 564, 58, 9, { c: gris, der: true });
  [['Gastaste', dinero(g)], ['Recibiste', dinero(i)], [i - g >= 0 ? 'Te quedó' : 'Gastaste de más', dinero(Math.abs(i - g))]].forEach(([a, b], n) => { const x = 48 + n * 174; p.caja(x, 108, 164, 56, '#f0f2f7'); p.txt(a, x + 12, 127, 9.5, { c: gris }); p.txt(b, x + 12, 150, 17, { neg: true }); });
  if (ant) p.txt(`${g > ant ? 'Subió' : 'Bajó'} ${dinero(Math.abs(g - ant))} contra ${fMes(mesMas(k, -1))}.`, 48, 184, 10, { c: gris });
  let y = 216; const titulo = (t) => { p.txt(t, 48, y, 13, { neg: true }); y += 18; };
  const cats = agrupar(G, 'cat'); titulo('En qué se fue');
  for (const c of cats.slice(0, 12)) { const C = CATS[c.k] || CATS.otros; p.txt(recorta(C.n, 10, 130), 48, y + 8, 10); p.caja(186, y, 250, 10, '#e5e8f0'); p.caja(186, y, g ? (250 * c.total) / g : 0, 10, C.c); p.txt(`${g ? Math.round((100 * c.total) / g) : 0} %`, 474, y + 8, 9.5, { c: gris, der: true }); p.txt(dinero(c.total), 564, y + 8, 10, { der: true }); y += 19; }
  y += 14; const y1 = y; titulo('Dónde más');
  for (const c of agrupar(G, 'g').slice(0, 8)) { p.txt(recorta((G.find((m) => m.g === c.k) || {}).nombre || c.k, 10, 150), 48, y, 10); p.txt(dinero(c.total), 290, y, 10, { der: true }); y += 16; }
  const y2 = y; y = y1; p.txt('Con qué pagaste', 322, y, 13, { neg: true }); y += 18;
  for (const c of agrupar(G, 'tj').slice(0, 8)) { p.txt(recorta(c.k && c.k !== 'null' && c.k !== 'undefined' ? (c.k === 'EFECTIVO' ? 'Efectivo' : fichaTarjeta(c.k).corto) : 'Sin tarjeta', 10, 150), 322, y, 10); p.txt(dinero(c.total), 564, y, 10, { der: true }); y += 16; }
  y = Math.max(y, y2) + 14;
  const cab = () => { p.caja(48, y - 9, 516, 0.8, '#c9cdd9'); y += 6; };
  if (y > 640) { p.hoja(); y = 58; }
  titulo(`Todos los movimientos (${L.length})`); cab();
  for (const m of [...L].sort((a, b) => (a.f + (a.h || '')).localeCompare(b.f + (b.h || '')))) {
    if (y > 748) { p.hoja(); y = 58; }
    p.txt(fDia(m.f), 48, y, 9, { c: gris }); p.txt(recorta(m.nombre, 9, 190), 106, y, 9); p.txt(recorta((CATS[m.cat] || CATS.otros).n, 9, 100), 310, y, 9, { c: gris }); p.txt(recorta(m.tj === 'EFECTIVO' ? 'Efectivo' : m.tj ? `··${String(m.tj).slice(-4)}` : '', 9, 50), 424, y, 9, { c: gris }); p.txt((m.tipo === 'deposito' ? '+' : '') + dinero(m.m), 564, y, 9, { der: true, neg: m.tipo === 'deposito' }); y += 14.5;
  }
  return p.fin();
}
/* En el teléfono se comparte (correo, WhatsApp, Archivos); en la computadora se descarga. */
async function compartirArchivo(texto, nombre, tipo) {
  const a = new File([tipo === 'application/pdf' ? Uint8Array.from(texto, (c) => c.charCodeAt(0)) : texto], nombre, { type: tipo });
  if (/iPhone|iPad|Android/.test(navigator.userAgent) && navigator.canShare && navigator.canShare({ files: [a] })) { try { await navigator.share({ files: [a] }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  const l = document.createElement('a'); l.href = URL.createObjectURL(a); l.download = nombre; document.body.append(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(l.href), 4000);
}
function hojaInforme() {
  const K = mesesHasta(12).filter((k) => E.movs.some((m) => mesDe(m.f) === k)).sort().reverse();
  abrirHoja(`${cabHoja('Reporte del mes')}<p class="texto-2">Un PDF con cuánto gastaste, en qué, con qué tarjeta y la lista completa. Se hace en tu teléfono.</p>
    ${K.length ? `<label class="campo"><span>Mes</span><select id="inMes">${K.map((k) => `<option value="${k}">${esc(cap(fMes(k)))}</option>`).join('')}</select></label><button class="btn primario ancho" data-acc="hacerInforme">${ic('i-descargar')}Crear PDF</button>` : vacio('i-lista', 'Aún no hay movimientos', '')}
    <button class="btn ancho liso" data-acc="exportar">Mejor en Excel (todo tu historial)</button>`);
}
const ACC_INFORME = {
  informe: hojaInforme,
  hacerInforme: () => { const k = $('#inMes').value; compartirArchivo(informeDe(k), `mis-finanzas-${k}.pdf`, 'application/pdf'); },
};
