"""Prueba de punta a punta en un Android emulado: conectar, permiso, avisos, sin internet y repetidos."""
import http.server, json, os, subprocess, sys, threading, time

APK, DIR = sys.argv[1], sys.argv[2]
PKG = "io.github.hectormontiel.misfinanzas"
K, N = "a" * 64, "0" * 32
os.makedirs(DIR, exist_ok=True)
llego, estado = [], {"codigo": 200}


class S(http.server.BaseHTTPRequestHandler):
    def do_POST(self):
        c = self.rfile.read(int(self.headers["Content-Length"])).decode()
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
sh("svc wifi disable; svc data disable"); time.sleep(3)
aviso("a5", "Compra aprobada", "Compra de $33.00 en CAFE con tu tarjeta terminacion 1234")
time.sleep(3); ve("sin internet espera", not any("33.00" in x["texto"] for x in llego))
sh("svc wifi enable; svc data enable")
ve("al regresar internet sale solo", espera(lambda: any("33.00" in x["texto"] for x in llego), 90))
ve("cada pago llegó una vez", sum("120.00" in x["texto"] for x in llego) == 1 and sum("77.00" in x["texto"] for x in llego) == 1)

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
