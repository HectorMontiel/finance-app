/* Página que se abre en Safari para instalar el atajo: la app instalada no puede bajar archivos. */
'use strict';
(() => {
  const ua = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(ua), v = ua.match(/Version\/(\d+)/);
  const nuevo = !v || +v[1] >= 27; // desde iOS 27 el atajo ya trae su automatización
  const nombre = nuevo ? 'Mis Finanzas' : 'Mis Finanzas clasico', // antes de iOS 27 un atajo no puede leer notificaciones
    archivo = `atajos/${encodeURIComponent(nombre)}.shortcut`;
  const boton = (href, txt, clase = '') => `<a class="btn ${clase} ancho" href="${href}">${txt}</a>`;
  const paso = (t, s, d = '') => `<li><div><b>${t}</b><p>${s}</p>${d}</div></li>`;
  const dibujo = (t, fin) => `<div class="dibujo" aria-hidden="true"><span>${t}</span>${fin}</div>`;
  const $ = (id) => document.getElementById(id);
  // La app manda la clave después de #: se guarda sólo en esta pestaña y se quita de la dirección.
  const deLaApp = (location.hash.match(/^#k=([a-f0-9]{64})$/) || [])[1];
  if (deLaApp) { sessionStorage.setItem('k', deLaApp); history.replaceState(null, '', location.pathname + location.search); }
  const clave = deLaApp || sessionStorage.getItem('k') || '', enlace = clave && `https://otxgrrczeznexxobamtv.supabase.co/functions/v1/avisos?k=${clave}`;
  const probar = paso('Pruébalo', 'Toca el botón y elige <b>Permitir</b>. Al volver a Mis Finanzas dirá <b>Conectado</b>.', boton(`shortcuts://run-shortcut?name=${encodeURIComponent(nombre)}`, 'Probar'));

  if (!ios) { $('titulo').textContent = 'Ábrelo en tu iPhone'; $('intro').textContent = 'El atajo se instala desde el iPhone: abre ahí Mis Finanzas y toca «Instalar en mi iPhone».'; return; }
  $('titulo').textContent = nuevo ? 'Instala, enciende y prueba' : 'Instala, conecta y prueba';
  $('pasos').innerHTML = paso('Instala', 'Toca el botón y luego el archivo en la flecha ↓ de Safari. La app Atajos (o «Shortcuts») te pide tu enlace: <b>toca el recuadro, elige Pegar</b> y toca <b>Agregar atajo</b>. Si ya tenías uno, elige <b>Reemplazar</b>.', boton(archivo, enlace ? 'Copiar y descargar' : 'Descargar atajo', 'primario baja'))
    + (nuevo
      ? paso('Enciéndelo', `En Atajos toca <b>Automatización</b>, abre <b>Mis Finanzas</b> y enciende cada interruptor: Wallet y tus bancos. Si quedaron dos atajos iguales, borra el viejo.`, dibujo('Wallet y tus bancos', '<i class="palanca"></i>') + boton('shortcuts://', 'Abrir Atajos'))
      : paso('Conéctalo a tus pagos', `En Atajos toca <b>Automatización</b> → <b>+</b> → <b>Transacción</b>. Deja todas tus tarjetas, elige <b>Ejecutar inmediatamente</b>, toca Siguiente y escoge <b>${nombre}</b>.`, dibujo('Ejecutar inmediatamente', '<b>✓</b>') + boton('shortcuts://', 'Abrir Atajos')))
    + probar;
  // Se copia aquí, en el mismo toque que descarga: copiarlo al salir de la app a veces no alcanzaba y el atajo quedaba sin enlace.
  $('intro').textContent = enlace ? 'Un toque copia tu enlace y baja el atajo.' : 'Entra a esta página desde Mis Finanzas → Conectar tu iPhone, para que traiga tu enlace.';
  $('nota').innerHTML = 'Si el atajo dice <b>«No se especificó una URL»</b>, quedó sin enlace: en Mis Finanzas abre Conectar tu iPhone → Tengo un problema → <b>Ponerle mi enlace</b>.';
  document.querySelector('.baja').addEventListener('click', async (e) => {
    if (!enlace) return;
    e.preventDefault(); let bien = true;
    try { await navigator.clipboard.writeText(enlace); } catch { bien = false; }
    $('intro').textContent = bien ? 'Enlace copiado ✓ Pégalo cuando Atajos te lo pida.' : 'Tu iPhone no dejó copiar. Vuelve a tocar el botón.';
    if (bien) location.href = archivo;
  });
})();
