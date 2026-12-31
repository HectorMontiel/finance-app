# Mis Finanzas

App para ver en qué se va el dinero sin capturar nada. Cada persona entra con su cuenta de
Google, da permiso de sólo lectura a su Gmail y la app lee los avisos de Santander, Banamex y BBVA (compras,
transferencias, depósitos y retiros). Una IA (Gemini) clasifica cada comercio nuevo y lo guarda
en un diccionario común (cada quien sólo puede leer sus propios comercios).

Lo que la distingue: resta lo que falta por cobrarse antes del próximo pago («Hoy» y «Plan»), responde
«¿Me alcanza?» de contado o a meses sin intereses, reparte las compras a meses, divide gastos con otras
personas (`grupos.js`) y tiene un ejemplo sin cuenta en `?demo` (`demo.js`, datos inventados).

## Cómo funciona

```
Google (entrar + gmail.readonly) ──► función «entrar» ──► Supabase Auth + token cifrado
Gmail ──► función «sincronizar» (al entrar, botón Actualizar y cada hora con pg_cron) ──► tabla movimientos
iCloud, Yahoo… (IMAP) y Outlook (Microsoft) ──► `_comun/buzon.ts` ──► la misma «sincronizar»
PDF, foto o Excel ──► se lee en el teléfono (`estado.js`, `historial.js`) ──► función «importar»
comercio nuevo ──► reglas (ingesta/categorias.py) o Gemini ──► tabla diccionario (compartida)
docs/ (GitHub Pages, PWA) ──► lee sólo lo del usuario con su sesión (RLS)
```

- `docs/` — la app (HTML + CSS + JS, sin compilación). `vendor/supabase.js` es supabase-js 2.45.4.
- `supabase/esquema.sql` — tablas y reglas de acceso (cada usuario sólo ve lo suyo).
- `supabase/functions/` — `entrar`, `sincronizar`, `borrar-cuenta` (Deno). `_comun/reglas.ts` se
  **genera** desde Python: `python supabase/generar_ts.py` tras cambiar `ingesta/parser.py` o
  `ingesta/categorias.py`.
- `supabase/supa.py` — SQL, despliegue de funciones y secretos por la Management API
  (necesita `SUPABASE_ACCESS_TOKEN`).
- `ingesta/` — el lector original en Python (fuente de verdad de los patrones y sus pruebas).

### Historial (v23)
`estado.js` convierte un estado de cuenta en movimientos (formato oficial de tarjeta, cuentas con cargos/abonos/saldo, listas) y
compara su suma con el total del banco. `historial.js` abre PDF (`vendor/pdf*.mjs`, pdf.js 4.10.38), lee imágenes en español
(`vendor/ojo/`, tesseract.js 6) y guarda. Nada del archivo sale del teléfono. La función `correo` conecta otros correos y encuentra
los PDF de los bancos. Outlook aparece cuando existen `MS_CLIENT_ID` y `MS_CLIENT_SECRET` (registro de app en Microsoft Entra, cuentas
personales y de trabajo, permiso delegado `Mail.Read`, redirección web `https://hectormontiel.github.io/finance-app/`).
Pruebas: `node --test tests/estado.test.js` y `POSTAL=<carpeta con postal-mime> node --test tests/buzon.test.ts`.

## Secretos de las funciones (Supabase → Edge Functions → Secrets)

| Nombre | Qué es |
|---|---|
| `GOOGLE_CLIENT_ID` | Cliente OAuth web de Google |
| `GOOGLE_CLIENT_SECRET` | Su secreto |
| `GEMINI_API_KEY` | Llave de Google AI Studio |
| `TOKEN_KEY` | AES-256 para cifrar los tokens de Gmail |
| `CRON_SECRET` | Para que sólo pg_cron dispare la sincronización de todos |

El cliente de Google necesita como URI de redireccionamiento la dirección exacta de la app
(`https://hectormontiel.github.io/finance-app/` y `http://localhost:8650/` para pruebas).
Mientras la app no esté verificada por Google, hasta 100 personas pueden usarla y verán el
aviso «Google no verificó esta app».

## Desarrollo

```bash
python -m venv .venv && .venv/Scripts/pip install -r ingesta/requirements.txt pytest
.venv/Scripts/python -m pytest
.venv/Scripts/python -m http.server 8650 --bind 127.0.0.1 --directory docs
python supabase/supa.py desplegar sincronizar
```

## Android

`android/` es la app: abre la página a pantalla completa y manda los avisos de cobro de los bancos a la función `avisos`. Se construye y se prueba en emuladores con `.github/workflows/android.yml`. Para la tienda, ver `android/PLAY_STORE.md`.

## Pagos desde el iPhone

La función `avisos` recibe lo que mandan los atajos del iPhone (Apple Pay y notificaciones) con el
enlace personal de cada quien, que sólo permite agregar. `guardar_movimiento` (en `esquema.sql`) une
los avisos de un mismo pago que llegan por varias vías. Pruebas:

    node --test tests/telefono.test.ts
    python supabase/supa.py sql tests/duplicados.sql    # termina en «todo bien» y se deshace

### v19 (5.0)
- `atajo/crear.py` firma un solo atajo para iOS 27 («Mis Finanzas»: Wallet + notificaciones) y uno clásico para iOS 26 o anterior.
- `docs/explorar.js`: gasto por niveles, meses, separar un ticket, devoluciones y quitar tarjetas.
- `docs/asesor.js`: contesta dentro del teléfono; `supabase/functions/asesor` sólo reescribe lo que no entendió (modelos en `IA_MODELOS`, cualquier API compatible con OpenAI en `IA_URL`).

### v43: robot de facturas
- `robot/robot.py` llena la página de cualquier tienda; `robot/llenador.js` reconoce las casillas. Instalar o actualizar: `sh robot/instalar.sh usuario@servidor llave`.
- Las tiendas que no dejan entrar al servidor se facturan en el aparato de la persona: en Android `Facturar.java` abre la página y la llena; en computadora, el botón «Llenar factura». `robot/llenador.js` se copia igual a `docs/` y a `android/app/src/main/assets/`.
- Aprende: `robot_memoria` guarda por página el camino, las casillas y los botones (nunca datos de personas). `misfinanzas-entrena.timer` visita cada domingo `robot/portales.txt` sin enviar nada.
- Pruebas: `pytest tests/test_robot.py`, `python tests/sim_portales.py 100` (portales inventados; cuenta facturas dobles) y `python robot/simular.py lista.txt salida.jsonl` (portales reales, sin enviar).

### v45: dinero a tu favor
- `docs/dinero.js`: cobros dobles, comisiones y suscripciones que siguen cobrando; carta de aclaración en PDF (art. 23 LTOSF: 90 días para reclamar, 45 para que contesten) con seguimiento y recordatorios; liquidez a un mes; comparación de cada compra del día. Se guarda en `ajustes` (`reclamos`, `bajas`, `saldo`, `liqYa`).
- `docs/gasolina.js` y la función `gasolina` (cron 11:23 y 23:23 UTC): copia lugares y precios que publica la Comisión Nacional de Energía a `gasolineras`; el teléfono pide su cuadro de ~11 km y calcula distancias y ahorro.
- Pruebas: `tests/dinero.test.js`, `tests/gasolina.test.ts`.

### v46: súper más barato, garantías y navegación nueva
- `precios/crear.py` convierte los datos abiertos «Quién es Quién en los Precios» de Profeco (`datos.profeco.gob.mx/docs/qqp/AAAA.rar`) en `docs/precios/`: índice, productos, historia por mes y un archivo por municipio. `.github/workflows/precios.yml` lo repite los días 5 y 20; si Profeco no responde o trae pocos precios, se quedan los anteriores.
- `docs/super.js`: lista, tienda más barata (lo que falta se cuenta al precio normal de la zona), dos tiendas, nivel de cada cadena, «¿es buen precio?» y precio por mes. Todo se calcula en el teléfono.
- `docs/dinero.js`: garantías y devoluciones (arts. 56 y 77 LFPC).
- Menú: Hoy, Gastos (lista y análisis en una fila de pestañas), Ahorra, Plan, Tarjetas. El botón de atrás del teléfono regresa a la pantalla anterior.
- Pruebas: `tests/super.test.js`, `tests/navegacion.py` (con el sitio local en el puerto 8650).

### v47: un pago, una vez; y saber qué hacer con lo que gastas
- `supabase/functions/_comun/huella.ts`: la huella de cada cobro (`extra.aut` autorización, `extra.ras` rastreo o folio, `extra.seg` segundo exacto). `guardar_movimiento` une dos avisos con la misma huella y nunca une dos con folios distintos. Apple Pay puede avisar horas después y con otro nombre: se une si es la misma tarjeta, monto y lugar; si no es seguro queda `extra.revisar = 'doble'`, no se cuenta y la app pregunta. Pruebas: `tests/duplicados.sql`, `tests/huella.test.ts`.
- `supabase/functions/_comun/nombres.ts`: el nombre de cada tarjeta sale de lo que escribe su banco junto a la terminación (LikeU, Fiesta Rewards Oro, Nómina, digital). `sincronizar` lo aprende de cada correo y, si falta, busca la terminación en los correos viejos cada 30 días. El nombre que pone la persona siempre manda.
- `docs/desglose.js`: ordenar por monto, total de cada día, desglose por tarjeta (en qué, dónde, días, tamaño), «Lo que veo» (compara con los tres meses anteriores al mismo día y dice la causa) y «¿Uno o dos cobros?».
- Facturas: «Presté mi tarjeta» (cuenta como gasto; sin factura ni garantía). El robot elige la estación en portales con listas de Materialize (Mobil).
