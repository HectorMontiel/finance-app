"""Prueba de punta a punta en un Android emulado: conectar, permiso, avisos, sin internet y repetidos."""
import http.server, json, os, re, subprocess, sys, threading, time, urllib.parse

APK, DIR = sys.argv[1], sys.argv[2]
PKG = "io.github.hectormontiel.misfinanzas"
K, N = "a" * 64, "0" * 32
os.makedirs(DIR, exist_ok=True)
llego, estado, pedidas = [], {"codigo": 200}, []
TIENDA = """<!doctype html><meta name=viewport content="width=device-width"><h2>Tienda falsa</h2><div id=d><button onclick="paso()">Facturar mi ticket</button></div>
<script>function paso(){document.getElementById('d').innerHTML='<form method=post action=/pedida><p>RFC<br><input name=rfc></p><p>Numero de ticket<br><input name=ticket></p><p>Total<br><input name=total></p><p>Apodo del comprador<br><input name=apodo></p><p>Correo electronico<br><input name=correo value="ya@puesto.mx"></p><button>Pedir</button></form>'}</script>"""


class S(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200); self.send_header("Content-Type", "text/html"); self.end_headers(); self.wfile.write(TIENDA.encode())

    def do_POST(self):
        c = self.rfile.read(int(self.headers["Content-Length"])).decode()
        if self.path == "/pedida":
            pedidas.append(dict(urllib.parse.parse_qsl(c))); self.send_response(200); self.end_headers(); self.wfile.write(b"<h2>Factura hecha</h2>"); return
        if estado["codigo"] == 200:
            llego.append({**json.loads(c), "ruta": self.path})
        self.send_response(estado["codigo"]); self.end_headers(); self.wfile.write(b"{}")

    def log_message(self, *a): pass


threading.Thread(target=http.server.ThreadingHTTPServer(("0.0.0.0", 8099), S).serve_forever, daemon=True).start()


def adb(*a, ok=True):
    r = subprocess.run(["adb", *a], capture_output=True, text=True, timeout=120)
    if ok and r.returncode: print("adb", a, r.stdout, r.stderr)
    return r.stdout


def sh(x): return adb("shell", x)
def foto(n):
    with open(f"{DIR}/{n}.png", "wb") as f: f.write(subprocess.run(["adb", "exec-out", "screencap", "-p"], capture_output=True).stdout)
def pantalla():
    sh("uiautomator dump /sdcard/v.xml"); return sh("cat /sdcard/v.xml")
def espera(f, s=25):
    fin = time.time() + s
    while time.time() < fin:
        if f(): return True
        time.sleep(0.5)
    return False


malas = []
def ve(n, c):
    print(("bien  " if c else "MAL   ") + n, flush=True)
    if not c: malas.append(n)
def aviso(tag, titulo, texto): sh(f"cmd notification post -S bigtext -t '{titulo}' {tag} '{texto}'")


print(adb("install", "-r", APK))
sh("settings put global heads_up_notifications_enabled 0")
# Otra página no puede conectar la app con un enlace ajeno.
sh(f"am start -W -a android.intent.action.VIEW -d 'misfinanzas://conectar?k={K}&n={'1'*32}' {PKG}"); time.sleep(2)
ve("rechaza un enlace que no pidió", "Falta un toque" in pantalla()); foto("1-sin-enlace")
sh(f"am start -W -n {PKG}/app.misfinanzas.Conectar -a android.intent.action.VIEW -d 'misfinanzas://conectar?k={K}&n={N}' --es servidor http://10.0.2.2:8099/avisos"); time.sleep(2)
ve("acepta su propio enlace y pide el permiso", "Un permiso y listo" in pantalla()); foto("2-permiso")
sh(f"cmd notification allow_listener {PKG}/app.misfinanzas.Lector")
sh("input keyevent HOME"); sh(f"am start -W -n {PKG}/app.misfinanzas.Conectar"); time.sleep(3)
ve("con el permiso queda lista", espera(lambda: "Tus pagos se anotan solos" in pantalla())); foto("3-listo")
ve("manda sola la prueba de conexión", espera(lambda: any(x["texto"] == "Prueba" for x in llego)))
sh("input keyevent HOME")

aviso("a1", "Compra aprobada", "Compra de $120.00 en OXXO con tu tarjeta terminacion 1234")
ve("un cobro llega completo", espera(lambda: any("120.00 en OXXO" in x["texto"] and x["titulo"] == "Compra aprobada" and x["cuando"] > 1e12 and K in x["ruta"] for x in llego)))
n = len(llego)
aviso("a1", "Compra aprobada", "Compra de $120.00 en OXXO con tu tarjeta terminacion 1234")
aviso("a2", "Banco", "Tu codigo es 9911 para la compra de $500.00")
aviso("a3", "Ana", "Nos vemos en la compra a las 5")
time.sleep(5)
ve("ni repetidos, ni códigos, ni mensajes", len(llego) == n)
estado["codigo"] = 503
aviso("a4", "Compra aprobada", "Compra de $77.00 en CINE con tu tarjeta terminacion 1234")
time.sleep(4); estado["codigo"] = 200
sh(f"cmd jobscheduler run -f {PKG} 1")
ve("si el servidor falla, lo guarda y lo manda después", espera(lambda: any("77.00" in x["texto"] for x in llego)))
time.sleep(3); sh("svc wifi disable; svc data disable"); time.sleep(3)
aviso("a5", "Compra aprobada", "Compra de $33.00 en CAFE con tu tarjeta terminacion 1234")
time.sleep(3); ve("sin internet espera", not any("33.00" in x["texto"] for x in llego))
sh("svc wifi enable; svc data enable")
ve("al regresar internet sale solo", espera(lambda: any("33.00" in x["texto"] for x in llego), 90))
ve("cada pago llegó una vez", sum("120.00" in x["texto"] for x in llego) == 1 and sum("77.00" in x["texto"] for x in llego) == 1)

# La página de la tienda dentro de la app: se llena sola, respeta lo ya escrito y sólo la abre quien tiene el pase.
def toca(texto):
    m = re.search(r'text="%s"[^>]*?bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"' % re.escape(texto), pantalla())
    if m: a, b, c, d = map(int, m.groups()); sh(f"input tap {(a+c)//2} {(b+d)//2}"); time.sleep(1.5)
    return bool(m)
def abre(url, n=N):
    D = {"campos": {"ticket": "104532", "tc": "104532001204", "tr": "02045", "barras": "10453200120451"}, "total": "250.00", "fecha": time.strftime("%Y-%m-%d"), "hora": "13:20", "rfc": "XAXX010101000", "nombre": "PERSONA DE PRUEBA", "cp": "06000", "correo": "prueba@example.com", "reg": "616", "uso": "S01", "comercio": "Prueba"}
    q = urllib.parse.quote(json.dumps({"u": url, "D": D, "L": [["RFC", D["rfc"]], ["Apodo", "Lola"], ["Total", "250.00"]]}), safe="")
    sh(f"am start -W -a android.intent.action.VIEW -d 'misfinanzas://facturar?n={n}&d={q}' {PKG}"); time.sleep(4)
abre("http://10.0.2.2:8099/tienda", "1" * 32); ve("la tienda no abre sin el pase", "Tienda falsa" not in pantalla())
abre("http://10.0.2.2:8099/tienda"); ve("abre la página de la tienda", espera(lambda: "Tienda falsa" in pantalla())); foto("7-tienda")
toca("Facturar mi ticket"); ve("se llena sola al cambiar de pantalla", espera(lambda: "104532" in pantalla() and "Puse" in pantalla())); foto("8-llena")
m = re.findall(r'class="android.widget.EditText"[^>]*?bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', pantalla())
if len(m) > 3: a, b, c, d = map(int, m[3]); sh(f"input tap {(a+c)//2} {(b+d)//2}"); time.sleep(2); foto("9-teclado"); toca("Apodo"); sh("input keyevent 111"); time.sleep(1)
toca("Pedir"); ve("lo que se manda es lo correcto", espera(lambda: bool(pedidas)) and pedidas[0] == {"rfc": "XAXX010101000", "ticket": "104532", "total": "250.00", "apodo": "Lola", "correo": "ya@puesto.mx"}); print(pedidas)
toca("Regresar"); ve("regresa", "Factura hecha" not in pantalla())
# Páginas reales: sólo se abren y se llenan con datos inventados; aquí no se aprieta nada. GitHub también es un servidor, así que algunas no abrirán.
for n, u in {"walmart": "https://facturacion-clientes.walmart.com/ticket", "ley": "https://aplicaciones.casaley.com.mx/facturacionelectronica/CapturaFacturacion.aspx", "toks": "https://efactura.toks.com.mx/facturacion", "petro7": "https://tarjetapetro-7.com.mx:8443/KPortalExterno/express"}.items():
    abre(u); time.sleep(10); print("real", n, re.findall(r'text="((?:Puse|Avanza|La página|Si pide)[^"]*)"', pantalla())); foto("real-" + n); sh("input keyevent HOME")
sh("cmd uimode night yes"); sh(f"am start -W -n {PKG}/app.misfinanzas.Conectar"); time.sleep(3); foto("4-listo-oscuro"); sh("cmd uimode night no")
# Sin la bienvenida de Chrome, para ver la página de verdad a pantalla completa.
sh("echo 'chrome --disable-fre --no-first-run --no-default-browser-check' > /data/local/tmp/chrome-command-line"); sh("am set-debug-app --persistent com.android.chrome"); sh("am force-stop com.android.chrome")
sh(f"am start -W -n {PKG}/app.misfinanzas.Entrada --es abrir gasto"); time.sleep(20); foto("5-app")
try:
    import pagina; texto, fallas = pagina.leer()
    ve("la página se ve", "Mis Finanzas" in texto); ve("sin errores en la página", not fallas); print("errores de la página:", fallas[:8]); foto("6-pantallas")
except Exception as e: ve(f"la página se ve ({e!r})", False)
ve("la app se queda abierta", PKG in pantalla() or "chrome" in sh("dumpsys activity activities | grep ResumedActivity"))
print("actividad:", [x for x in sh("dumpsys activity activities").splitlines() if "ResumedActivity" in x][:2])
r = sh(f"logcat -d -s AndroidRuntime:E | grep -A12 'Process: {PKG}'")
ve("sin cierres inesperados", not r.strip()); print(r[:1500])
print("faltas:", malas); sys.exit(bool(malas))
