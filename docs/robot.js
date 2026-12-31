/* Mis Finanzas — facturas que se piden solas: el robot (robot/robot.py) entra a la página de cualquier tienda, la llena y la pide.
   Si la página quiere comprobar que eres una persona, su pantalla se ve aquí y la tocas tú. Igual en iPhone, Android y computadora. */
'use strict';

const robots = () => E.robot || (E.robot = {});
const enMarcha = (r) => !!r && ['cola', 'haciendo', 'mano'].includes(r.estado);
const POR_QUE = {
  captcha: ['Pide comprobar que eres una persona', 'Ese paso te toca a ti. Pídela otra vez con la app abierta: te enseño la pantalla y sigo yo.'], bloqueo: ['Su página no deja entrar al robot', 'Esta tienda sólo acepta que entres tú.'],
  rechazo: ['La página no la aceptó', ''], yafacturada: ['Ese ticket ya estaba facturado', 'Busca la factura en tu correo o pídele a la tienda que te la reenvíe.'],
  falta: ['Falta un dato', 'Revisa los datos de tu ticket y los tuyos.'], cuenta: ['Pide tener cuenta en su página', 'Entra tú: tu contraseña no la pido ni la guardo.'],
  direccion: ['Esa dirección no abre', 'Revísala en tu ticket y corrígela.'], caida: ['Su página no abrió', 'Puede estar caída. Intenta más tarde.'],
  atorado: ['No pude pasar de una pantalla', 'No se hizo ninguna factura. Intenta con la app abierta para ayudarme en ese paso.'], cambio: ['Su página cambió', 'No encontré dónde escribir. No se hizo ninguna factura.'], fallo: ['Se interrumpió', 'No se hizo ninguna factura.'],
};
/* ¿Está completa para que la haga el robot? */
const urlDe = (f) => { const t = tiendaF(f.tienda); return t && t.modo ? null : enlaceSeguro((t && t.url) || f.datos.url); };
/* Lo que el robot ya sabe de esa página por otras veces: 'cuenta' o 'bloqueo' si no se puede. La clave es la misma que arma robot.py. */
const sitioRobot = (u) => `${u.hostname.toLowerCase().replace(/^www\d?\./, '')}${u.pathname.toLowerCase()}`.replace(/[^a-z0-9.-]+/g, '.').replace(/^\.+|\.+$/g, '').slice(0, 120);
const noSePuede = (f) => { const u = urlDe(f); return (u && (E.robotSabe || {})[sitioRobot(u)]) || ''; };
const listaRobot = (f) => { const c = f.datos.campos || {}, r = robots()[f.id]; return !!(f.estado === 'por' && urlDe(f) && !noSePuede(f) && f.total && f.f && Object.values(c).some(Boolean) && datosListos() && fiscalMio().correo && !faltaDelTicket(f.tienda, c).length && !(r && (r.estado !== 'ayuda' || ['bloqueo', 'cuenta', 'yafacturada'].includes(r.motivo)))); };
async function cargarRobot() {
  if (E.demo || !facs().some((f) => f.estado === 'por' || f.estado === 'pedida')) return;
  if (!E.robotSabe) { E.robotSabe = {}; const { data: S } = await sb.from('robot_memoria').select('sitio,motivo').in('motivo', ['cuenta', 'bloqueo']).gte('mal', 1).limit(1000); for (const x of S || []) E.robotSabe[x.sitio] = x.motivo; }
  const { data, error } = await sb.from('facturas_robot').select('id,estado,motivo,detalle'); if (error) return;
  E.robot = Object.fromEntries((data || []).map((r) => [r.id, r])); if (data.some(enMarcha)) vigilarRobot();
}
/* Mientras haya una en marcha se pregunta cada 4 segundos, sólo con la app a la vista. */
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
    const m = nuevas.find((r) => r.estado === 'mano'), g = m && facPorId(m.id); if (g && $('#hoja').hidden) hojaPedir(g); // te toca a ti: se abre sola
  }, 4000);
}
async function pedirRobot(f, otra) {
  const v = veredicto(f); await guardaFac(f); if (f.sinSubir) throw new Error('No hay internet. Intenta en un momento.');
  await llamar('facturas', { accion: 'robot', id: f.id, url: urlDe(f).href, uso: v.uso, reg: v.reg, ...(otra ? { otra: true } : {}) }); robots()[f.id] = { id: f.id, estado: 'cola' }; vigilarRobot();
}
const textoRobot = (f) => { const r = robots()[f.id]; if (!r || f.estado !== 'por') return ''; return r.estado === 'mano' ? '<span class="sube">Te toca un paso: ábrela</span>' : enMarcha(r) ? 'La estoy pidiendo' : r.estado === 'revisar' ? '<span class="sube">Revisa si llegó a tu correo</span>' : r.estado === 'ayuda' ? `<span class="sube">${esc((POR_QUE[r.motivo] || POR_QUE.atorado)[0])}</span>` : ''; };
/* Arriba de los tickets: todas de un toque. */
function tarjetaRobot(por) {
  const L = por.filter(listaRobot); if (!L.length) return '';
  return `<div class="llamado" style="margin-top:14px"><button class="toda" data-acc="facRobotTodas"><span class="ic">${ic('i-chispa')}</span><span><b>${L.length === 1 ? `Pedir por mí la de ${esc(L[0].comercio)}` : `Pedir por mí estas ${L.length} facturas`}</b><span>Lleno sus páginas y las pido con tus datos</span></span></button>${ic('i-der')}</div>`;
}

/* ── Te toca a ti: la pantalla del robot en vivo ───────────────────────── */
const MANO = { captcha: ['Comprueba que eres tú', 'Marca el recuadro o escribe las letras. Después sigo yo.'], falta: ['Falta un dato de tu ticket', 'Toca la casilla vacía y escríbelo abajo.'] };
const cuerpoMano = (f, r) => { const [t, d] = MANO[r.motivo] || ['Ayúdame en este paso', 'Toca en la página lo que sigue. Así aprendo y a la próxima lo hago solo.']; return `<div data-robot="${esc(f.id)}"><h4 style="margin-bottom:2px">${t}</h4><p class="texto-2 peq" style="margin:0 0 10px">${d}</p>
  <div class="rb-pant" id="rbPant"><span class="gira">${ic('i-actualizar')}</span></div>
  <form class="rb-esc" data-form="rbEscribe"><input id="rbTxt" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" maxlength="100" placeholder="Escribir en la casilla" aria-label="Escribir en la casilla que tocaste"><button class="btn" type="button" data-acc="rbEscribe">Poner</button><button class="btn" type="button" data-acc="rbBorra" aria-label="Vaciar la casilla">Vaciar</button></form>
  <button class="btn primario ancho" data-acc="rbSigue">${ic('i-check')}Listo, sigue tú</button><button class="enlace" style="display:block;margin:10px auto 0" data-acc="rbDeja">Dejarla por ahora</button></div>`; };
const tocarRobot = (id, t) => sb.rpc('tocar_robot', { q: id, t }).then(({ data, error }) => !error && data === true);
/* Trae la imagen cuando cambia y manda lo que tocas. Se apaga al cerrar la hoja. */
function verRobot(f) {
  const C = $('#rbPant'); if (!C) return; let n = 0, w = 460, h = 820, ini = null; const vivo = () => C.isConnected && !$('#hoja').hidden;
  const punto = (e) => { const q = C.getBoundingClientRect(); return { x: Math.round((e.clientX - q.left) / q.width * w), y: Math.round((e.clientY - q.top) / q.height * h) }; };
  C.onpointerdown = (e) => { ini = punto(e); C.setPointerCapture(e.pointerId); };
  C.onpointerup = (e) => {
    if (!ini) return; const p = punto(e), dy = ini.y - p.y, dx = ini.x - p.x; if (Math.hypot(dx, dy) > 14) tocarRobot(f.id, { t: 'mueve', x: dx, y: dy }); else {
      const m = document.createElement('i'); m.style.left = `${p.x / w * 100}%`; m.style.top = `${p.y / h * 100}%`; C.append(m); setTimeout(() => m.remove(), 700); vibrar(8); tocarRobot(f.id, { t: 'toca', ...p }); }
    ini = null;
  };
  (async function mira() {
    while (vivo()) {
      const { data } = await sb.rpc('ver_robot', { q: f.id, tengo: n }).then((x) => x, () => ({})), x = data && data[0];
      if (x && x.img && vivo()) { n = x.n; w = x.w; h = x.h; let i = C.querySelector('img'); if (!i) { C.innerHTML = ''; i = new Image(); i.alt = 'Página de la tienda'; i.draggable = false; C.append(i); } i.src = `data:image/jpeg;base64,${x.img}`; }
      await new Promise((ok) => setTimeout(ok, 900));
    }
  })();
}
/* ── En tu propio aparato: abres la página de la tienda y tus datos se escriben solos. Para las que no dejan entrar al robot. ── */
const APK_LLENA = 2, enCompu = () => !esAndroid() && !esIOS() && !(navigator.maxTouchPoints > 1 && /Mac/.test(navigator.userAgent));
const cargaLlenar = (f, u, v, L) => { const F = fiscalMio(); return { u: u.href, D: { campos: f.datos.campos || {}, total: f.total ? f.total.toFixed(2) : '', fecha: f.f || '', hora: f.datos.h || '', rfc: F.rfc, nombre: F.nombre, cp: F.cp, correo: F.correo, reg: String(v.reg), uso: v.uso, comercio: f.comercio || '' }, L: L.map((x) => [x[0], String(x[2] || x[1])]) }; };
/* El botón de la barra de favoritos: lee lo que la app copió y lo escribe en la página abierta. No envía nada. */
const botonBarra = (js) => `javascript:${encodeURIComponent(`(async()=>{${js}
let t='';try{t=await navigator.clipboard.readText()}catch(e){}
if(t.slice(0,3)!=='MF1')t=prompt('Pega aqui tus datos (Ctrl+V) y acepta')||'';
if(t.slice(0,3)!=='MF1')return alert('Primero toca "Copiar y abrir" en Mis Finanzas.');
const r=llenarFactura(JSON.parse(t.slice(3)),{});
alert(r.puestos.length?'Listo: escribi '+r.puestos.length+' datos. Revisa y continua.'+(r.captcha?' El captcha te toca a ti.':''):'Aqui no hay casillas que llenar. Avanza y toca otra vez.')})()`)}`;
async function ponerBoton() { const a = $('#llBoton'); if (!a) return; try { if (!E.llenador) { const r = await fetch('llenador.js?v=47'); if (!r.ok) throw 0; E.llenador = await r.text(); } a.href = botonBarra(E.llenador); } catch { a.replaceWith('No se pudo preparar. Abre esto otra vez.'); } }
function cuerpoAparato(f, u, v, L, n, copiar) {
  const quien = n ? `la página de ${esc(n)}` : 'su página', mano = `<details class="como-ec"><summary>Copiar los datos yo</summary>${copiar}</details>`;
  if (E.facFuera === f.id) return `<div class="fa-espera">${ic('i-lista')}<b>¿Ya la pediste?</b><span>Si la página dijo que salió, márcala.</span></div><button class="btn primario ancho" data-acc="facPedida">${ic('i-check')}Sí, ya la pedí</button><button class="btn ancho" style="margin-top:8px" data-acc="llOtra">Todavía no</button>`;
  if (!u || u.protocol !== 'https:') return copiar;
  if (esAndroid()) {
    const A = apkDatos();
    if (A && A.v >= APK_LLENA) return `<a class="btn primario ancho" data-acc="llAbre" href="intent://facturar?n=${A.n}&d=${encodeURIComponent(JSON.stringify(cargaLlenar(f, u, v, L))).replace(/'/g, '%27')}#Intent;scheme=misfinanzas;package=${PAQUETE};end">${ic('i-chispa')}Abrir y llenar</a><p class="texto-2 peq" style="margin:8px 2px 0">Abro ${quien} aquí y escribo tus datos. Tú revisas y tocas el botón final.</p>${mano}`;
    return `<a class="btn primario ancho" href="${APK_URL}" download>${ic('i-descargar')}${A ? 'Actualizar la app' : 'Descargar la app'}</a><p class="texto-2 peq" style="margin:8px 2px 0">Con ${A ? 'la versión nueva' : 'la app para Android'} abro ${quien} y escribo tus datos por ti.</p>${mano}`;
  }
  if (enCompu()) { setTimeout(ponerBoton); return `<button class="btn primario ancho" data-acc="llCopia">${ic('i-enviar')}Copiar y abrir</button><p class="texto-2 peq" style="margin:8px 2px 0">Se abre ${quien}. Ahí toca <b>Llenar factura</b> en tu barra de favoritos.</p><details class="como-ec"${leer('mf_barra') ? '' : ' open'}><summary>Poner el botón (una sola vez)</summary><p class="texto-2 peq">Arrastra esto a tu barra de favoritos. Si no la ves, aprieta <b>Ctrl + Mayús + B</b>.</p><a class="btn ancho" id="llBoton" draggable="true">Llenar factura</a></details>${mano}`; }
  return copiar;
}
/* Lo que se ve al pedir una factura con página propia. */
function cuerpoPortal(f, t, u, v, copiar, L) {
  const r = robots()[f.id], falta = faltaDelTicket(f.tienda, f.datos.campos), n = (t && t.n) || (u ? u.hostname.replace(/^www\d?\./, '') : ''), facil = t && t.facil ? `<div class="fa-prob" style="margin-top:12px"><b>${esc(t.facil[0])}</b><span>${esc(t.facil[1])}</span></div><a class="btn ancho" style="margin-top:8px" href="${esc(t.facil[2])}" target="_blank" rel="noopener">${ic('i-enviar')}Abrir WhatsApp</a>` : '', yo = cuerpoAparato(f, u, v, L, n, copiar) + facil;
  if (r && r.estado === 'mano') { setTimeout(() => verRobot(f)); return cuerpoMano(f, r); }
  if (enMarcha(r)) return `<div class="fa-espera" data-robot="${esc(f.id)}"><span class="gira" style="display:inline-block">${ic('i-actualizar')}</span><b>${r.estado === 'cola' ? 'En la fila' : `Llenando la página de ${esc(n)}`}</b><span>Tarda uno o dos minutos. Puedes cerrar la app: te aviso si tienes los avisos encendidos.</span></div>${r.estado === 'cola' ? '<button class="btn ancho" data-acc="facRobotNo">Cancelar</button>' : ''}`;
  if (E.facFuera === f.id) return yo;
  if (r && ['revisar', 'lista'].includes(r.estado)) return `<div class="fa-prob mal"><b>Puede que ya haya salido</b><span>Pedí la factura, pero la página no confirmó. Revisa tu correo antes de pedirla otra vez, para no tener dos.</span></div>${subirArch('faLlegoB', 'btn primario ancho', `${ic('i-mas')}Ya me llegó: subirla`)}<button class="btn ancho" style="margin-top:8px" data-acc="facRobotOtra">No llegó, pedirla otra vez</button>`;
  const q = r && r.estado === 'ayuda' ? POR_QUE[r.motivo] || POR_QUE.atorado : null, aviso = q ? `<div class="fa-prob mal" style="margin-bottom:12px"><b>${esc(q[0])}</b><span>${esc(r.motivo === 'rechazo' && r.detalle ? `Dice: «${r.detalle}». Compara los datos con tu ticket.` : q[1])}</span></div>` : '';
  if (r && r.estado === 'ayuda' && ['bloqueo', 'cuenta', 'yafacturada'].includes(r.motivo)) return `${aviso}${yo}`;
  const no = !r && noSePuede(f); if (no) return `${enCompu() || esAndroid() ? '' : `<div class="fa-prob mal" style="margin-bottom:12px"><b>${esc(POR_QUE[no][0])}</b><span>${esc(POR_QUE[no][1])}</span></div>`}${yo}<button class="enlace" style="display:block;margin:12px auto 0" data-acc="facRobot">Intentar por mí de todos modos</button>`;
  const nada = !Object.values(f.datos.campos || {}).some(Boolean); if (nada) falta.push('ticket');
  if (falta.length || !fiscalMio().correo || !f.total || !f.f) return `${aviso}<div class="fa-espera">${ic('i-lista')}<b>Falta ${esc(falta.length ? falta.map((k) => CAMPO[k][0].replace(/^(?!TC|TR|ID|Web)./, (x) => x.toLowerCase())).join(' y ') : !f.total ? 'el total' : !f.f ? 'la fecha' : 'tu correo')}</b><span>Con eso la pido por ti.</span></div><button class="btn primario ancho" data-acc="${falta.length || !f.total || !f.f ? 'facEditar' : 'facDatos'}">Ponerlo</button><details class="como-ec"><summary>Prefiero hacerlo yo</summary>${yo}</details>`;
  return `${aviso}<button class="btn primario ancho" data-acc="facRobot">${ic('i-chispa')}${q ? 'Intentar otra vez' : 'Pedirla por mí'}</button><p class="texto-2 peq" style="margin:8px 2px 0">Escribo tus datos fiscales y los del ticket en la página de ${esc(n)}, acepto sus condiciones y pido la factura a tu nombre. Si pide un captcha, te enseño la pantalla aquí.${u && u.protocol === 'http:' ? ' <b>Ojo:</b> esa página no protege lo que se le escribe.' : ''}</p><details class="como-ec"><summary>Prefiero hacerlo yo</summary>${yo}</details>`;
}
const ACC_ROBOT = {
  facRobot: async (d, b) => { const f = deTmp(); b.disabled = true; try { await pedirRobot(f); hojaPedir(f); } catch (e) { b.disabled = false; decirError(e.message); } },
  facRobotOtra: async (d, b) => { const f = E.facTmp; if (!confirm('Si la primera sí salió, tendrás dos facturas de la misma compra. ¿Ya revisaste tu correo?')) return; b.disabled = true; try { await pedirRobot(f, true); hojaPedir(f); } catch (e) { b.disabled = false; decirError(e.message); } },
  facRobotNo: async () => { const f = E.facTmp, { error } = await sb.from('facturas_robot').delete().eq('id', f.id); if (error) return decirError('No se pudo cancelar.'); await cargarRobot(); hojaPedir(f); if (!robots()[f.id]) avisar('Cancelada'); return null; },
  facRobotTodas: async (d, b) => {
    const L = facs().filter(listaRobot); if (!L.length || !confirm(`Voy a pedir ${L.length === 1 ? '1 factura' : `${L.length} facturas`} a tu nombre en: ${[...new Set(L.map((f) => f.comercio))].join(', ')}. Escribo tus datos fiscales en su página y acepto sus condiciones. ¿Seguimos?`)) return;
    b.disabled = true; let n = 0, err = ''; for (const f of L) { try { await pedirRobot(f); n++; } catch (e) { err = e.message; } } repintar(); avisar(n ? `${n === 1 ? 'Va 1 factura' : `Van ${n} facturas`} en camino` : err);
  },
  rbEscribe: async () => { const i = $('#rbTxt'), v = i.value; if (!v) return; if (await tocarRobot(E.facTmp.id, { t: 'escribe', v })) i.value = ''; else avisar('No se pudo. Intenta otra vez.'); },
  rbBorra: () => { tocarRobot(E.facTmp.id, { t: 'borra' }); },
  rbSigue: async (d, b) => { b.disabled = true; if (await tocarRobot(E.facTmp.id, { t: 'sigue' })) { robots()[E.facTmp.id].estado = 'haciendo'; hojaPedir(E.facTmp); } else { b.disabled = false; avisar('No se pudo. Intenta otra vez.'); } },
  llAbre: (d, b) => { const f = E.facTmp; location.href = b.href; setTimeout(() => { E.facFuera = f.id; if (E.facTmp === f && !$('#hoja').hidden) hojaPedir(f); }, 1500); }, // al regresar pregunta si ya salió
  llOtra: () => { E.facFuera = null; hojaPedir(E.facTmp); },
  llCopia: async () => { const f = E.facTmp, t = tiendaF(f.tienda), v = veredicto(f), u = enlaceSeguro((t && t.url) || f.datos.url); if (!await copiarTxt(`MF1${JSON.stringify(cargaLlenar(f, u, v, listaCopiar(f, v)).D)}`)) return; guardar('mf_barra', '1'); window.open(u.href, '_blank', 'noopener'); E.facFuera = f.id; hojaPedir(f); },
  rbDeja: async () => { await tocarRobot(E.facTmp.id, { t: 'deja' }); cerrarHoja(); },
};
