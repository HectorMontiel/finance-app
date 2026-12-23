/* Mis Finanzas — conectar el iPhone: Apple Pay y notificaciones. Se carga antes que app.js. */
'use strict';

const VIAS = { atajo: 'Prueba', apple_pay: 'Apple Pay', wallet: 'Notificación de Wallet', santander: 'App de Santander', bbva: 'App de BBVA', banamex: 'App de Banamex', banco: 'Notificación' };
const FUENTES = { W: 'Apple Pay', V: 'Wallet', N: 'notificación del banco', C: 'correo' };
const RESULTADOS = { nuevo: 'pago guardado', junto: 'mismo pago, no se repitió', repetido: 'repetido, no se contó', prueba: 'prueba recibida', ignorado: 'no era un pago', rechazado: 'pago rechazado, no se contó', sin_entender: 'no se entendió' };
const fuentesDe = (m) => (m.manual ? '' : [...String((m.extra && m.extra.fuentes) || 'C')].map((x) => FUENTES[x]).filter(Boolean).join(', '));

async function cargarConexion() {
  const [e, a, p, l] = await Promise.all([
    sb.from('enlaces').select('clave,ultimo').maybeSingle(),
    sb.from('avisos').select('id,creado,via,resultado,texto').order('creado', { ascending: false }).limit(8),
    sb.from('avisos').select('id').eq('via', 'apple_pay').neq('resultado', 'prueba').limit(1),
    sb.from('avisos').select('id').neq('via', 'apple_pay').limit(1),
  ]);
  if (e.error || a.error || p.error) throw new Error('No se pudo revisar la conexión.');
  E.con = { clave: e.data && e.data.clave, ultimo: e.data && e.data.ultimo, avisos: a.data || [], pago: p.data.length > 0, linea: !!(l.data && l.data.length), tocar: !!(e.data && e.data.ultimo) };
  if (E.con.linea && !E.lineaLista) { E.lineaLista = true; repintar(); }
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
  return `<div class="con-estado ok"><i></i><span><b>${A.some((a) => a.resultado !== 'prueba') ? 'Funcionando' : 'Tu iPhone ya se comunica'}</b><small>Último aviso ${haceCuanto(A[0].creado)}</small></span></div>
    <details class="con-lista"><summary>Lo último que llegó</summary>${A.map((a) => `<div><span>${esc(VIAS[a.via] || 'Aviso')}${a.texto ? `<small>${esc(a.texto)}</small>` : ''}</span><b class="${a.resultado === 'sin_entender' ? 'mal' : ''}">${esc(RESULTADOS[a.resultado] || a.resultado)}</b><small>${haceCuanto(a.creado)}</small></div>`).join('')}</details>`;
}

/* La app instalada muestra las descargas en blanco: el botón abre Safari, que sí sabe instalar. */
const instalar = (que, txt, clase = 'primario') => {
  const u = new URL(`instalar.html${que}`, location.href).href;
  return `<a class="btn ${clase} ancho" data-instala href="${esIOS() && esApp() ? u.replace(/^https:/, 'x-safari-https:') : u}"${esApp() ? '' : ' target="_blank" rel="noopener"'}>${ic('i-descargar')}${txt}</a>`;
};

function hojaConectarHtml() {
  // Un solo atajo con dos disparadores: acercar el teléfono y las notificaciones de cobro.
  const tocar = E.con.avisos.length > 0 && (E.con.pago || !E.con.linea || E.con.avisos.some((a) => a.via === 'apple_pay' || a.via === 'atajo')), viejo = tocar && !E.con.linea;
  const paso = (listo, t, txt) => `<div><i>${listo ? ic('i-check') : ''}</i><span><b>${t}</b><small>${listo ? 'Conectado' : txt}</small></span></div>`;
  return `${cabHoja('Conectar tu iPhone')}
    <div class="tarjeta con-paso lisa"><div class="${tocar ? 'ya' : ''}">${paso(tocar, 'Cuando acercas el teléfono', 'Pagos con Apple Pay en tiendas')}</div>
      <div class="${E.con.linea ? 'ya' : ''}">${paso(E.con.linea, 'Compras en línea y otros cobros', 'Notificaciones de Wallet, Banamex, BBVA y Santander')}</div>
      ${tocar && E.con.linea ? '' : instalar('', viejo ? 'Instalar el nuevo' : 'Instalar')}</div>
    <p class="texto-2 peq" style="margin:12px 2px 14px">${viejo ? 'Ahora es <b>un solo atajo</b> que detecta las dos cosas. Instálalo, enciéndelo y borra el «Mis Finanzas» anterior.' : 'Es un solo atajo. Una tarjeta nueva se agrega sola con su primer cobro.'} Los mensajes que dicen «código» se quedan en tu teléfono.</p>
    ${E.con.avisos.length ? `<div id="conEstado">${estadoConexion()}</div>` : '<div id="conEstado"></div>'}
    ${E.con.avisos.length && !(E.con.pago && E.con.linea) ? '<p class="texto-2 peq" style="margin:0 2px 18px">Si un cobro no entra: app Atajos (o «Shortcuts») → <b>Automatización</b> → abre cada una y revisa que esté encendida.</p>' : ''}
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
