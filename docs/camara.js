/* Mis Finanzas — la cámara para tickets: recuadro, pistas en vivo, disparo solo y lectura de QR.
   La imagen se queda en el teléfono: nunca se sube. Se carga antes que app.js. */
'use strict';

/* ── Qué tan buena es la toma ───────────────────────────────────────────── */
/* p: píxeles RGBA de lo que hay dentro del recuadro (w × h). ant: la toma anterior en grises.
   Devuelve cuánta luz hay, cuánto papel, cuánto ocupa el texto y si se mueve. */
function mirarToma(p, w, h, ant) {
  const n = w * h, g = new Uint8Array(n); let s = 0, claros = 0, dif = 0;
  for (let i = 0, j = 0; i < n; i++, j += 4) { const v = (p[j] * 77 + p[j + 1] * 150 + p[j + 2] * 29) >> 8; g[i] = v; s += v; if (ant) dif += Math.abs(v - ant[i]); }
  const luz = s / n, orden = g.slice().sort(), alto = orden[Math.floor(n * 0.92)];
  for (let i = 0, j = 0; i < n; i++, j += 4) if (g[i] > alto * 0.62 && Math.max(p[j], p[j + 1], p[j + 2]) - Math.min(p[j], p[j + 1], p[j + 2]) < 62) claros++;
  // Letras: cambios bruscos de claro a oscuro. Se cuenta en cuántas columnas y renglones las hay.
  const cols = new Uint16Array(w), filas = new Uint16Array(h), um = Math.max(16, alto * 0.16); let trazos = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 2; x < w - 2; x++) { const i = y * w + x; if (g[i] > alto * 0.5 && Math.abs(g[i - 1] - g[i + 1]) > um) { cols[x]++; filas[y]++; trazos++; } }
  const tramo = (a, min) => { let i = 0, j = a.length - 1; while (i < j && a[i] < min) i++; while (j > i && a[j] < min) j--; return (j - i) / a.length; };
  return { g, luz, papel: claros / n, trazos: trazos / n, ancho: tramo(cols, h * 0.02), alto: tramo(filas, w * 0.02), mueve: ant ? dif / n : 99 };
}
/* Una instrucción a la vez, la más importante. */
function pistaToma(t) {
  if (t.luz < 45) return { t: 'Falta luz', luz: 1 };
  if (t.papel < 0.3 || t.trazos < 0.006) return { t: 'Pon el ticket dentro del recuadro' };
  if (t.ancho < 0.5) return { t: 'Acércate un poco' };
  if (t.mueve > 7) return { t: 'Quieto…' };
  return { t: 'Listo, no te muevas', ok: 1 };
}

/* ── QR ─────────────────────────────────────────────────────────────────── */
let detectorQR, cargaQR;
async function leerQRs(c) {
  try {
    if (detectorQR === undefined) { detectorQR = null; if (window.BarcodeDetector) { const F = await BarcodeDetector.getSupportedFormats(), q = ['qr_code', 'code_128', 'itf', 'code_39', 'pdf417'].filter((x) => F.includes(x)); if (q.includes('qr_code')) detectorQR = new BarcodeDetector({ formats: q }); } }
    if (detectorQR) return (await detectorQR.detect(c)).map((x) => x.rawValue).filter(Boolean);
  } catch { detectorQR = null; }
  if (!window.jsQR) { // iPhone: no trae lector de códigos
    cargaQR = cargaQR || new Promise((si, no) => { const s = document.createElement('script'); s.src = 'vendor/jsqr/jsQR.js'; s.onload = si; s.onerror = () => { cargaQR = null; no(new Error('sin lector')); }; document.head.append(s); });
    try { await cargaQR; } catch { return []; }
  }
  const x = c.getContext('2d', { willReadFrequently: true }), d = x.getImageData(0, 0, c.width, c.height), r = window.jsQR(d.data, c.width, c.height, { inversionAttempts: 'dontInvert' });
  return r && r.data ? [r.data] : [];
}
/* En una foto el QR puede ser chico: se busca en la imagen completa y luego por pedazos. */
async function qrsDeImagen(fuente, w, h) {
  const prueba = async (sx, sy, sw, sh, max) => { const k = Math.min(1, max / Math.max(sw, sh)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(sw * k)); c.height = Math.max(1, Math.round(sh * k)); c.getContext('2d', { willReadFrequently: true }).drawImage(fuente, sx, sy, sw, sh, 0, 0, c.width, c.height); return leerQRs(c); };
  let q = await prueba(0, 0, w, h, 1100); if (q.length) return q;
  const n = Math.min(4, Math.max(2, Math.round(h / w))), al = h / n;
  for (let i = n - 1; i >= 0; i--) { q = await prueba(0, Math.max(0, i * al - al * 0.2), w, Math.min(al * 1.4, h - Math.max(0, i * al - al * 0.2)), 900); if (q.length) return q; }
  return [];
}

/* ── Limpiar la foto antes de leerla ────────────────────────────────────── */
/* Quita sombras y arrugas: cada punto se compara con el papel que tiene alrededor. */
function limpiarTicket(c) {
  const w = c.width, h = c.height, x = c.getContext('2d', { willReadFrequently: true }), d = x.getImageData(0, 0, w, h), p = d.data, S = new Float64Array((w + 1) * (h + 1)), g = new Uint8Array(w * h);
  for (let y = 0, i = 0; y < h; y++) { let f = 0; for (let X = 0; X < w; X++, i++) { const v = (p[i * 4] * 77 + p[i * 4 + 1] * 150 + p[i * 4 + 2] * 29) >> 8; g[i] = v; f += v; S[(y + 1) * (w + 1) + X + 1] = S[y * (w + 1) + X + 1] + f; } }
  const r = Math.max(12, Math.round(w / 28));
  for (let y = 0, i = 0; y < h; y++) {
    const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
    for (let X = 0; X < w; X++, i++) {
      const x0 = Math.max(0, X - r), x1 = Math.min(w, X + r + 1), m = (S[y1 * (w + 1) + x1] - S[y0 * (w + 1) + x1] - S[y1 * (w + 1) + x0] + S[y0 * (w + 1) + x0]) / ((x1 - x0) * (y1 - y0));
      const q = g[i] / Math.max(1, m), v = q > 0.96 ? 255 : q < 0.55 ? 0 : ((q - 0.55) / 0.41) * 255; p[i * 4] = p[i * 4 + 1] = p[i * 4 + 2] = v;
    }
  }
  x.putImageData(d, 0, 0); return c;
}
/* Dónde está el papel: la zona clara y sin color. Así las letras salen más grandes al leer. */
function cajaPapel(p, w, h) {
  const n = w * h, g = new Uint8Array(n); for (let i = 0, j = 0; i < n; i++, j += 4) g[i] = (p[j] * 77 + p[j + 1] * 150 + p[j + 2] * 29) >> 8;
  const alto = g.slice().sort()[Math.floor(n * 0.92)], C = new Uint16Array(w), F = new Uint16Array(h);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) { const j = i * 4; if (g[i] > alto * 0.6 && Math.max(p[j], p[j + 1], p[j + 2]) - Math.min(p[j], p[j + 1], p[j + 2]) < 58) { C[x]++; F[y]++; } }
  // El tramo seguido más largo con bastante papel; se perdonan huecos chicos (letras negras, dobleces).
  const tramo = (A, max) => { const min = Math.max(...A) * 0.45, hueco = Math.ceil(A.length * 0.03); let mejor = [0, max], tam = 0, ini = -1, ult = -1; for (let i = 0; i <= A.length; i++) { if (i < A.length && A[i] >= min) { if (ini < 0) ini = i; ult = i; } else if (ini >= 0 && (i === A.length || i - ult > hueco)) { if (ult - ini > tam) { tam = ult - ini; mejor = [ini, ult + 1]; } ini = -1; } } return mejor; };
  const [x0, x1] = tramo(C, w), [y0, y1] = tramo(F, h), m = Math.round(w * 0.012); if (x1 - x0 < w * 0.25 || y1 - y0 < h * 0.12) return { x: 0, y: 0, w, h };
  const X = Math.max(0, x0 - m), Y = Math.max(0, y0 - m); return { x: X, y: Y, w: Math.min(w, x1 + m) - X, h: Math.min(h, y1 + m) - Y };
}
function recortarPapel(fuente, w, h) {
  const k = Math.min(1, 240 / w), c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k); const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(fuente, 0, 0, c.width, c.height);
  const b = cajaPapel(x.getImageData(0, 0, c.width, c.height).data, c.width, c.height); if (b.w * b.h > c.width * c.height * 0.94) return { f: fuente, w, h };
  const d = document.createElement('canvas'); d.width = Math.round(b.w / k); d.height = Math.round(b.h / k); d.getContext('2d', { willReadFrequently: true }).drawImage(fuente, b.x / k, b.y / k, d.width, d.height, 0, 0, d.width, d.height); return { f: d, w: d.width, h: d.height };
}
/* Imagen o lienzo → renglones de texto. */
async function textoDeTicket(fuente, w, h) {
  ({ f: fuente, w, h } = recortarPapel(fuente, w, h));
  const k = Math.min(2.5, Math.max(0.2, 1500 / w)), alto = Math.round(h * k), c = document.createElement('canvas'), pags = []; c.width = Math.round(w * k);
  for (let y = 0; y < alto; y += 3000) {
    c.height = Math.min(3120, alto - y); if (c.height < 40) break; const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high';
    x.drawImage(fuente, 0, -y, c.width, alto); pags.push(await verLienzo(limpiarTicket(c), 8));
  }
  c.width = c.height = 1; soltarOjo();
  return aRenglones(pags).map((r) => r.map((z) => z.s).join(' '));
}

/* ── La cámara a pantalla completa ──────────────────────────────────────── */
/* modo: 'ticket' | 'qr'. al({ lienzo, qrs }) recibe la toma; alQR(texto) devuelve true si con ese QR basta. */
let camViva = null;
function cerrarCamara() {
  const K = camViva; if (!K) return; camViva = null; clearTimeout(K.t);
  if (K.flujo) K.flujo.getTracks().forEach((t) => t.stop());
  document.removeEventListener('visibilitychange', K.oculta); document.removeEventListener('keydown', K.tecla); K.el.remove(); document.documentElement.classList.remove('con-camara'); if (K.foco && K.foco.isConnected) K.foco.focus();
}
const puedeCamara = () => !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
/* Una página no puede abrir los ajustes del teléfono: se dice dónde está el permiso. */
function pasosPermiso() {
  const u = navigator.userAgent;
  return /iPhone|iPad|iPod/.test(u) ? ['Abre <b>Ajustes</b> del iPhone', 'Entra a <b>Apps</b> y luego a <b>Safari</b>', 'En <b>Cámara</b> elige <b>Permitir</b> o <b>Preguntar</b>'] : /Android/.test(u) ? ['Deja apretado el ícono de la app y toca <b>Información</b>', 'Entra a <b>Permisos</b> y luego a <b>Cámara</b>', 'Elige <b>Permitir</b>'] : ['Toca el ícono junto a la dirección de la página', 'En <b>Cámara</b> elige <b>Permitir</b>'];
}
async function abrirCamara({ modo = 'ticket', para, al, alQR, alArchivo }) {
  cerrarCamara();
  const el = document.createElement('div'), K = camViva = { el, modo, qrs: new Set(), bien: 0, ant: null, foco: document.activeElement }; el.id = 'camara'; el.className = `camara es-${modo}`; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', modo === 'qr' ? 'Escanear código QR' : 'Foto del ticket');
  el.innerHTML = `<video playsinline muted autoplay></video><div class="cam-marco"><i></i><i></i><i></i><i></i></div>
    <div class="cam-arriba"><button class="cam-btn" data-cam="cerrar" aria-label="Cerrar cámara">${ic('i-x')}</button><button class="cam-btn" data-cam="luz" aria-label="Encender la luz" hidden>${ic('i-luz')}</button></div>
    <p class="cam-pista" role="status">${modo === 'qr' ? 'Apunta al código QR' : 'Abriendo la cámara…'}</p>
    <div class="cam-perm" hidden></div><input id="camFoto" class="solo-lector" type="file" accept="image/*" capture="environment" tabindex="-1" aria-label="Tomar foto con la cámara del teléfono">
    <div class="cam-abajo"><label class="cam-btn con-t" for="camArch">${ic('i-imagen')}<span>Foto o PDF</span></label><input id="camArch" class="solo-lector" type="file" accept="image/*,.pdf,application/pdf,.xml,text/xml" multiple>${modo === 'ticket' ? `<button class="cam-dispara" data-cam="tomar" aria-label="Tomar la foto"></button>` : '<span></span>'}<button class="cam-btn con-t" data-cam="mano">${ic('i-lista')}<span>A mano</span></button></div>`;
  document.body.append(el); document.documentElement.classList.add('con-camara');
  const v = el.querySelector('video'), pista = el.querySelector('.cam-pista'), marco = el.querySelector('.cam-marco'), di = (t) => { if (pista.textContent !== t) pista.textContent = t; };
  const archivos = (L) => { cerrarCamara(); if (L.length) alArchivo(L); };
  for (const i of el.querySelectorAll('input')) i.addEventListener('change', (e) => archivos([...e.target.files]));
  // Sin permiso no se cierra al salir: al volver de los ajustes lo intenta sola.
  K.oculta = () => { if (document.hidden) { if (!K.sin) cerrarCamara(); } else if (K.sin === 'permiso' && !K.elige) arranca(); K.elige = false; }; document.addEventListener('visibilitychange', K.oculta);
  K.tecla = (e) => { if (e.key === 'Escape') { e.stopPropagation(); cerrarCamara(); } }; document.addEventListener('keydown', K.tecla);
  // Del recuadro en pantalla a los píxeles del video.
  const recorte = (extra = 0) => { const a = v.getBoundingClientRect(), b = marco.getBoundingClientRect(), k = Math.max(a.width / v.videoWidth, a.height / v.videoHeight), ox = (v.videoWidth * k - a.width) / 2, oy = (v.videoHeight * k - a.height) / 2, m = b.width * extra; const x = Math.max(0, (b.left - a.left - m + ox) / k), y = Math.max(0, (b.top - a.top - m + oy) / k); return { x, y, w: Math.min(v.videoWidth - x, (b.width + 2 * m) / k), h: Math.min(v.videoHeight - y, (b.height + 2 * m) / k) }; };
  const tomar = () => { if (!v.videoWidth || camViva !== K) return; const r = recorte(0.05), c = document.createElement('canvas'); c.width = Math.round(r.w); c.height = Math.round(r.h); c.getContext('2d', { willReadFrequently: true }).drawImage(v, r.x, r.y, r.w, r.h, 0, 0, c.width, c.height); if (navigator.vibrate) navigator.vibrate(30); const q = [...K.qrs]; cerrarCamara(); al({ lienzo: c, qrs: q }); };
  el.addEventListener('click', (e) => {
    if (e.target.closest('label')) K.elige = true;
    const b = e.target.closest('[data-cam]'); if (!b) return; e.stopPropagation(); const a = b.dataset.cam;
    if (a === 'pedir') arranca(true); else if (a === 'recargar') { try { sessionStorage.setItem('mf_cam', JSON.stringify({ modo, para, t: Date.now() })); } catch { /* sin memoria */ } location.reload(); }
    else if (a === 'cerrar') cerrarCamara(); else if (a === 'tomar') tomar(); else if (a === 'mano') { cerrarCamara(); al(null); }
    else if (a === 'luz' && K.pista) { K.luz = !K.luz; K.pista.applyConstraints({ advanced: [{ torch: K.luz }] }).catch(() => {}); b.classList.toggle('on', K.luz); b.setAttribute('aria-label', K.luz ? 'Apagar la luz' : 'Encender la luz'); }
  });
  const perm = el.querySelector('.cam-perm'), foto = '<label class="btn ancho" for="camFoto">Usar la cámara del teléfono</label>';
  const sinCamara = (permiso, otra) => {
    K.sin = permiso ? 'permiso' : 'falla'; el.classList.add('sin-cam'); perm.hidden = false; di('');
    perm.innerHTML = !permiso ? `<b>No pude abrir la cámara</b><button class="btn primario ancho" data-cam="pedir">Intentar otra vez</button>${foto}`
      : !otra ? `<b>Necesito permiso para usar la cámara</b><p>Es para leer tu ticket. La foto no sale de tu teléfono.</p><button class="btn primario ancho" data-cam="pedir">Dar permiso</button>${foto}`
        : `<b>Tu teléfono tiene bloqueada la cámara para esta app</b><ol>${pasosPermiso().map((x) => `<li>${x}</li>`).join('')}</ol><button class="btn primario ancho" data-cam="recargar">Volver a preguntar</button>${foto}`;
  };
  async function arranca(otra) {
   if (K.pide) return; K.pide = true;
   try {
    if (!puedeCamara()) throw new Error('sin cámara');
    const f = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 2560 }, height: { ideal: 1440 } } });
    if (camViva !== K) { f.getTracks().forEach((t) => t.stop()); return; }
    K.flujo = f; K.pista = f.getVideoTracks()[0]; v.srcObject = f; await v.play().catch(() => {});
    try { if (K.pista.getCapabilities && K.pista.getCapabilities().torch) el.querySelector('[data-cam="luz"]').hidden = false; } catch { /* sin luz */ }
  } catch (e) {
    if (camViva === K) sinCamara(e && e.name === 'NotAllowedError', otra || K.sin === 'permiso'); return;
   } finally { K.pide = false; }
   K.sin = ''; perm.hidden = true; el.classList.remove('sin-cam'); if (modo === 'qr') di('Apunta al código QR'); paso();
  }
  const mira = document.createElement('canvas'), mx = mira.getContext('2d', { willReadFrequently: true }), qc = document.createElement('canvas'); let vuelta = 0;
  const paso = async () => {
    if (camViva !== K) return;
    if (v.videoWidth && v.readyState >= 2) {
      const r = recorte();
      if (vuelta++ % (modo === 'qr' ? 1 : 3) === 0) { // el QR se busca mientras acomodas el ticket
        const k = Math.min(1, 720 / Math.max(r.w, r.h)); qc.width = Math.round(r.w * k); qc.height = Math.round(r.h * k); qc.getContext('2d', { willReadFrequently: true }).drawImage(v, r.x, r.y, r.w, r.h, 0, 0, qc.width, qc.height);
        for (const t of await leerQRs(qc).catch(() => [])) { if (camViva !== K) return; if (!K.qrs.has(t)) { K.qrs.add(t); if (alQR(t)) { if (navigator.vibrate) navigator.vibrate(30); cerrarCamara(); return; } if (modo === 'qr') di('Ese código no es de tu constancia'); } }
      }
      if (camViva !== K) return;
      if (modo === 'ticket') {
        mira.width = 220; mira.height = Math.round((220 * r.h) / r.w); mx.drawImage(v, r.x, r.y, r.w, r.h, 0, 0, mira.width, mira.height);
        const t = mirarToma(mx.getImageData(0, 0, mira.width, mira.height).data, mira.width, mira.height, K.ant), p = pistaToma(t); K.ant = t.g;
        di(p.t); K.bien = p.ok ? K.bien + 1 : 0; marco.classList.toggle('bien', !!p.ok); marco.style.setProperty('--av', Math.min(1, K.bien / 5));
        if (K.bien >= 5) { tomar(); return; }
      }
    }
    K.t = setTimeout(paso, 170);
  };
  arranca();
}
