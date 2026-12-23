/* Mis Finanzas — conectar el iPhone: Apple Pay y notificaciones. Se carga antes que app.js. */
'use strict';

const VIAS = { apple_pay: 'Apple Pay', wallet: 'Notificación de Wallet', santander: 'App de Santander', bbva: 'App de BBVA', banamex: 'App de Banamex', banco: 'Notificación' };
const FUENTES = { W: 'Apple Pay', V: 'Wallet', N: 'notificación del banco', C: 'correo' };
const RESULTADOS = { nuevo: 'pago guardado', junto: 'mismo pago, no se repitió', repetido: 'repetido, no se contó', prueba: 'prueba recibida', ignorado: 'no era un pago', rechazado: 'pago rechazado, no se contó', sin_entender: 'no se entendió' };
const fuentesDe = (m) => (m.manual ? '' : [...String((m.extra && m.extra.fuentes) || 'C')].map((x) => FUENTES[x]).filter(Boolean).join(', '));

async function cargarConexion() {
  const [e, a, p] = await Promise.all([
    sb.from('enlaces').select('clave,ultimo').maybeSingle(),
    sb.from('avisos').select('id,creado,via,resultado,texto').order('creado', { ascending: false }).limit(8),
    sb.from('avisos').select('id').eq('via', 'apple_pay').neq('resultado', 'prueba').limit(1),
  ]);
  if (e.error || a.error || p.error) throw new Error('No se pudo revisar la conexión.');
  E.con = { clave: e.data && e.data.clave, ultimo: e.data && e.data.ultimo, avisos: a.data || [], pago: p.data.length > 0 };
  if (E.con.ultimo && !E.telListo) { E.telListo = true; E.telUltimo = E.con.ultimo; repintar(); } // quita el aviso de Inicio
}
const enlaceTel = () => `${SUPA_URL}/functions/v1/avisos?k=${E.con.clave}`;

let vigiaCon = null;
async function hojaConectar() {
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
      if ((E.con.avisos[0] || {}).id !== antes && $('#conEstado')) { const nuevo = E.con.avisos[0].resultado === 'nuevo'; abrirHojaIgual(); if (nuevo) { await cargarTodo(); repintar(); } }
    } catch { /* sin red */ }
  }, 4000);
}

/* Cambia el contenido sin cerrar la hoja ni detener la vigilancia. */
function abrirHojaIgual() { $('#hoja').innerHTML = `<div class="asa"></div>${hojaConectarHtml()}`; }

function estadoConexion() {
  const A = E.con.avisos;
  if (!A.length) return `<div class="con-estado"><i></i><span><b>Todavía no llega nada</b><small>Aquí dirá «Conectado» cuando quede listo.</small></span></div>`;
  return `<div class="con-estado ok"><i></i><span><b>${E.con.pago ? 'Funcionando' : 'Listo, atajo conectado'}</b><small>${E.con.pago ? `Último aviso ${haceCuanto(A[0].creado)}` : 'Sólo falta tu próximo pago con Apple Pay: aparecerá solo.'}</small></span></div>
    <details class="con-lista"><summary>Lo último que llegó</summary>${A.map((a) => `<div><span>${esc(VIAS[a.via] || 'Aviso')}${a.texto ? `<small>${esc(a.texto)}</small>` : ''}</span><b class="${a.resultado === 'sin_entender' ? 'mal' : ''}">${esc(RESULTADOS[a.resultado] || a.resultado)}</b><small>${haceCuanto(a.creado)}</small></div>`).join('')}</details>`;
}

/* La app instalada muestra las descargas en blanco: el botón abre Safari, que sí sabe instalar. */
const instalar = (que, txt, clase = 'primario') => {
  const u = new URL(`instalar.html${que}`, location.href).href;
  return `<a class="btn ${clase} ancho" data-instala href="${esIOS() && esApp() ? u.replace(/^https:/, 'x-safari-https:') : u}"${esApp() ? '' : ' target="_blank" rel="noopener"'}>${ic('i-descargar')}${txt}</a>`;
};

function hojaConectarHtml() {
  return `${cabHoja('Conectar Apple Pay')}
    <div id="conEstado">${estadoConexion()}</div>
    ${E.con.avisos.length ? (E.con.pago ? '' : '<p class="texto-2 peq" style="margin:0 2px 18px">Revisa una sola vez que quedó encendido: app Atajos (o «Shortcuts») → <b>Automatización</b> → la de Wallet. Si está apagada, tus pagos no llegan.</p>') : `${instalar('', 'Instalar en mi iPhone')}
    <p class="texto-2 peq" style="margin:12px 2px 18px">Se abre Safari con el atajo ya armado. Pega cuando te lo pida (tu enlace se copia solo), enciéndelo y listo. Después cada pago entra solo, con su tarjeta y su categoría, y sin repetirse.</p>`}
    <details class="tarjeta" style="margin-bottom:12px"><summary style="cursor:pointer"><b>Opcional: compras en línea</b></summary>
      <p class="texto-2 peq">Apple no avisa al atajo cuando pagas dentro de una app o página. Con iOS 27 o más nuevo, este segundo atajo lee las notificaciones de BBVA, Banamex y Santander para cubrirlas.</p>
      ${instalar('?a=avisos', 'Instalar atajo de avisos', '')}
      <p class="texto-3 peq">Los mensajes que dicen «código» se quedan en tu teléfono. El iPhone puede saltarse alguna notificación.</p></details>
    <details><summary class="texto-2 peq" style="cursor:pointer;padding:6px 2px">Tengo un problema</summary>
      <p class="texto-2 peq"><b>No se abrió Safari:</b> ábrelo tú y entra a <b>${location.host + new URL('instalar.html', location.href).pathname}</b></p>
      ${E.con.avisos.length ? instalar('', 'Volver a instalar', '') + '<div style="height:10px"></div>' : ''}
      <button class="btn ancho" data-acc="copiarEnlaceTel">Copiar mi enlace otra vez</button>
      <p class="texto-3 peq" style="margin-top:12px">Tu enlace es personal y sólo permite agregar pagos, no verlos. Si alguien más lo tuvo, crea otro y vuelve a instalar.</p>
      <button class="btn ancho" data-acc="renovarEnlace">Crear un enlace nuevo</button></details>`;
}

const ACC_CONECTAR = {
  conectarTel: () => { E.con = null; hojaConectar(); },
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
