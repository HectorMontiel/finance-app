/* Mis Finanzas — facturas que se piden solas: el robot (robot/robot.py) para las tiendas que lo permiten y, para las demás,
   el atajo «Llenar factura», que llena la página en el propio iPhone. Se carga después de facturas.js. */
'use strict';

const robots = () => E.robot || (E.robot = {});
const enMarcha = (r) => !!r && (r.estado === 'cola' || r.estado === 'haciendo');
const POR_QUE = {
  captcha: ['Pide comprobar que eres una persona', 'Ese paso sólo lo puedes hacer tú. Lo demás te lo lleno.'], bloqueo: ['Su página no deja entrar al robot', 'Hazla desde tu teléfono: te la lleno ahí.'],
  rechazo: ['La página no la aceptó', ''], yafacturada: ['Ese ticket ya estaba facturado', 'Busca la factura en tu correo o pídele a la tienda que te la reenvíe.'],
  falta: ['Falta un dato', 'Revisa los datos de tu ticket y los tuyos.'], caida: ['Su página no abrió', 'Puede estar caída. Intenta más tarde.'],
  atorado: ['No pude pasar de una pantalla', 'Su página pidió algo que no reconozco. No se hizo ninguna factura.'], cambio: ['Su página cambió', 'No encontré dónde escribir. No se hizo ninguna factura.'], fallo: ['Se interrumpió', 'No se hizo ninguna factura.'],
};
/* ¿Está completa para que la haga el robot? */
const listaRobot = (f) => { const t = tiendaF(f.tienda), r = robots()[f.id]; return !!(t && t.bot && f.estado === 'por' && f.total && f.f && datosListos() && fiscalMio().correo && !faltaDelTicket(f.tienda, f.datos.campos).length && !(r && r.estado !== 'ayuda')); };
async function cargarRobot() {
  if (E.demo || !facs().some((f) => f.estado === 'por' || f.estado === 'pedida')) return;
  const { data, error } = await sb.from('facturas_robot').select('id,estado,motivo,detalle'); if (error) return;
  E.robot = Object.fromEntries((data || []).map((r) => [r.id, r])); if (data.some(enMarcha)) vigilarRobot();
}
/* Mientras haya una en marcha se pregunta cada 6 segundos, sólo con la app a la vista. */
function vigilarRobot() {
  if (E.robotT) return;
  E.robotT = setInterval(async () => {
    if (document.visibilityState !== 'visible') return;
    const de = Object.fromEntries(Object.values(robots()).map((r) => [r.id, r.estado]));
    try { await cargarRobot(); } catch { return; }
    const L = Object.values(robots()), nuevas = L.filter((r) => de[r.id] && de[r.id] !== r.estado); if (!L.some(enMarcha)) { clearInterval(E.robotT); E.robotT = null; } if (!nuevas.length) return;
    const h = $('#hoja [data-robot]'), id = h && !$('#hoja').hidden ? h.dataset.robot : '', f = facPorId(id); // el ticket puede juntarse con su factura al recargar
    if (nuevas.some((r) => r.estado === 'lista')) await cargarFacturas().catch(() => {});
    if (E.vista === 'facturas') repintar();
    if (f && nuevas.some((r) => r.id === id)) { const g = facPorId(id) || facs().find((x) => x.estado === 'lista' && f.mov && x.mov === f.mov); if (g) (g.estado === 'lista' ? hojaLista : hojaPedir)(g); else cerrarHoja(); }
    const ok = nuevas.filter((r) => r.estado === 'lista').length; if (ok) avisar(ok === 1 ? 'Ya salió tu factura' : `Ya salieron ${ok} facturas`);
  }, 6000);
}
async function pedirRobot(f, otra) {
  const v = veredicto(f); await guardaFac(f); if (f.sinSubir) throw new Error('No hay internet. Intenta en un momento.');
  await llamar('facturas', { accion: 'robot', id: f.id, uso: v.uso, reg: v.reg, ...(otra ? { otra: true } : {}) }); robots()[f.id] = { id: f.id, estado: 'cola' }; vigilarRobot();
}
const textoRobot = (f) => { const r = robots()[f.id]; if (!r || f.estado !== 'por') return ''; return enMarcha(r) ? 'La estoy pidiendo' : r.estado === 'revisar' ? '<span class="sube">Revisa si llegó a tu correo</span>' : r.estado === 'ayuda' ? `<span class="sube">${esc((POR_QUE[r.motivo] || POR_QUE.atorado)[0])}</span>` : ''; };
/* Arriba de los tickets: todas de un toque. */
function tarjetaRobot(por) {
  const L = por.filter(listaRobot); if (!L.length) return '';
  return `<div class="llamado" style="margin-top:14px"><button class="toda" data-acc="facRobotTodas"><span class="ic">${ic('i-chispa')}</span><span><b>${L.length === 1 ? `Pedir por mí la de ${esc(L[0].comercio)}` : `Pedir por mí estas ${L.length} facturas`}</b><span>Lleno sus páginas y las pido con tus datos</span></span></button>${ic('i-der')}</div>`;
}

/* ── Llenarla en el iPhone ──────────────────────────────────────────────── */
/* Los datos viajan en el portapapeles: el atajo los lee ahí y no se conecta a ningún servidor. */
function datosLlenar(f, v) { const F = fiscalMio(); return JSON.stringify({ mf: 1, campos: f.datos.campos || {}, total: f.total ? f.total.toFixed(2) : '', fecha: f.f || '', hora: f.datos.h || '', rfc: F.rfc, nombre: F.nombre, cp: F.cp, correo: F.correo || '', reg: v.reg, uso: v.uso }); }
const enlaceLlenar = () => { const u = new URL('instalar.html?que=llenar', location.href).href; return esApp() ? u.replace(/^https:/, 'x-safari-https:') : u; };
function bloqueLlenar(u, n) {
  return `<h4>Llénala de un toque</h4><ol class="pasos"><li><div>Toca <b>Copiar y abrir</b>.</div></li><li><div>En la página toca <b>Compartir</b> y elige <b>Llenar factura</b>.</div></li><li><div>Revisa, marca el captcha si lo pide y envía.</div></li></ol>
    <a class="btn primario ancho" data-acc="facLlenar" href="${esc(u.href)}" target="_blank" rel="noopener">${ic('i-enviar')}<span>Copiar y abrir ${esc(n || u.hostname.replace(/^www\d?\./, ''))}</span></a>
    <a class="btn ancho" style="margin-top:8px" href="${esc(enlaceLlenar())}"${esApp() ? '' : ' target="_blank" rel="noopener"'}>${ic('i-descargar')}Instalar «Llenar factura»</a><p class="texto-3 peq centro" style="margin:6px 0 0">Se instala una sola vez.</p>`;
}
/* Lo que se ve al pedir una factura con página propia. */
function cuerpoPortal(f, t, u, v, copiar) {
  const r = robots()[f.id], falta = faltaDelTicket(f.tienda, f.datos.campos), n = (t && t.n) || '', yo = `${esIOS() && u ? `${bloqueLlenar(u, n)}<details class="como-ec"><summary>Copiar dato por dato</summary>${copiar}</details>` : copiar}`;
  if (enMarcha(r)) return `<div class="fa-espera" data-robot="${esc(f.id)}"><span class="gira" style="display:inline-block">${ic('i-actualizar')}</span><b>${r.estado === 'cola' ? 'En la fila' : `Llenando la página de ${esc(n)}`}</b><span>Tarda uno o dos minutos. Puedes cerrar la app: te aviso si tienes los avisos encendidos.</span></div>${r.estado === 'cola' ? '<button class="btn ancho" data-acc="facRobotNo">Cancelar</button>' : ''}`;
  if (r && ['revisar', 'lista'].includes(r.estado)) return `<div class="fa-prob mal"><b>Puede que ya haya salido</b><span>Pedí la factura, pero la página no confirmó. Revisa tu correo antes de pedirla otra vez, para no tener dos.</span></div>${subirArch('faLlegoB', 'btn primario ancho', `${ic('i-mas')}Ya me llegó: subirla`)}<button class="btn ancho" style="margin-top:8px" data-acc="facRobotOtra">No llegó, pedirla otra vez</button>`;
  const q = r && r.estado === 'ayuda' ? POR_QUE[r.motivo] || POR_QUE.atorado : null, aviso = q ? `<div class="fa-prob mal" style="margin-bottom:12px"><b>${esc(q[0])}</b><span>${esc(r.motivo === 'rechazo' && r.detalle ? `Dice: «${r.detalle}». Compara los datos con tu ticket.` : q[1])}</span></div>` : '';
  if (!t || !t.bot || (r && ['captcha', 'bloqueo'].includes(r.motivo))) return `${aviso}${yo}`;
  if (falta.length || !fiscalMio().correo) return `${aviso}<div class="fa-espera">${ic('i-lista')}<b>Falta ${esc(falta.length ? falta.map((k) => CAMPO[k][0]).join(' y ') : 'tu correo')}</b><span>Con eso la pido por ti.</span></div><button class="btn primario ancho" data-acc="${falta.length ? 'facEditar' : 'facDatos'}">Ponerlo</button><details class="como-ec"><summary>Prefiero hacerlo yo</summary>${yo}</details>`;
  return `${aviso}<button class="btn primario ancho" data-acc="facRobot">${ic('i-chispa')}${q ? 'Intentar otra vez' : 'Pedirla por mí'}</button><p class="texto-2 peq" style="margin:8px 2px 0">Escribo tus datos fiscales y los del ticket en la página de ${esc(n)}, acepto sus condiciones y pido la factura a tu nombre.</p><details class="como-ec"><summary>Prefiero hacerlo yo</summary>${yo}</details>`;
}
const ACC_ROBOT = {
  facRobot: async (d, b) => { const f = deTmp(); b.disabled = true; try { await pedirRobot(f); hojaPedir(f); } catch (e) { b.disabled = false; decirError(e.message); } },
  facRobotOtra: async (d, b) => { const f = E.facTmp; if (!confirm('Si la primera sí salió, tendrás dos facturas de la misma compra. ¿Ya revisaste tu correo?')) return; b.disabled = true; try { await pedirRobot(f, true); hojaPedir(f); } catch (e) { b.disabled = false; decirError(e.message); } },
  facRobotNo: async () => { const f = E.facTmp, { error } = await sb.from('facturas_robot').delete().eq('id', f.id); if (error) return decirError('No se pudo cancelar.'); await cargarRobot(); hojaPedir(f); if (!robots()[f.id]) avisar('Cancelada'); return null; },
  facRobotTodas: async (d, b) => {
    const L = facs().filter(listaRobot); if (!L.length || !confirm(`Voy a pedir ${L.length === 1 ? '1 factura' : `${L.length} facturas`} a tu nombre en: ${[...new Set(L.map((f) => f.comercio))].join(', ')}. Escribo tus datos fiscales en su página y acepto sus condiciones. ¿Seguimos?`)) return;
    b.disabled = true; let n = 0, err = ''; for (const f of L) { try { await pedirRobot(f); n++; } catch (e) { err = e.message; } } repintar(); avisar(n ? `${n === 1 ? 'Va 1 factura' : `Van ${n} facturas`} en camino` : err);
  },
  // Los dos en el mismo toque: si se espera a que termine de copiar, el iPhone ya no deja abrir la página.
  facLlenar: (d, b) => { const f = E.facTmp; copiarTxt(datosLlenar(f, veredicto(f))).then((ok) => { if (ok) avisar('Copiado. Ahí toca Compartir y Llenar factura', null, 4000); }); window.open(b.href, '_blank', 'noopener'); },
};
