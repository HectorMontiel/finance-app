"""Entrena al robot: abre portales reales, llega a donde se factura y llena con datos inventados. NUNCA aprieta el botón que envía.

    python robot/simular.py lista.txt salida.jsonl [cuántos a la vez]

lista.txt: una dirección por línea. Cada renglón de la salida dice hasta dónde llegó y qué campos no entendió.
Con --aprende al final guarda en la memoria el camino de cada página, o que pide cuenta o no deja entrar. Así lo corre el
servidor cada semana con portales.txt (misfinanzas-entrena.timer), para enterarse de los cambios antes que las personas.
"""
import json
import os
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import robot as R  # noqa: E402

CAMPOS = {"ticket": "104532", "folio": "104532", "folioF": "A1B2C3D4E5", "folioV": "104532", "idV": "20451", "orden": "2045", "barras": "10453200120451", "tc": "104532001204", "tr": "02045", "web": "A1B2",
          "reserva": "ABC123", "estacion": "4512", "tienda": "1204", "caja": "3", "cajero": "12", "asiento": "10"}
DATOS = {"comercio": "TIENDA DE PRUEBA", "campos": CAMPOS, "total": "250.00", "fecha": time.strftime("%Y-%m-%d"), "hora": "13:20", "rfc": "XAXX010101000", "nombre": "PERSONA DE PRUEBA", "cp": "06000", "correo": "prueba@example.com", "reg": "616", "uso": "S01"}


def una(url):
    from playwright.sync_api import sync_playwright
    try:
        with sync_playwright() as pw:
            nav = pw.chromium.launch(channel=os.environ.get("ROBOT_NAVEGADOR") or None)
            try:
                return {"motivo": "llega", **R.facturar(nav, R.receta_de(None, url), DATOS, enviar=False)}
            finally:
                nav.close()
    except R.Alto as e:
        return {"motivo": e.motivo, "detalle": e.detalle, **e.vista}
    except Exception as e:
        return {"motivo": "fallo", "detalle": type(e).__name__ + " " + str(e)[:200]}


def guardar(x):
    """Lo que sirve para la próxima vez. Que una página esté caída hoy no enseña nada."""
    m = x["motivo"]
    if m == "llega":
        R.llamar("aprende", sitio=R.sitio(x["sitio"]), ok=None, camino=x.get("camino") or [])
    elif m in ("cuenta", "bloqueo"):
        R.llamar("aprende", sitio=R.sitio(x["sitio"]), ok=False, motivo=m)


def aparte(url):
    """Cada portal en su propio proceso: si uno se cuelga, no detiene a los demás."""
    t0 = time.time()
    try:
        o = subprocess.run([sys.executable, __file__, "--una", url], capture_output=True, timeout=200, encoding="utf-8", env={**os.environ, "PYTHONIOENCODING": "utf-8"})
        x = json.loads(o.stdout.strip().split("\n")[-1])
    except subprocess.TimeoutExpired:
        x = {"motivo": "colgada"}
    except Exception:
        x = {"motivo": "fallo", "detalle": o.stderr[-300:]}
    return {"sitio": url, "s": round(time.time() - t0), **x}


if __name__ == "__main__":
    if sys.argv[1] == "--una":
        print(json.dumps(una(sys.argv[2]), ensure_ascii=False))
        sys.exit()
    aprende = sys.argv[-1] == "--aprende"
    L = [x.strip() for x in open(sys.argv[1], encoding="utf-8") if x.strip()]
    with open(sys.argv[2], "w", encoding="utf-8") as f, ThreadPoolExecutor(int(sys.argv[3]) if len(sys.argv) > 3 else 4) as p:
        for x in p.map(aparte, L):
            f.write(json.dumps(x, ensure_ascii=False) + "\n")
            f.flush()
            if aprende:
                try:
                    guardar(x)
                except Exception as e:
                    print("no se guardó:", type(e).__name__, flush=True)
