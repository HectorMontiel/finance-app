/* Mis Finanzas — conectar el iPhone: Apple Pay y notificaciones. Se carga antes que app.js. */
'use strict';

const VIAS = { apple_pay: 'Apple Pay', wallet: 'Notificación de Wallet', santander: 'App de Santander', bbva: 'App de BBVA', banamex: 'App de Banamex', banco: 'Notificación' };
const FUENTES = { W: 'Apple Pay', V: 'Wallet', N: 'notificación del banco', C: 'correo' };
const RESULTADOS = { nuevo: 'pago guardado', junto: 'mismo pago, no se repitió', repetido: 'repetido, no se contó', prueba: 'prueba recibida', ignorado: 'no era un pago', rechazado: 'pago rechazado, no se contó', sin_entender: 'no se entendió' };
const fuentesDe = (m) => (m.manual ? '' : [...String((m.extra && m.extra.fuentes) || 'C')].map((x) => FUENTES[x]).filter(Boolean).join(', '));

async function cargarConexion() {
  const [e, a] = await Promise.all([
    sb.from('enlaces').select('clave,ultimo').maybeSingle(),
    sb.from('avisos').select('id,creado,via,resultado,texto').order('creado', { ascending: false }).limit(8),
  ]);
  if (e.error || a.error) throw new Error('No se pudo revisar la conexión.');
  E.con = { clave: e.data && e.data.clave, ultimo: e.data && e.data.ultimo, avisos: a.data || [] };
}
const enlaceTel = () => `${SUPA_URL}/functions/v1/avisos?k=${E.con.clave}`;

let vigiaCon = null;
/* Safari dice su versión; la app instalada no, y ahí se supone la más nueva (se puede cambiar). */
const iosNuevo = () => { const v = navigator.userAgent.match(/Version\/(\d+)/); return !v || !esIOS() || +v[1] >= 27; };
async function hojaConectar(v) {
  E.conIos = v || E.conIos || (iosNuevo() ? '27' : '26');
  if (!E.con) {
    abrirHoja(`${cabHoja('Conectar tu iPhone')}<p class="texto-2">Preparando tu enlace…</p>`);
    try {
      const { error } = await sb.rpc('crear_enlace', { renovar: false });
      if (error) throw error;
      await cargarConexion();
    } catch { cerrarHojaSinGuardar(); avisar('No se pudo preparar el enlace. Revisa tu internet.'); return; }
  }
  abrirHoja(hojaConectarHtml(), () => { clearInterval(vigiaCon); });
  clearInterval(vigiaCon);
  vigiaCon = setInterval(async () => { // mientras la hoja está abierta, se ve llegar la prueba
    if (document.visibilityState !== 'visible' || !$('#conEstado')) return;
    try {
      const antes = (E.con.avisos[0] || {}).id;
      await cargarConexion();
      if ((E.con.avisos[0] || {}).id !== antes && $('#conEstado')) { $('#conEstado').innerHTML = estadoConexion(); if (E.con.avisos[0].resultado === 'nuevo') { await cargarTodo(); repintar(); } }
    } catch { /* sin red */ }
  }, 4000);
}

function estadoConexion() {
  const A = E.con.avisos;
  if (!A.length) return `<div class="con-estado"><i></i><span><b>Todavía no llega nada</b><small>Aquí verás «Conectado» en cuanto lo pruebes.</small></span></div>`;
  return `<div class="con-estado ok"><i></i><span><b>Conectado</b><small>Último aviso ${haceCuanto(A[0].creado)}</small></span></div>
    <details class="con-lista"><summary>Lo último que llegó</summary>${A.map((a) => `<div><span>${esc(VIAS[a.via] || 'Aviso')}${a.texto ? `<small>${esc(a.texto)}</small>` : ''}</span><b class="${a.resultado === 'sin_entender' ? 'mal' : ''}">${esc(RESULTADOS[a.resultado] || a.resultado)}</b><small>${haceCuanto(a.creado)}</small></div>`).join('')}</details>`;
}

const instalar = (archivo, txt, clase = 'primario') => `<a class="btn ${clase} ancho" data-instala href="atajos/${encodeURIComponent(archivo)}.shortcut" target="_blank" rel="noopener">${ic('i-descargar')}${txt}</a>`;
const paso = (t, s = '', d = '') => `<li><div><b>${t}</b>${s ? `<p>${s}</p>` : ''}${d}</div></li>`;
/* Dibujo de lo que se ve en el iPhone, para no tener que adivinar. */
const dibujo = (t, fin) => `<div class="dibujo" aria-hidden="true"><span>${t}</span>${fin}</div>`;
const PALANCA = '<i class="palanca"></i>';

function hojaConectarHtml() {
  const nuevo = E.conIos !== '26';
  return `${cabHoja('Conectar Apple Pay')}
    <div id="conEstado">${estadoConexion()}</div>
    ${esIOS() ? '' : '<p class="texto-2 peq">Abre esta pantalla en tu iPhone para instalarlo.</p>'}
    <div class="seg" style="margin-bottom:6px"><button class="${nuevo ? 'on' : ''}" data-acc="conIos" data-v="27">iOS 27 o más nuevo</button><button class="${nuevo ? '' : 'on'}" data-acc="conIos" data-v="26">iOS 26 o anterior</button></div>
    <p class="texto-3 peq" style="margin:0 2px 6px">¿No sabes cuál? En el iPhone: Ajustes → General → Información.</p>
    <ol class="pasos">
      ${paso('Instala el atajo', 'Este botón copia tu enlace personal y descarga el atajo ya armado. Si no se abre solo, toca la flecha de descargas ↓ de Safari y luego <b>Mis Finanzas</b>.', instalar('Mis Finanzas', 'Instalar atajo'))}
      ${paso('Pega y agrega', 'Atajos te pide tu enlace: ya está copiado, sólo pégalo. Luego toca <b>Agregar atajo</b>.', dibujo('Pega tu enlace', '<b>Pegar</b>'))}
      ${nuevo
    ? paso('Enciéndelo', 'Apple lo instala apagado. En Atajos entra a <b>Automatización</b>, abre la de Wallet y enciende el interruptor. Si aparece «Confirmar antes de ejecutar», apágalo.', dibujo('Al acercar una tarjeta de Wallet', PALANCA))
    : paso('Dile cuándo correr', 'En Atajos: <b>Automatización</b> → <b>+</b> → <b>Transacción</b> (o <b>Wallet</b>). Deja marcadas todas tus tarjetas, elige <b>Ejecutar inmediatamente</b>, toca Siguiente y escoge <b>Mis Finanzas</b>.', dibujo('Ejecutar inmediatamente', '<b>✓</b>'))}
      ${paso('Pruébalo', 'En la pestaña <b>Atajos</b> toca «Mis Finanzas» y acepta el permiso. Arriba dirá <b>Conectado</b>.')}
    </ol>
    <div class="tarjeta" style="margin:6px 0 14px"><b>Ya no tienes que hacer nada más</b><p class="texto-2 peq" style="margin:4px 0 0">Cada pago entra solo: la app reconoce la tarjeta, le pone categoría y, si el banco también avisa, lo cuenta una sola vez.</p></div>
    ${nuevo ? `<details class="tarjeta" style="margin-bottom:14px"><summary style="cursor:pointer"><b>Opcional: compras en línea</b></summary>
      <p class="texto-2 peq">Apple no avisa al atajo cuando pagas dentro de una app o página. Este segundo atajo lee las notificaciones de BBVA, Banamex y Santander para cubrirlas. Se instala igual: pega el enlace y enciende sus tres automatizaciones.</p>
      ${instalar('Mis Finanzas avisos', 'Instalar atajo de avisos', '')}
      <p class="texto-3 peq">Si no tienes alguna de esas apps, deja la suya apagada. Los mensajes que dicen «código» se quedan en tu teléfono. Es una función nueva del iPhone y puede saltarse alguna notificación.</p></details>` : ''}
    <details><summary class="texto-2 peq" style="cursor:pointer;padding:6px 2px">Tengo un problema</summary>
      <p class="texto-2 peq"><b>No se abre la descarga:</b> abre esta página en Safari e inténtalo ahí.<br><b>Se borró lo copiado:</b></p>
      <button class="btn ancho" data-acc="copiarEnlaceTel">Copiar mi enlace otra vez</button>
      <p class="texto-3 peq" style="margin-top:12px">Tu enlace es personal y sólo permite agregar pagos, no verlos. Si alguien más lo tuvo, crea otro y vuelve a instalar el atajo.</p>
      <button class="btn ancho" data-acc="renovarEnlace">Crear un enlace nuevo</button></details>`;
}

const ACC_CONECTAR = {
  conectarTel: () => { E.con = null; hojaConectar(); },
  conIos: (d) => hojaConectar(d.v),
  copiarEnlaceTel: async () => { try { await navigator.clipboard.writeText(enlaceTel()); avisar('Enlace copiado'); } catch { avisar('No se pudo copiar'); } },
  renovarEnlace: async () => {
    if (!confirm('El enlace anterior dejará de funcionar. ¿Crear uno nuevo?')) return;
    const { error } = await sb.rpc('crear_enlace', { renovar: true });
    if (error) { avisar('No se pudo cambiar'); return; }
    E.con = null; await hojaConectar(); avisar('Enlace nuevo: vuelve a instalar el atajo');
  },
};
/* Se copia dentro del mismo toque que abre la descarga: si se espera, el iPhone no deja copiar. */
document.addEventListener('click', (e) => {
  if (!e.target.closest('[data-instala]') || !E.con) return;
  navigator.clipboard.writeText(enlaceTel()).then(() => avisar('Enlace copiado: pégalo en Atajos'), () => avisar('No se copió: usa «Tengo un problema»'));
});
