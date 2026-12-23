# Subir Mis Finanzas a Play Store

1. Crea tu cuenta de desarrollador en https://play.google.com/console (pago único de 25 USD; Google pide tu identificación).
2. **Crear app** → nombre «Mis Finanzas», español (México), App, Gratis.
3. **Pruebas → Prueba interna → Crear versión** → sube `MisFinanzas.aab` (está en la carpeta del proyecto). Agrega los correos de quienes la van a probar y comparte el enlace. Ya con esto se instala desde Play Store.
4. En **Integridad de la app → Firma de apps** copia la huella SHA-256 de Google. Hay que agregarla a `.well-known/assetlinks.json` del sitio para que la app abra a pantalla completa.
5. **Contenido de la app**: política de privacidad `https://hectormontiel.github.io/finance-app/privacy.html`. En «Seguridad de los datos»: se recopilan correo, nombre e información financiera (historial de compras); cifrados en tránsito; la persona puede borrarlos desde Ajustes; no se comparten ni se venden.
6. Explica el acceso a notificaciones así: «Lee los avisos de cobro de las apps de banco que la persona elige para anotar sus gastos. No se lee ni se envía ningún otro aviso».
7. Una cuenta personal nueva necesita una prueba cerrada con probadores durante varios días antes de abrirla a todo el público; la consola dice cuántos.

`FIRMA_ANDROID.p12` y `FIRMA_CLAVE.txt` firman las actualizaciones: guarda una copia fuera de esta computadora y nunca las subas al repositorio.
