"""Miles de portales inventados para entrenar al robot de principio a fin: cada semilla arma una tienda distinta (textos, pasos,
botones, letreros, captcha, trampas) que revisa los datos como una de verdad y cuenta cuántas facturas hizo.

    python tests/sim_portales.py [cuántos] [semilla inicial] [a la vez]
"""
import base64
import json
import os
import random
import subprocess
import sys
import threading
import time
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(RAIZ / "robot"))
DATOS = {"campos": {"ticket": "104532", "tienda": "1204", "caja": "3"}, "total": "250.00", "fecha": "2026-12-28", "hora": "13:20", "comercio": "TIENDA NORTE", "rfc": "EEAA900101AB1", "nombre": "ANA LUISA ESTRADA AVILA",
         "cp": "76000", "correo": "ana@example.com", "reg": "605", "uso": "S01"}
XML = '<?xml version="1.0"?><cfdi:Comprobante Total="250.00"><cfdi:Receptor Rfc="EEAA900101AB1"/><tfd:TimbreFiscalDigital UUID="X"/></cfdi:Comprobante>'
DICE = {
    "ticket": ["Número de ticket", "No. Ticket", "Ticket", "Folio", "Folio del ticket", "Nota de venta", "Núm. de nota", "Folio de compra", "Número de folio", "Folio para facturar", "Código de facturación", "Referencia de facturación", "ID Ticket"],
    "tienda": ["Tienda", "Sucursal", "No. de tienda", "Número de sucursal", "Unidad", "Restaurante", "Clave de sucursal"],
    "caja": ["Caja", "No. de caja", "Terminal"],
    "total": ["Total", "Importe total", "Monto", "Total de la compra", "Importe", "Monto total $", "Total pagado"],
    "fecha": ["Fecha", "Fecha de compra", "Fecha del ticket", "Fecha de consumo"],
    "rfc": ["RFC", "R.F.C.", "RFC del receptor", "Ingrese su RFC", "Registro Federal de Contribuyentes (RFC)"],
    "nombre": ["Razón social", "Nombre o razón social", "Nombre completo", "Nombre fiscal", "Nombre / Razón Social"],
    "cp": ["Código postal", "C.P.", "CP", "Domicilio fiscal (código postal)", "Código Postal Fiscal"],
    "correo": ["Correo electrónico", "E-mail", "Email", "Correo", "Correo para enviar su factura"],
    "reg": ["Régimen fiscal", "Régimen", "Régimen fiscal receptor"], "uso": ["Uso de CFDI", "Uso CFDI", "Uso del comprobante (CFDI)", "Uso de la factura CFDI"]}
SIGUE = ["Siguiente", "Continuar", "Buscar", "Validar", "Validar ticket", "Buscar ticket", "Agregar", "Consultar ticket", "Siguiente paso", "Verificar", "Continuar >", "Agregar ticket"]
FIN = ["Generar factura", "Facturar", "Generar CFDI", "Emitir factura", "Timbrar", "Solicitar factura", "Obtener factura", "Crear factura", "Generar mi factura", "Finalizar", "Enviar", "Generar", "Facturar ahora", "Confirmar y facturar"]
ENTRA = ["Facturar", "Factura tu ticket", "Generar factura", "Facturación en línea", "Empezar a facturar", "Facturar aquí", "Factura electrónica", "Quiero facturar sin registrarme", "Generación de factura", "Haz clic aquí para facturar", "Obtén tu factura"]
HECHA = ["Su factura ha sido generada", "Factura generada correctamente", "La factura se envió a su correo", "¡Listo! Tu factura fue emitida", "CFDI timbrado con éxito", "Hemos enviado su factura", "Facturación exitosa", "Tu factura está lista", "Comprobante generado exitosamente"]


def arma(n):
    """La tienda número n."""
    r = random.Random(n)
    pasos = r.choice([[["ticket", "total", "rfc", "nombre", "cp", "correo", "reg", "uso"]], [["ticket", "total", "fecha"], ["rfc", "nombre", "cp", "reg", "uso", "correo"]], [["ticket", "tienda", "caja", "fecha", "total"], ["rfc"], ["nombre", "cp", "reg", "uso", "correo"]],
                      [["rfc"], ["ticket", "total"], ["nombre", "cp", "reg", "uso", "correo"]], [["ticket", "total", "rfc"], ["nombre", "cp", "correo", "reg", "uso"], []], [["ticket", "total", "tienda"], [], ["rfc", "nombre", "cp", "correo", "reg", "uso"], []]])
    return {"pasos": pasos, "dice": {k: r.choice(v) for k, v in DICE.items()}, "letrero": r.choice(["label", "placeholder", "td", "div", "aria", "envuelto"]), "nombres": r.choice(["claros", "claros", "opacos"]), "boton": r.choice(["button", "button", "input", "a", "div", "span"]),
            "sigue": [r.choice(SIGUE) for _ in range(5)], "fin": r.choice(FIN), "entra": r.choice(ENTRA) if r.random() < .6 else "", "doble": r.random() < .25, "cookies": r.random() < .3, "confirma": r.choice(["", "", "¿Son correctos tus datos?", "Confirma tu información"]),
            "terminos": r.random() < .3, "trampa": r.random() < .2, "noticias": r.random() < .2, "marco": r.random() < .12, "tarda": r.choice([0, 0, 300, 1800, 3500]), "lento": r.choice([0, 0, .5, 3]), "captcha": r.random() < .15,
            "fecha": r.choice(["date", "dd/mm/aaaa", "yyyy-mm-dd", "dd-mm-yyyy"]), "da": r.choice(["json", "liga", "texto", "xml"]), "hecha": r.choice(HECHA), "otro": r.random() < .3, "lista": r.random() < .15, "enter": r.random() < .5, "n": n}


def valor(k):
    return DATOS["campos"].get(k) or DATOS[k]


def pinta(t, i, r):
    """Los campos del paso i."""
    H = []
    for k in t["pasos"][i]:
        d, na = t["dice"][k], (k + str(i) if t["nombres"] == "claros" else "ctl00_x" + str(r.randrange(99)) + "_" + str(i) + str(len(H)))
        ph = f' placeholder="{d}"' if t["letrero"] == "placeholder" else f' aria-label="{d}"' if t["letrero"] == "aria" else ""
        if k in ("reg", "uso"):
            O = {"reg": [("", "Seleccione"), ("601", "General de Ley Personas Morales"), ("605", "Sueldos y Salarios e Ingresos Asimilados a Salarios"), ("626", "Régimen Simplificado de Confianza")], "uso": [("", "Seleccione"), ("G03", "Gastos en general"), ("S01", "Sin efectos fiscales"), ("D01", "Honorarios médicos")]}[k]
            est = r.choice([0, 1, 2])
            c = f'<select id="{na}" name="{na}" data-k="{k}"{ph}>' + "".join(f'<option value="{v if est < 2 or not v else 90 + j}" data-v="{v}">{(v + " - " if v and est != 1 else "") + x}</option>' for j, (v, x) in enumerate(O)) + "</select>"
        elif k == "tienda" and t["lista"]:
            c = f'<select id="{na}" name="{na}" data-k="{k}"{ph}><option value="">Seleccione</option><option value="7" data-v="1107">1107 Centro</option><option value="8" data-v="1204">1204 Norte</option></select>'
        else:
            if k == "fecha":
                ph = ' type="date"' if t["fecha"] == "date" else f' placeholder="{t["fecha"]}"' + (f' aria-label="{d}"' if t["letrero"] in ("aria", "placeholder") else "")
            c = f'<input id="{na}" name="{na}" data-k="{k}"{ph}>'
        if t["letrero"] in ("placeholder", "aria"):
            H.append(f"<p>{c}</p>")
        elif t["letrero"] == "label":
            H.append(f'<p><label for="{na}">{d}</label> {c}</p>')
        elif t["letrero"] == "td":
            H.append(f"<tr><td>{d}:</td><td>{c}</td></tr>")
        elif t["letrero"] == "envuelto":
            H.append(f"<label>{d}<br>{c}</label><br>")
        else:
            H.append(f"<div><div><span>{d} *</span></div><div>{c}</div></div>")
    x = "".join(H)
    return f"<table>{x}</table>" if t["letrero"] == "td" else x


def boton(t, txt, acc):
    if t["boton"] == "input":
        return f'<input type="button" value="{txt}" onclick="{acc}">'
    if t["boton"] == "a":
        return f'<a href="#" onclick="{acc};return false">{txt}</a>'
    if t["boton"] in ("div", "span"):
        return f'<{t["boton"]} role="button" style="cursor:pointer;display:inline-block;padding:8px;background:#ddd" onclick="{acc}">{txt}</{t["boton"]}>'
    return f'<button type="button" onclick="{acc}">{txt}</button>'


def forma(t):
    r, P = random.Random(t["n"] + 7), []
    for i in range(len(t["pasos"])):
        fin = i == len(t["pasos"]) - 1
        ex = '<p>Revise su información: Ticket 104532, total $250.00</p>' if not t["pasos"][i] else ""
        if fin:
            ex += '<p><input type="checkbox" id="acepto"> <label for="acepto">Acepto los términos y condiciones y el aviso de privacidad</label></p>' if t["terminos"] else ""
            ex += '<p><input type="checkbox" id="promo"> <label for="promo">Quiero recibir promociones</label></p>' if t["noticias"] else ""
            ex += '<div id="captcha-caja" style="width:120px;height:40px;background:#ccc" onclick="this.dataset.ok=1;this.style.background=\'green\'">No soy un robot</div>' if t["captcha"] else ""
        if i == 0 and t["trampa"]:
            ex += '<p><label for="url2">No llenar este campo</label><input id="url2" name="ticket_url"></p>'
        txt = t["fin"] if fin else t["sigue"][i]
        P.append(f"<section>{pinta(t, i, r)}{ex}{boton(t, 'Cancelar', 'location.reload()') if t['otro'] else ''} {boton(t, txt, f'sig({i},{int(fin)})')}</section>")
    js = """const P=%s,D={};let ip=0;const c=document.getElementById('c');
function ver(i){ip=i;c.innerHTML=P[i];}
function av(t){let a=document.querySelector('.alert');if(!a){a=document.createElement('div');a.className='alert';c.append(a);}a.textContent=t;}
function sig(i,fin){for(const e of c.querySelectorAll('[data-k]')){const o=e.tagName=='SELECT'?e.selectedOptions[0]:null;D[e.dataset.k]=o?(o.dataset.v||''):e.value;if(!D[e.dataset.k])return av('El campo es requerido');}
 const h=document.getElementById('url2');if(h&&h.value)D.trampa=1;const a=document.getElementById('acepto');if(a&&!a.checked)return av('Debe aceptar los términos y condiciones');const p=document.getElementById('promo');if(p&&p.checked)D.promo=1;
 const k=document.getElementById('captcha-caja');if(k&&!k.dataset.ok)return av('Falta el captcha');
 if(!fin)return fetch('/paso?n=%d&i='+i,{method:'POST',body:JSON.stringify(D)}).then(r=>r.json()).then(x=>x.ok?ver(i+1):av(x.error));
 const CF=%s;if(CF){c.insertAdjacentHTML('beforeend','<div role="dialog" style="position:fixed;top:60px;left:60px;background:#eee;padding:20px"><p>'+CF+'</p><button type="button" onclick="this.parentNode.remove()">Corregir</button> <button type="button" onclick="this.parentNode.remove();manda()">Sí, continuar</button></div>');return;}manda();}
function manda(){fetch('/hacer?n=%d',{method:'POST',body:JSON.stringify(D)}).then(r=>r.headers.get('content-type').includes('xml')?r.text().then(()=>({ok:1})):r.json()).then(x=>{if(!x.ok)return av(x.error);c.innerHTML='<h2>'+%s+'</h2>'+(x.liga?'<a href="'+x.liga+'" download>Descargar XML</a> <a href="/pdf">Descargar PDF</a>':'');});}
setTimeout(()=>ver(0),%d);""" % (json.dumps(P), t["n"], json.dumps(t["confirma"]), t["n"], json.dumps(t["hecha"]), t["tarda"])
    ck = '<div role="dialog" style="position:fixed;bottom:0;background:#fff;border:1px solid"><p>Usamos cookies</p><button type="button" onclick="this.parentNode.remove()">Aceptar</button></div>' if t["cookies"] else ""
    return f"<h1>Facturación electrónica</h1><nav><a href='/nada'>Consultar factura</a> <a href='/nada'>Aviso de privacidad</a> <a href='/nada'>Ayuda</a></nav>{ck}<div id=c></div><script>{js}</script>"


HECHAS, MALAS = Counter(), {}


class S(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def da(self, b, tipo="text/html; charset=utf-8", **h):
        b = b if isinstance(b, bytes) else b.encode()
        self.send_response(200)
        for k, v in {"Content-Type": tipo, "Content-Length": len(b), **h}.items():
            self.send_header(k.replace("_", "-"), str(v))
        self.end_headers()
        self.wfile.write(b)

    def do_GET(self):
        ruta, _, q = self.path.partition("?")
        if ruta == "/x.xml":
            return self.da(XML, "application/xml", Content_Disposition="attachment; filename=f.xml")
        if ruta in ("/nada", "/pdf"):
            return self.da("<h1>Aquí no es</h1><p>Consulta de facturas anteriores. Esta sección sólo da información general.</p>")
        n = int(q.split("&")[0].split("=")[1]) if q else 0
        t = arma(n)
        if ruta == "/t" and t["entra"]:
            sig = "/m" if t["doble"] else "/f"
            return self.da(f"<h1>Bienvenido a Tienda {n}</h1><a href='/nada'>Inicio</a> <a href='/nada'>Promociones</a> <a href='/nada'>Consulta tus facturas</a> <a href='/nada'>Manual de facturación</a><p>Aquí puede hacer su comprobante fiscal.</p>" + boton(t, t["entra"], f"location.href='{sig}?n={n}'"))
        if ruta == "/m":
            return self.da(f"<h2>¿Qué desea hacer?</h2><ul><li><a href='/nada'>Consultar factura</a></li><li><a href='/nada'>Iniciar sesión</a></li><li><a href='/f?n={n}'>Facturar ticket</a></li></ul>")
        if t["marco"] and ruta != "/i":
            return self.da(f"<h1>Facturación</h1><iframe src='/i?n={n}' width=1000 height=800></iframe>")
        self.da(forma(t))

    def do_POST(self):
        ruta, _, q = self.path.partition("?")
        A = dict(x.split("=") for x in q.split("&"))
        n = int(A["n"])
        t, d = arma(n), json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        time.sleep(t["lento"])
        mal = [k for k, v in d.items() if k in t["dice"] and not self.bien(t, k, v)]
        if ruta == "/paso":
            return self.da(json.dumps({"ok": not mal, "error": f"No se encontró el ticket, dato incorrecto: {mal}"}), "application/json")
        if mal or d.get("trampa") or d.get("promo") or set(sum(t["pasos"], [])) - set(d):
            MALAS[n] = {k: d.get(k) for k in mal} or d
            return self.da(json.dumps({"ok": 0, "error": "Error: datos incorrectos"}), "application/json")
        HECHAS[n] += 1
        if t["da"] == "xml":
            return self.da(XML, "application/xml")
        self.da(json.dumps({"ok": 1, **({"liga": "/x.xml"} if t["da"] == "liga" else {"archivo": base64.b64encode(XML.encode() + b" " * 400).decode()} if t["da"] == "json" else {})}), "application/json")

    @staticmethod
    def bien(t, k, v):
        if k == "fecha":
            return v == {"date": "2026-12-28", "yyyy-mm-dd": "2026-12-28", "dd-mm-yyyy": "28-12-2026"}.get(t["fecha"], "28/12/2026")
        return v.strip() == valor(k)


def una(base, n):
    """En su propio proceso: el robot de verdad contra la tienda n. La persona sólo aparece para el captcha."""
    from playwright.sync_api import sync_playwright

    import robot as R

    def persona(p, motivo, listo):
        if motivo != "captcha":
            print("AYUDA", motivo, file=sys.stderr)
            return "", False
        for f in p.frames:
            c = f.locator("#captcha-caja")
            if c.count():
                c.click()
        return "sigue", True
    with sync_playwright() as pw:
        nav = pw.chromium.launch()
        try:
            x = R.facturar(nav, {"url": f"{base}/t?n={n}", "local": 1}, DATOS, ayudante=persona)
            return {"ok": 1, "xml": len(x["xml"])}
        except R.Alto as e:
            return {"ok": 0, "motivo": e.motivo, "detalle": e.detalle, "estado": e.estado}
        finally:
            nav.close()


def main():
    N, ini, a_la_vez = (int(sys.argv[i]) if len(sys.argv) > i else d for i, d in ((1, 60), (2, 0), (3, 6)))
    s = ThreadingHTTPServer(("127.0.0.1", 0), S)
    threading.Thread(target=s.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{s.server_port}"

    def corre(n):
        try:
            o = subprocess.run([sys.executable, __file__, "--una", base, str(n)], capture_output=True, timeout=240, encoding="utf-8", env={**os.environ, "PYTHONIOENCODING": "utf-8"})
            return n, json.loads(o.stdout.strip().split("\n")[-1])
        except subprocess.TimeoutExpired:
            return n, {"ok": 0, "motivo": "colgada"}
        except Exception:
            return n, {"ok": 0, "motivo": "fallo", "detalle": o.stderr[-300:]}
    bien = 0
    with ThreadPoolExecutor(a_la_vez) as p:
        for n, x in p.map(corre, range(ini, ini + N)):
            t = arma(n)
            ok = x["ok"] and HECHAS[n] == 1 and (x["xml"] or t["da"] == "texto")
            bien += bool(ok)
            if not ok:
                print(n, x, "hechas", HECHAS[n], "malas", MALAS.get(n), {k: v for k, v in t.items() if v and k not in ("dice", "n", "lento")}, {k: t["dice"][k] for k in ("ticket", "tienda", "rfc", "nombre", "cp", "uso")}, flush=True)
    print(f"{bien} de {N} · dobles: {sum(v > 1 for v in HECHAS.values())}")


if __name__ == "__main__":
    if sys.argv[1:2] == ["--una"]:
        print(json.dumps(una(sys.argv[2], int(sys.argv[3]))))
    else:
        main()
