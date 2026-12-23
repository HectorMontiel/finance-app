/* Mis Finanzas — conectar el iPhone: Apple Pay y notificaciones. Se carga antes que app.js. */
'use strict';

const VIAS = { apple_pay: 'Apple Pay', wallet: 'Notificación de Wallet', santander: 'App de Santander', bbva: 'App de BBVA', banamex: 'App de Banamex', banco: 'Notificación' };
const FUENTES = { W: 'Apple Pay', V: 'Wallet', N: 'notificación del banco', C: 'correo' };
const RESULTADOS = { nuevo: 'pago guardado', junto: 'mismo pago, no se repitió', repetido: 'repetido, no se contó', prueba: 'prueba recibida', ignorado: 'no era un pago', rechazado: 'pago rechazado, no se contó', sin_entender: 'no se entendió' };
const fuentesDe = (m) => (m.manual ? '' : [...String((m.extra && m.extra.fuentes) || 'C')].map((x) => FUENTES[x]).filter(Boolean).join(', '));

/* Nombres que da Wallet y aún no se sabe qué terminación son. */
const carterasSinTerminacion = () => [...new Set((E.datos.movs || []).filter((m) => m.extra && m.extra.cartera && !/^\d{3,4}$/.test(m.tj || '')).map((m) => m.extra.cartera))].filter((c) => !(E.aj.wallet || {})[c]);

async function cargarConexion() {
  const [e, a] = await Promise.all([
    sb.from('enlaces').select('clave,ultimo').maybeSingle(),
    sb.from('avisos').select('id,creado,via,resultado,texto').order('creado', { ascending: false }).limit(8),
  ]);
  if (e.error || a.error) throw new Error('No se pudo revisar la conexión.');
  E.con = { clave: e.data && e.data.clave, ultimo: e.data && e.data.ultimo, avisos: a.data || [] };
}
const enlaceTel = (via) => `${SUPA_URL}/functions/v1/avisos?k=${E.con.clave}&de=${via}`;

let vigiaCon = null;
async function hojaConectar(que) {
  E.conQue = que || E.conQue || 'pay';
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
  if (!A.length) return `<div class="con-estado"><i></i><span><b>Todavía no llega nada</b><small>Al terminar los pasos toca ▶ en el atajo: aquí aparecerá «prueba recibida».</small></span></div>`;
  return `<div class="con-estado ok"><i></i><span><b>Conectado</b><small>Último aviso ${haceCuanto(A[0].creado)}</small></span></div>
    <details class="con-lista"><summary>Lo último que llegó</summary>${A.map((a) => `<div><span>${esc(VIAS[a.via] || 'Aviso')}${a.texto ? `<small>${esc(a.texto)}</small>` : ''}</span><b class="${a.resultado === 'sin_entender' ? 'mal' : ''}">${esc(RESULTADOS[a.resultado] || a.resultado)}</b><small>${haceCuanto(a.creado)}</small></div>`).join('')}</details>`;
}

const copia = (txt, que) => `<button class="copia" data-acc="copiarTxt" data-v="${esc(txt)}"><code>${esc(que || txt)}</code><span>Copiar</span></button>`;
const paso = (t, s = '') => `<li><div><b>${t}</b>${s ? `<p>${s}</p>` : ''}</div></li>`;

function hojaConectarHtml() {
  const pay = E.conQue !== 'noti';
  const campo = (n, v) => `<tr><td>${copia(n)}</td><td>${v}</td></tr>`;
  const sinT = carterasSinTerminacion();
  const terms = E.tarjetasVistas.filter((t) => /^\d{3,4}$/.test(t));
  return `${cabHoja('Conectar tu iPhone')}
    <div id="conEstado">${estadoConexion()}</div>
    ${sinT.length && terms.length ? `<div class="tarjeta" style="margin:0 0 14px"><b>¿Qué tarjeta es?</b><p class="texto-2 peq" style="margin:4px 0 8px">Wallet sólo dice el nombre. Dímelo una vez y se corrigen todas.</p>
      ${sinT.map((c) => `<label class="campo"><span>${esc(c)}</span><select data-cartera="${esc(c)}"><option value="">No sé todavía</option>${terms.map((t) => `<option value="${esc(t)}">${esc(fichaTarjeta(t).corto)}</option>`).join('')}</select></label>`).join('')}</div>` : ''}
    <div class="seg" style="margin-bottom:12px"><button class="${pay ? 'on' : ''}" data-acc="conQue" data-v="pay">1. Apple Pay</button><button class="${pay ? '' : 'on'}" data-acc="conQue" data-v="noti">2. Notificaciones</button></div>
    ${pay ? `<p class="texto-2 peq" style="margin-top:0">Sirve para <b>todas</b> tus tarjetas de Wallet cuando acercas el teléfono. Se hace una sola vez. Según tu versión de iOS los nombres cambian un poco.</p>
    <ol class="pasos">
      ${paso('Abre Atajos → Automatización → +', 'Elige <b>Transacción</b> (en iOS nuevos: <b>Wallet</b>).')}
      ${paso('Marca todas tus tarjetas', 'Elige <b>Ejecutar inmediatamente</b>, o apaga <b>Confirmar antes de ejecutar</b>.')}
      ${paso('Agrega la acción «Obtener contenido de URL»', `En la URL pega esto:${copia(enlaceTel('apple_pay'), 'Tu enlace de Apple Pay')}`)}
      ${paso('Abre las opciones de la acción (la flecha)', 'Método: <b>POST</b>. Cuerpo de la solicitud: <b>JSON</b>.')}
      ${paso('Agrega 3 campos de tipo Texto', `Como valor elige <b>Entrada del atajo</b>, tócala y escoge el dato:<table>${campo('monto', 'Importe')}${campo('comercio', 'Comercio')}${campo('tarjeta', 'Tarjeta o pase')}</table>`)}
      ${paso('Toca ▶ para probar', 'Acepta el permiso para conectarse. Arriba debe decir «prueba recibida». Tu siguiente pago entra solo.')}
    </ol>`
    : `<p class="texto-2 peq" style="margin-top:0">Necesita <b>iOS 27 o más nuevo</b>. Sirve para lo que Apple Pay al acercar no ve: compras <b>en línea</b> y con la tarjeta física. Haz una automatización por cada app.</p>
    <ol class="pasos">
      ${paso('Atajos → Automatización → + → Notificación', 'Elige la app del banco. En <b>Agregar filtro</b> pon: <b>Mensaje</b> contiene <b>$</b>. Así casi ningún código de seguridad sale de tu teléfono; si llega alguno, se tira sin guardarse.')}
      ${paso('Que corra sola', 'Apaga <b>Confirmar antes de ejecutar</b> y permite que se ejecute con el teléfono bloqueado.')}
      ${paso('Agrega «Obtener contenido de URL»', `Pega el enlace de esa app:${['bbva', 'banamex', 'santander', 'wallet'].map((v) => copia(enlaceTel(v), VIAS[v])).join('')}`)}
      ${paso('Método POST, cuerpo JSON, un solo campo de Texto', `<table>${campo('texto', 'Notificación (Entrada del atajo)')}</table>`)}
      ${paso('Repite con las otras apps', 'Puedes duplicar el atajo: sólo cambian la app y el enlace.')}
    </ol>
    <p class="texto-3 peq">Las notificaciones del banco deben estar encendidas y mostrar el monto. Esta función del iPhone es nueva y a veces se salta alguna; por eso conviene tener también Apple Pay.</p>`}
    <div class="tarjeta" style="margin:14px 0"><b>¿Y si llega por varios lados?</b><p class="texto-2 peq" style="margin:4px 0 0">Se cuenta una vez. Mismo monto, misma tarjeta y casi la misma hora es el mismo pago, aunque lo avisen Apple Pay, la notificación y el correo.</p></div>
    <details><summary class="texto-2 peq" style="cursor:pointer;padding:6px 2px">Cambiar mi enlace</summary><p class="texto-3 peq">Tu enlace es personal y sólo permite agregar pagos, no verlos. Si alguien más lo tuvo, crea otro; tendrás que pegarlo de nuevo en tus atajos.</p><button class="btn ancho" data-acc="renovarEnlace">Crear un enlace nuevo</button></details>`;
}

const ACC_CONECTAR = {
  conectarTel: () => { E.con = null; hojaConectar('pay'); },
  conQue: (d) => hojaConectar(d.v),
  copiarTxt: async (d, b) => {
    try { await navigator.clipboard.writeText(d.v); const s = b.querySelector('span'); s.textContent = 'Copiado'; setTimeout(() => { s.textContent = 'Copiar'; }, 1600); }
    catch { avisar('No se pudo copiar'); }
  },
  renovarEnlace: async () => {
    if (!confirm('El enlace anterior dejará de funcionar. ¿Crear uno nuevo?')) return;
    const { error } = await sb.rpc('crear_enlace', { renovar: true });
    if (error) { avisar('No se pudo cambiar'); return; }
    E.con = null; await hojaConectar(); avisar('Enlace nuevo: pégalo en tus atajos');
  },
};
document.addEventListener('change', (e) => {
  const c = e.target.dataset && e.target.dataset.cartera;
  if (!c) return;
  E.aj.wallet = { ...(E.aj.wallet || {}) };
  if (e.target.value) E.aj.wallet[c] = e.target.value; else delete E.aj.wallet[c];
  guardarAjustes(); preparar(); repintar(); avisar('Guardado');
});
