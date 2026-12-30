"""El robot de facturas contra tiendas de mentira (sin internet). Todos los datos son inventados."""
import base64
import json
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import pytest

pw_api = pytest.importorskip("playwright.sync_api")
from robot import robot as R  # noqa: E402

DATOS = {"campos": {"tienda": "1234", "ticket": "778", "caja": "5"}, "total": "116.00", "fecha": "2026-12-29", "hora": "14:05", "rfc": "LOPA900215AB1",
         "nombre": "ANA LOPEZ PEREZ", "cp": "76000", "correo": "ana@example.com", "reg": "605", "uso": "S01"}
XML = f'<?xml version="1.0"?><cfdi:Comprobante Total="116.00"><cfdi:Emisor Rfc="TIE150320QR1"/><cfdi:Receptor Rfc="{DATOS["rfc"]}"/><tfd:TimbreFiscalDigital UUID="0AA1BB2C-1111-2222-3333-444455556666"/></cfdi:Comprobante>'
TICKET = '<label>Tienda<input name=tienda required></label><label>Ticket<input name=ticket required></label><label>Fecha<input name=fecha></label><label>Total<input name=total></label>'
FISCAL = '<label>RFC<input name=rfc></label><label>Razón social<input name=nombre></label><label>Código Postal<input name=cp></label><label>Correo<input name=correo></label><label>Régimen fiscal<select name=regimen><option value="">-</option><option value=605>Sueldos y salarios</option></select></label><label>Uso CFDI<select name=usocfdi><option value="">-</option><option value=x>S01 - Sin efectos fiscales</option></select></label>'
JS = "<script>function ver(h){document.querySelector('#z').innerHTML=h} async function mandar(u){const d=new URLSearchParams(new FormData(document.querySelector('form')));const r=await fetch(u,{method:'POST',body:d});ver(await r.text())}</script>"
PAG = {
    # Una sola página, con aviso «¿tus datos son correctos?» y botón para bajar el XML
    "/una": f"<form onsubmit='return false'>{TICKET}<label>Caja<input name=caja></label>{FISCAL}<input type=checkbox id=ok><button onclick=\"if(ok.checked)ver('<div role=dialog><p>Verifica que tus datos sean correctos</p><button onclick=mandar(\\'/hacer\\')>Mis datos son correctos</button></div>')\">Realizar facturación</button></form><div id=z></div>{JS}",
    # Dos pasos; la factura llega en base64 dentro de un JSON
    "/dos": f"<form onsubmit='return false'><div id=z>{TICKET}<button onclick=\"ver(document.querySelector('#f').innerHTML)\">Buscar ticket</button></div><template id=f>{FISCAL}<button onclick=\"fetch('/json',{{method:'POST'}}).then(()=>ver('Tu factura ha sido generada'))\">Generar factura</button></template></form>{JS}",
    "/noexiste": f"<form onsubmit='return false'>{TICKET}<button onclick=\"ver('<div class=alert>No se encontró el ticket de LOPA900215AB1</div>')\">Continuar</button></form><div id=z></div>{JS}",
    "/captcha": f"<form>{TICKET}<div id=captcha-img style='width:90px;height:30px'>x</div><button>Continuar</button></form>",
    "/muda": f"<form onsubmit='return false'>{TICKET}{FISCAL}<button onclick=\"mandar('/cuenta')\">Generar factura</button></form><div id=z></div>{JS}",
    "/yafue": f"<form onsubmit='return false'>{TICKET}<button onclick=\"ver('<div class=alert>El ticket ya fue facturado</div>')\">Continuar</button></form><div id=z></div>{JS}",
}
GOLPES = []


class S(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def resp(self, c, t="text/html; charset=utf-8", s=200):
        c = c.encode()
        self.send_response(s)
        self.send_header("Content-Type", t)
        self.send_header("Content-Length", str(len(c)))
        self.end_headers()
        self.wfile.write(c)

    def do_GET(self):
        if self.path == "/xml":
            return self.resp(XML, "text/xml")
        if self.path == "/bloqueada":
            return self.resp("Sorry, you have been blocked", s=403)
        return self.resp("<!doctype html><meta charset=utf-8><body>" + PAG.get(self.path, ""))

    def do_POST(self):
        GOLPES.append((self.path, self.rfile.read(int(self.headers.get("Content-Length") or 0)).decode()))
        if self.path == "/json":
            return self.resp(json.dumps({"ok": 1, "archivo": base64.b64encode((XML + " " * 400).encode()).decode()}), "application/json")
        return self.resp("" if self.path == "/cuenta" else "Tu factura ha sido enviada a tu correo <button onclick=\"fetch('/xml')\">Descargar XML</button>")


@pytest.fixture(scope="module")
def base():
    s = ThreadingHTTPServer(("127.0.0.1", 0), S)
    threading.Thread(target=s.serve_forever, daemon=True).start()
    yield f"http://127.0.0.1:{s.server_port}"
    s.shutdown()


@pytest.fixture(scope="module")
def nav():
    with pw_api.sync_playwright() as pw:
        b = pw.chromium.launch()
        yield b
        b.close()


def pedir(nav, base, ruta, **r):
    GOLPES.clear()
    return R.facturar(nav, {"url": base + ruta, **r}, DATOS)


def test_una_pagina_con_confirmacion(nav, base):
    x = pedir(nav, base, "/una", acepta=["#ok"])
    assert x["hecha"] and x["xml"] == [XML]
    assert [g[0] for g in GOLPES] == ["/hacer"]
    d = GOLPES[0][1]
    for t in ("tienda=1234", "ticket=778", "caja=5", "fecha=29%2F12%2F2026", "total=116.00", "rfc=LOPA900215AB1", "cp=76000", "regimen=605", "usocfdi=x"):
        assert t in d, t


def test_dos_pasos_y_base64(nav, base):
    x = pedir(nav, base, "/dos")
    assert x["xml"][0].strip() == XML and len(GOLPES) == 1


@pytest.mark.parametrize("ruta,estado,motivo", [("/noexiste", "ayuda", "rechazo"), ("/captcha", "ayuda", "captcha"), ("/bloqueada", "ayuda", "bloqueo"), ("/yafue", "ayuda", "yafacturada"), ("/vacia", "ayuda", "cambio")])
def test_se_detiene_y_lo_dice(nav, base, ruta, estado, motivo):
    with pytest.raises(R.Alto) as e:
        pedir(nav, base, ruta)
    assert (e.value.estado, e.value.motivo) == (estado, motivo)
    assert DATOS["rfc"] not in e.value.detalle


def test_nunca_la_pide_dos_veces(nav, base):
    """La tienda no contesta nada tras pedirla: no se repite, se manda a revisar."""
    with pytest.raises(R.Alto) as e:
        pedir(nav, base, "/muda")
    assert e.value.estado == "revisar" and [g[0] for g in GOLPES] == ["/cuenta"]


def test_xml_ajeno_no_se_entrega(nav, base):
    otro = {**DATOS, "rfc": "PEGL800101AA1"}
    x = R.facturar(nav, {"url": base + "/dos"}, otro)
    assert x["hecha"] and x["xml"] == []


def test_todas_las_tiendas_tienen_pagina():
    for k in R.TIENDAS:
        assert R.receta(k)["url"].startswith("https://"), k
