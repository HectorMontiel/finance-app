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
  const probar = paso('Pruébalo', 'Toca el botón y elige <b>Permitir</b>. Al volver a Mis Finanzas dirá <b>Conectado</b>.', boton(`shortcuts://run-shortcut?name=${encodeURIComponent(nombre)}`, 'Probar'));

  if (!ios) { $('titulo').textContent = 'Ábrelo en tu iPhone'; $('intro').textContent = 'El atajo se instala desde el iPhone: abre ahí Mis Finanzas y toca «Instalar en mi iPhone».'; return; }
  $('titulo').textContent = nuevo ? 'Instala, enciende y prueba' : 'Instala, conecta y prueba';
  $('pasos').innerHTML = paso('Instala', 'Toca <b>Descargar</b> y luego el archivo en la flecha ↓ de Safari. La app Atajos (o «Shortcuts») te pide tu enlace: <b>pégalo</b> y toca <b>Agregar atajo</b>. Si ya tenías uno, elige <b>Reemplazar</b>.', boton(archivo, 'Descargar atajo', 'primario'))
    + (nuevo
      ? paso('Enciéndelo', `En Atajos toca <b>Automatización</b>, abre <b>Mis Finanzas</b> y enciende cada interruptor: Wallet y tus bancos. Si quedaron dos atajos iguales, borra el viejo.`, dibujo('Wallet y tus bancos', '<i class="palanca"></i>') + boton('shortcuts://', 'Abrir Atajos'))
      : paso('Conéctalo a tus pagos', `En Atajos toca <b>Automatización</b> → <b>+</b> → <b>Transacción</b>. Deja todas tus tarjetas, elige <b>Ejecutar inmediatamente</b>, toca Siguiente y escoge <b>${nombre}</b>.`, dibujo('Ejecutar inmediatamente', '<b>✓</b>') + boton('shortcuts://', 'Abrir Atajos')))
    + probar;
  $('nota').textContent = '¿Se borró lo copiado? Vuelve a Mis Finanzas y toca otra vez «Instalar en mi iPhone».';
  if (!sessionStorage.getItem('baja' + nombre)) { sessionStorage.setItem('baja' + nombre, '1'); setTimeout(() => { location.href = archivo; }, 900); }
})();
