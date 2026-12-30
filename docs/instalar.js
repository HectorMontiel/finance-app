/* Página que se abre en Safari para instalar el atajo: la app instalada no puede bajar archivos.
   El atajo se baja con el enlace de la persona ya puesto: nada que copiar ni pegar, y no hay que regresar aquí. */
'use strict';
(async () => {
  const ua = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(ua), v = ua.match(/Version\/(\d+)/);
  const nuevo = !v || +v[1] >= 27; // desde iOS 27 el atajo ya trae su automatización
  const nombre = nuevo ? 'Mis Finanzas' : 'Mis Finanzas clasico', tipo = nuevo ? 'nuevo' : 'clasico', SERV = 'https://otxgrrczeznexxobamtv.supabase.co/functions/v1/';
  const $ = (id) => document.getElementById(id);
  if (!ios) { $('titulo').textContent = 'Ábrelo en tu iPhone'; $('intro').textContent = 'Entra ahí a Mis Finanzas → Conectar tu iPhone y toca «Instalar».'; return; }
  // «Llenar factura»: no lleva cuenta ni clave, es el mismo archivo para todos.
  if (/[?&]que=llenar\b/.test(location.search || '')) {
    const li = (t, s, d = '') => `<li><div><b>${t}</b><p>${s}</p>${d}</div></li>`;
    $('titulo').textContent = 'Llenar facturas de un toque'; $('intro').innerHTML = 'Son 3 pasos y se hacen una sola vez.';
    $('pasos').innerHTML = li('Descárgalo', 'Sólo escribe en la página los datos que copiaste. No envía nada por su cuenta.', '<a class="btn primario ancho" href="atajos/Llenar%20factura.shortcut">Descargar</a>')
      + li('Agrégalo', 'Toca la flecha <b>↓</b> junto a la dirección de Safari, toca el archivo y luego <b>Agregar</b>.')
      + li('Dale permiso de escribir', 'En Ajustes → Apps → <b>Atajos</b> → <b>Avanzado</b>, enciende <b>Permitir ejecutar scripts</b>.');
    $('nota').innerHTML = '<b>¿No sale en Compartir?</b> Baja hasta el final de esa lista, toca <b>Editar acciones</b> y agrega «Llenar factura». La primera vez elige <b>Permitir siempre</b>.';
    return;
  }
  // La app manda la clave después de #: se guarda sólo en esta pestaña y se quita de la dirección.
  const deLaApp = (location.hash.match(/^#k=([a-f0-9]{64})$/) || [])[1];
  if (deLaApp) { sessionStorage.setItem('k', deLaApp); history.replaceState(null, '', location.pathname + location.search); }
  const clave = deLaApp || sessionStorage.getItem('k') || '';
  $('titulo').textContent = 'Que tus pagos se anoten solos';
  if (!clave) { $('intro').textContent = 'Abre esta página desde Mis Finanzas → Conectar tu iPhone, para que el atajo traiga tu cuenta.'; return; }

  $('intro').textContent = 'Preparando tu atajo…';
  let listo = false;
  try { listo = (await (await fetch(`${SERV}atajo`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ k: clave, tipo }) })).json()).listo === true; } catch { /* sin red: queda el de respaldo */ }
  const archivo = listo ? `${SERV}atajo?k=${clave}&tipo=${tipo}` : `atajos/${encodeURIComponent(nombre)}.shortcut`, enlace = `${SERV}avisos?k=${clave}`;
  const recuadros = `<div class="recuadros" aria-hidden="true">${['Cuando se use <b>Cualquier tarjeta</b>', 'Al recibir una notificación de <b>Wallet…</b>'].map((t) => `<div><span>Automatización desactivada</span><p>${t}</p></div>`).join('')}</div>`;
  const paso = (t, s, d = '') => `<li><div><b>${t}</b><p>${s}</p>${d}</div></li>`;
  const dibujo = (t, fin) => `<div class="dibujo" aria-hidden="true"><span>${t}</span>${fin}</div>`;
  $('intro').innerHTML = 'Lee los 4 pasos y empieza. <b>No tienes que regresar aquí.</b>';
  $('pasos').innerHTML = paso('Descárgalo', listo ? 'Ya trae tu cuenta: no hay nada que copiar.' : 'Tu enlace se copia al tocar el botón.', `<a class="btn primario ancho" id="bajar" href="${archivo}">Descargar</a>`)
    + paso('Ábrelo y agrégalo', `Toca la flecha <b>↓</b> junto a la dirección de Safari, toca el archivo y luego <b>Agregar</b>. ${listo ? '' : 'Cuando pida tu enlace, toca el recuadro y elige <b>Pegar</b>. '}Si ya tenías uno, elige <b>Reemplazar</b>.`, dibujo(nombre, '<b>Agregar</b>'))
    + paso('Tócalo una vez', `Se abre la app Atajos. Toca el cuadro <b>${nombre}</b> y elige <b>Permitir siempre</b>.`, dibujo('¿Permitir que se conecte?', '<b>Permitir siempre</b>'))
    + (nuevo ? paso('Enciéndelo: 2 toques', 'Elige <b>Abrir y encender</b> y sale esta pantalla. Toca los dos <b>Automatización desactivada</b> y enciende cada uno. Cuando ya no digan «desactivada», quedó.', recuadros)
      : paso('Conéctalo a tus pagos', `En Atajos toca <b>Automatización</b> → <b>+</b> → <b>Transacción</b>, elige <b>Ejecutar inmediatamente</b> y escoge <b>${nombre}</b>.`, dibujo('Ejecutar inmediatamente', '<b>✓</b>')));
  $('nota').innerHTML = nuevo ? '<b>¿No se abrió?</b> En Atajos, deja presionado el cuadro Mis Finanzas y toca <b>Editar</b>. Apple pide que esto lo enciendas tú: ninguna app puede hacerlo por ti.' : '';
  if (!listo) document.querySelector('#bajar').addEventListener('click', async (e) => { // respaldo: copiar y luego bajar
    e.preventDefault(); let bien = true;
    try { await navigator.clipboard.writeText(enlace); } catch { bien = false; }
    $('intro').textContent = bien ? 'Enlace copiado ✓ Pégalo cuando Atajos te lo pida.' : 'Tu iPhone no dejó copiar. Vuelve a tocar el botón.';
    if (bien) location.href = archivo;
  });
})();
