/* Mis Finanzas — conectar el teléfono: Apple Pay y notificaciones en iPhone, avisos de los bancos en Android. Se carga antes que app.js. */
'use strict';

const VIAS = { atajo: 'Prueba', apple_pay: 'Apple Pay', wallet: 'Notificación de Wallet', santander: 'App de Santander', bbva: 'App de BBVA', banamex: 'App de Banamex', banco: 'Notificación', cartera: 'Cartera del teléfono' };
const FUENTES = { W: 'Apple Pay', V: 'Wallet', N: 'notificación del banco', C: 'correo' };
const RESULTADOS = { nuevo: 'pago guardado', junto: 'mismo pago, no se repitió', repetido: 'repetido, no se contó', prueba: 'prueba recibida', encendido: 'interruptores encendidos', listo: 'todo en orden', ignorado: 'no era un pago', rechazado: 'pago rechazado, no se contó', sin_entender: 'no se entendió' };
const fuentesDe = (m) => (m.manual || m.pt ? '' : [...String((m.extra && m.extra.fuentes) || 'C')].map((x) => FUENTES[x]).filter(Boolean).join(', '));

async function cargarConexion() {
  const [e, a, p, l] = await Promise.all([
    sb.from('enlaces').select('clave,ultimo').maybeSingle(),
    sb.from('avisos').select('id,creado,via,resultado,texto').order('creado', { ascending: false }).limit(8),
    sb.from('avisos').select('id').eq('via', 'apple_pay').not('resultado', 'in', '(prueba,encendido,listo)').limit(1),
    sb.from('avisos').select('id').neq('via', 'apple_pay').not('resultado', 'in', '(prueba,encendido,listo)').limit(1),
  ]);
  if (e.error || a.error || p.error) throw new Error('No se pudo revisar la conexión.');
  E.con = { clave: e.data && e.data.clave, ultimo: e.data && e.data.ultimo, avisos: a.data || [], pago: p.data.length > 0, linea: !!(l.data && l.data.length), tocar: !!(e.data && e.data.ultimo) };
  if (E.con.linea && !E.lineaLista) { E.lineaLista = true; repintar(); }
  if (E.con.ultimo && !E.telListo) { E.telListo = true; E.telUltimo = E.con.ultimo; repintar(); } // quita el aviso de Inicio
}
/* ── Android ────────────────────────────────────────────────────────────── */
const PAQUETE = 'io.github.hectormontiel.misfinanzas', APK_ACTUAL = 2, APK_URL = 'android/MisFinanzas.apk';
/* La app de Android abre esta página con su versión y su pase después de «#»: eso no viaja a ningún servidor. */
function leerApk() {
  const q = new URLSearchParams(location.hash.slice(1));
  if (!/^\d{1,6}$/.test(q.get('apk') || '') || !/^[a-f0-9]{32}$/.test(q.get('n') || '')) return;
  guardar('mf_apk', JSON.stringify({ v: +q.get('apk'), n: q.get('n'), c: q.get('c') === '1' }));
  history.replaceState(null, '', location.pathname + location.search);
}
const apkDatos = () => { try { return esAndroid() ? JSON.parse(leer('mf_apk') || 'null') : null; } catch { return null; } };
function conectarAndroidHtml() {
  const A = apkDatos(), hay = E.con.avisos.length > 0, vieja = A && A.v < APK_ACTUAL;
  const estado = `<div id="conEstado">${hay ? estadoConexion() : ''}</div>`;
  if (A) return `${cabHoja('Tus pagos se anotan solos')}
    ${hay ? '' : '<p class="texto-2">La app lee el aviso de cobro de tus bancos y lo anota. Los mensajes con código y tus chats se quedan en tu teléfono.</p>'}
    <a class="btn ${A.c ? '' : 'primario'} ancho" href="intent://conectar?k=${E.con.clave}&n=${A.n}#Intent;scheme=misfinanzas;package=${PAQUETE};end">${ic(A.c ? 'i-ajustes' : 'i-check')}${A.c ? 'Elegir de qué apps leo' : 'Conectar'}</a>
    ${vieja ? `<a class="btn ancho" style="margin-top:8px" href="${APK_URL}" download>${ic('i-descargar')}Hay una versión nueva de la app</a>` : ''}<div style="height:14px"></div>${estado}
    <details><summary class="texto-2 peq resumen">Un pago no entró</summary><p class="texto-2 peq">Revisa que tu banco tenga encendidas sus notificaciones. En Samsung, Xiaomi, Oppo o Huawei quita también el ahorro de batería a <b>Mis Finanzas</b>: Ajustes → Aplicaciones → Mis Finanzas → Batería → Sin restricciones.</p>${botonesEnlace('La app')}</details>`;
  const copia = (t, v, k) => `<div class="copiable"><span><small>${t}</small><code>${esc(v)}</code></span><button class="btn chico" data-acc="copiarDato" data-k="${k}">Copiar</button></div>`;
  return `${cabHoja('Que se anoten solos')}
    <div class="tarjeta con-paso lisa"><div class="${hay ? 'ya' : ''}"><div><i>${hay ? ic('i-check') : ''}</i><span><b>La app para Android</b><small>${hay ? 'Conectado' : 'Lee el aviso de cobro de tus bancos y de tu cartera. Se instala una vez y das un permiso'}</small></span></div></div>
      <a class="btn primario ancho" href="${APK_URL}" download>${ic('i-descargar')}Descargar la app</a></div>
    <p class="texto-2 peq" style="margin:12px 2px">Al terminar la descarga, ábrela y toca <b>Instalar</b>. Después abre <b>Mis Finanzas</b> desde su ícono y toca «Conectar».</p>
    ${estado}
    <details><summary class="texto-2 peq resumen">Android no me deja instalarla</summary>
      <p class="texto-2 peq">Google bloquea en algunos teléfonos las apps que leen avisos y no vienen de Play Store. Mientras la publicamos ahí, puedes usar <b>MacroDroid</b>, que sí está en la tienda:</p>
      <ol class="pasos-md"><li>Instala <a href="https://play.google.com/store/apps/details?id=com.arlosoft.macrodroid" target="_blank" rel="noopener noreferrer">MacroDroid</a> y toca <b>Agregar macro</b>.</li>
        <li><b>Disparador</b> → Notificación → <b>Notificación recibida</b> → elige las apps de tus bancos → «Cualquier contenido».</li>
        <li><b>Acción</b> → Interacción web → <b>Petición HTTP</b> → método <b>POST</b> y pega tu enlace:${copia('Tu enlace', enlaceTel(), 'enlace')}</li>
        <li>En <b>Cuerpo</b> elige texto y pega esto:${copia('Cuerpo', 'app={not_app_name} {not_title} {notification}', 'cuerpo')}</li><li>Guarda. El próximo cobro aparece aquí.</li></ol></details>
    <details><summary class="texto-2 peq resumen">Mi enlace</summary>${botonesEnlace('MacroDroid')}</details>`;
}
const botonesEnlace = (que) => `<p class="texto-3 peq">Tu enlace es personal y sólo permite agregar pagos, no verlos. Si alguien más lo tuvo, crea otro y vuelve a conectar ${que}.</p><button class="btn ancho" data-acc="renovarEnlace">Crear un enlace nuevo</button>`;

const enlaceTel = () => `${SUPA_URL}/functions/v1/avisos?k=${E.con.clave}`;

/* El teléfono quedó conectado, pero hubo compras y ninguna llegó por ahí: algo se apagó. */
function telCallado() {
  if (!E.telListo || !E.telUltimo) return 0;
  const t = iso(new Date(E.telUltimo)), n = E.movs.filter((m) => m.tipo === 'compra' && m.f > t && !m.manual && !m.pt && !m.msi && !m.credito && m.fmt !== 'X' && m.fmt !== 'P' && !/[WVN]/.test((m.extra && m.extra.fuentes) || '')).length;
  return n >= 5 && difDias(fecha(t), hoy()) >= 3 ? n : 0;
}
let vigiaCon = null;
async function hojaConectar() {
  if (!E.con) {
    abrirHoja(`${cabHoja(esAndroid() ? 'Conectar tu Android' : 'Conectar tu iPhone')}<p class="texto-2">Preparando tu enlace…</p>`);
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

/* Corre el atajo sin pago: el servidor contesta y aquí se ve llegar. */
const probar = () => (esAndroid() ? '' : `<a class="btn ancho" style="margin-top:10px" href="shortcuts://run-shortcut?name=Mis%20Finanzas">${ic('i-check')}Probar</a>`);
/* Así se ve en Atajos: la persona busca lo mismo que ve dibujado. */
const recuadros = `<div class="recuadros" aria-hidden="true">${['Cuando se use <b>Cualquier tarjeta</b>', 'Al recibir una notificación de <b>Wallet…</b>'].map((t) => `<div><span>Automatización desactivada</span><p>${t}</p></div>`).join('')}</div>`;
function estadoConexion() {
  const A = E.con.avisos;
  if (!A.length) return `<div class="con-estado"><i></i><span><b>Todavía no llega nada</b><small>Aquí dirá «Conectado» cuando quede listo.</small></span></div>`;
  if (telCallado()) return `<div class="con-estado"><i></i><span><b>Dejó de avisar</b><small>Último aviso ${haceCuanto(A[0].creado)}. Desde entonces hiciste ${telCallado()} compras y ninguna llegó por aquí.${esAndroid() ? '' : ' Instálalo otra vez: ya trae todo puesto.'}</small></span></div>`;
  const real = E.con.pago || E.con.linea || A.some((a) => !/^(prueba|encendido|listo)$/.test(a.resultado));
  if (!esAndroid() && !real && /^(encendido|listo)$/.test(A[0].resultado)) return `<div class="con-estado ok"><i></i><span><b>Conectado</b><small>Tu próxima compra se anota sola y aparece aquí.</small></span></div>${probar()}`;
  if (!esAndroid() && !real) return `<div class="tarjeta lisa falta-enc"><b>Instalado. Faltan 2 toques</b><p class="texto-2 peq">Apple pide que lo enciendas tú. Se abre esta pantalla: toca los dos <b>Automatización desactivada</b> y enciende cada uno.</p>${recuadros}
    <a class="btn primario ancho" href="shortcuts://open-shortcut?name=Mis%20Finanzas">Abrir y encender</a><button class="btn ancho" style="margin-top:8px" data-acc="yaEncendi">Ya están encendidos</button><p class="texto-3 peq">Quedó cuando ya no digan «desactivada».</p></div>`;
  return `<div class="con-estado ok"><i></i><span><b>${A.some((a) => a.resultado !== 'prueba') ? 'Funcionando' : `Tu ${esAndroid() ? 'Android' : 'iPhone'} ya se comunica`}</b><small>Último aviso ${haceCuanto(A[0].creado)}</small></span></div>
    <details class="con-lista"><summary>Lo último que llegó</summary>${A.map((a) => `<div><span>${esc(VIAS[a.via] || 'Aviso')}${a.texto ? `<small>${esc(a.texto)}</small>` : ''}</span><b class="${a.resultado === 'sin_entender' ? 'mal' : ''}">${esc(RESULTADOS[a.resultado] || a.resultado)}</b><small>${haceCuanto(a.creado)}</small></div>`).join('')}</details>${probar()}`;
}

/* La app instalada muestra las descargas en blanco: el botón abre Safari, que sí sabe instalar. */
const instalar = (que, txt, clase = 'primario') => {
  const u = new URL(`instalar.html${que}#k=${E.con.clave}`, location.href).href; // después de # no viaja a ningún servidor
  return `<a class="btn ${clase} ancho" href="${esIOS() && esApp() ? u.replace(/^https:/, 'x-safari-https:') : u}"${esApp() ? '' : ' target="_blank" rel="noopener"'}>${ic('i-descargar')}${txt}</a>`;
};

function hojaConectarHtml() {
  if (esAndroid()) return conectarAndroidHtml();
  // Un solo atajo con dos disparadores: acercar el teléfono y los avisos de cobro. Wallet sirve para cualquier tarjeta.
  // Una prueba sólo dice que el atajo se comunica; está listo cuando la persona dijo que lo encendió o ya entró un cobro.
  const on = !!E.con.avisos[0] && /^(encendido|listo)$/.test(E.con.avisos[0].resultado), tocar = E.con.pago || on, linea = E.con.linea || on;
  const mudo = telCallado() > 0, paso = (listo, t, txt) => `<div><i>${listo && !mudo ? ic('i-check') : ''}</i><span><b>${t}</b><small>${listo ? (mudo ? 'Hay que revisarlo' : 'Conectado') : txt}</small></span></div>`;
  return `${cabHoja('Conectar tu iPhone')}
    <div class="tarjeta con-paso lisa"><div class="${tocar && !mudo ? 'ya' : ''}">${paso(tocar, 'Cuando acercas el teléfono', 'Apple Pay en tiendas, con cualquier tarjeta')}</div>
      <div class="${linea && !mudo ? 'ya' : ''}">${paso(linea, 'Compras en línea y otros cobros', 'Los avisos de Wallet, sin importar tu banco')}</div>
      ${E.con.avisos.length ? '' : instalar('', 'Instalar')}</div>
    ${E.con.avisos.length ? '<div style="height:12px"></div>' : `<p class="texto-2 peq" style="margin:12px 2px 14px">Se abre Safari con los pasos. Sirve para todas las tarjetas que tengas en Wallet, también las que agregues después. No copias nada ni tienes que regresar. Los mensajes que dicen «código» se quedan en tu teléfono.</p>`}
    <div id="conEstado">${E.con.avisos.length ? estadoConexion() : ''}</div>
    <details><summary class="texto-2 peq" style="cursor:pointer;padding:6px 2px">Un pago no entró</summary>
      <ol class="pasos-md"><li><a href="shortcuts://open-shortcut?name=Mis%20Finanzas">Abre el atajo</a>: ningún recuadro debe decir «Automatización desactivada».</li><li>En Ajustes → Notificaciones → <b>Wallet</b>, enciende <b>Permitir notificaciones</b>.</li><li>¿Wallet no te avisó de esa compra? No todos los bancos lo hacen en compras en línea. Enciende los avisos de compra en la <b>app de tu banco</b>: también los leo.</li><li>Con la tarjeta de plástico es igual: cuenta el aviso de la app de tu banco.</li></ol></details>
    ${E.con.avisos.length ? `<details><summary class="texto-2 peq" style="cursor:pointer;padding:6px 2px">Instalar otra vez</summary><p class="texto-2 peq">Si lo borraste o cambiaste de iPhone. Al reinstalar, iOS lo deja apagado y hay que encenderlo de nuevo.</p>${instalar('', 'Instalar otra vez', '')}</details>` : ''}
    <details><summary class="texto-2 peq" style="cursor:pointer;padding:6px 2px">Mi enlace</summary>
      <p class="texto-3 peq">Tu enlace es personal y sólo permite agregar pagos, no verlos. Si alguien más lo tuvo, crea otro y vuelve a instalar.</p>
      <button class="btn ancho" data-acc="renovarEnlace">Crear un enlace nuevo</button></details>`;
}

const ACC_CONECTAR = {
  copiarDato: async (d) => { try { await navigator.clipboard.writeText(d.k === 'enlace' ? enlaceTel() : 'app={not_app_name}\n{not_title}\n{notification}'); avisar('Copiado'); } catch { avisar('No se pudo copiar'); } },
  yaEncendi: async () => {
    try {
      const r = await fetch(enlaceTel(), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"encendido":"si"}' });
      if (!r.ok) throw new Error();
      await cargarConexion(); E.lineaLista = true; abrirHojaIgual(); repintar();
    } catch { avisar('No se pudo guardar. Revisa tu internet.'); }
  },
  conectarTel: () => { E.con = null; hojaConectar(); },
  renovarEnlace: async () => {
    if (!confirm('El enlace anterior dejará de funcionar. ¿Crear uno nuevo?')) return;
    const { error } = await sb.rpc('crear_enlace', { renovar: true });
    if (error) { avisar('No se pudo cambiar'); return; }
    E.con = null; await hojaConectar(); avisar(esAndroid() ? 'Enlace nuevo: vuelve a tocar Conectar' : 'Enlace nuevo: vuelve a instalar el atajo');
  },
};
