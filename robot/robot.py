"""Robot de facturas: toma los pedidos que la persona mandó hacer en la app, llena la página de la tienda y devuelve la factura.

    python robot.py            atiende la fila sin parar (servicio misfinanzas-robot)
    python robot.py --una      atiende lo que haya y termina

Sólo entra a las tiendas de tiendas.json, con Chrome normal y sin disfrazarlo. Si la página pide un captcha, una cuenta
o algo que no entiende, se detiene y se lo dice a la persona. Nunca aprieta dos veces el botón que hace la factura.
Necesita ROBOT_URL y ROBOT_SECRETO en el entorno. No escribe datos personales en la bitácora.
"""
import base64
import io
import json
import os
import re
import sys
import time
import unicodedata
import urllib.error
import urllib.request
import zipfile
from pathlib import Path

AQUI = Path(__file__).resolve().parent
JS = (AQUI / "llenador.js").read_text(encoding="utf-8")
TIENDAS = json.loads((AQUI / "tiendas.json").read_text(encoding="utf-8"))
PASOS, ESPERA = 9, 30

FINAL = re.compile(r"^(generar|realizar|emitir|solicitar|crear|timbrar|obtener|procesar)( mi| la| tu| su)? (factura|facturacion|cfdi)\b|^facturar$|^timbrar$|^facturar ticket$")
SIGUE = re.compile(r"^(siguiente|continuar|buscar|buscar ticket|validar|validar y continuar|validar ticket|agregar|agregar ticket|aceptar|enviar|confirmar|confirmar datos|mis datos son correctos|guardar y continuar|si|ok)$")
BAJA_XML = re.compile(r"\bxml\b")
HECHA = re.compile(r"factura (electronica )?(ha sido |fue |se ha |se )?(generad|emitid|timbrad|enviad|cread)[ao]|(se (ha )?(genero|generado|envio|enviado|timbro)|hemos (enviado|generado)) (correctamente )?(la|su|tu) (factura|cfdi)|factura (exitosa|lista)|facturacion exitosa|folio fiscal")
YA_HECHA = re.compile(r"(ticket|compra|nota|consumo|folio)[^.]{0,60}(ya (ha sido |fue |esta |se encuentra |se )?facturad|previamente facturad)|ya (existe|cuenta con) (una )?factura|ya (fue|ha sido|esta) facturad")
MALO = re.compile(r"no (se )?(encontr|exist|coincid|corresponde|es valid|pudo|puede|fue posible|se localiz)|invalid|incorrect|error|vencid|expirad|fuera de (tiempo|plazo)|intent[ae] (de nuevo|nuevamente|mas tarde|otra vez)|requerid|no disponible")
BLOQUEO = re.compile(r"you have been blocked|access denied|attention required|pardon our interruption|verify you are human|unusual traffic|request unsuccessful")


def plano(s):
    s = unicodedata.normalize("NFD", str(s or ""))
    return re.sub(r"\s+", " ", "".join(c for c in s if not unicodedata.combining(c))).strip().lower()


def receta(tienda):
    t = TIENDAS.get(tienda)
    return receta(t["igual"]) if t and "igual" in t else t


def xmls_de(b):
    """Las facturas (CFDI) que vengan en una respuesta: XML, ZIP, o cualquiera de los dos en base64 dentro de un JSON."""
    out = []
    if not b or len(b) > 3_000_000:
        return out
    if b[:2] == b"PK":
        try:
            for n in zipfile.ZipFile(io.BytesIO(b)).infolist()[:10]:
                if n.filename.lower().endswith(".xml") and n.file_size < 400_000:
                    out += xmls_de(zipfile.ZipFile(io.BytesIO(b)).read(n))
        except Exception:
            pass
        return out
    t = b.decode("utf-8", "replace").lstrip("\ufeff").strip()
    if re.match(r"(<\?xml[^>]*>\s*)?<cfdi:Comprobante", t) and "TimbreFiscalDigital" in t:
        return [t]
    if t[:1] in "{[\"":
        def andar(x):
            if isinstance(x, dict):
                for v in x.values():
                    andar(v)
            elif isinstance(x, list):
                for v in x:
                    andar(v)
            elif isinstance(x, str) and len(x) > 500:
                if "<cfdi:Comprobante" in x[:600]:
                    out.extend(xmls_de(x.encode()))
                elif re.fullmatch(r"[A-Za-z0-9+/=\s]+", x):
                    try:
                        d = base64.b64decode(x)
                        if d[:2] == b"PK" or b"Comprobante" in d[:600]:
                            out.extend(xmls_de(d))
                    except Exception:
                        pass
        try:
            andar(json.loads(t))
        except ValueError:
            pass
    return out


BOTONES = """() => { const v = (e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && !e.disabled && e.getAttribute('aria-disabled') !== 'true'; };
  const M = [...document.querySelectorAll('.modal.show,.modal.in,[role=dialog],[role=alertdialog],.swal2-popup,.ui-dialog,mat-dialog-container')].filter(v), zona = M.length ? M[M.length - 1] : document;
  return [...zona.querySelectorAll('button,input[type=submit],input[type=button],input[type=image],a,[role=button]')].filter(v).slice(0, 150).map((e) => { e.dataset.mfr = e.dataset.mfr || Math.random().toString(36).slice(2); return { id: e.dataset.mfr, t: (e.innerText || e.value || e.title || e.alt || e.getAttribute('aria-label') || '').trim().slice(0, 60), k: e.id || '' }; }); }"""
AVISOS = """() => { const v = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  return [...document.querySelectorAll('.modal.show,.modal.in,[role=dialog],[role=alert],[role=alertdialog],.swal2-popup,.toast,.ui-dialog,.ui-messages,.ui-growl,mat-error,mat-dialog-container,[class*=error i],[class*=alert i],[class*=invalid i],[id*=error i],[id*=mensaje i]')].filter(v).map((e) => (e.innerText || '').replace(/\\s+/g, ' ').trim()).filter((t) => t.length > 3 && t.length < 500).slice(0, 8); }"""
CASILLA = "(s) => { const e = document.querySelector(s); if (e && !e.checked) e.click(); return !!(e && e.checked); }"


class Alto(Exception):
    """Se detiene y se le explica a la persona. estado: ayuda (sin factura) · revisar (pudo salir)."""

    def __init__(self, estado, motivo, detalle=""):
        super().__init__(motivo)
        self.estado, self.motivo, self.detalle = estado, motivo, detalle


def marcos(p):
    return [f for f in p.frames if not re.search(r"recaptcha|hcaptcha|cloudflare|doubleclick|googletag", f.url)]


def en_todos(p, js, arg=None):
    out = []
    for f in marcos(p):
        try:
            out.append((f, f.evaluate(js, arg)))
        except Exception:
            pass
    return out


def texto(p):
    r = []
    for f in marcos(p):
        try:
            r.append(f.inner_text("body", timeout=3000))
        except Exception:
            pass
    return "\n".join(r)


def listas(p, datos):
    """Las listas que no son <select> (Material, MUI): se abren y se elige la opción del régimen o del uso."""
    nombres = {"reg": {"605": "sueldos", "612": "empresariales y prof", "626": "confianza", "625": "plataformas", "606": "arrendamiento", "616": "sin obligaciones", "601": "general de ley", "621": "incorporacion"},
               "uso": {"S01": "sin efectos", "G03": "gastos en general", "G01": "adquisicion", "D01": "honorarios medicos", "D10": "colegiaturas", "D07": "primas", "I04": "computo"}}
    for f in marcos(p):
        try:
            L = f.locator("[role=combobox]:visible,mat-select:visible").all()[:12]
        except Exception:
            continue
        for e in L:
            try:
                q = plano(e.evaluate("(e) => { let x = e, t = [e.getAttribute('aria-label'), e.getAttribute('formcontrolname'), e.id].join(' '); for (let i = 0; i < 4 && x; i++, x = x.parentElement) { const l = x.querySelector('label,mat-label'); if (l) { t += ' ' + l.innerText; break; } } return t; }"))
                k = "reg" if "regim" in q else "uso" if "cfdi" in q or q.startswith("uso") else ""
                v = str(datos.get(k) or "")
                if not k or re.search(rf"\b{v}\b|{nombres[k].get(v, '@@')}", plano(e.inner_text())):
                    continue
                e.click(timeout=3000)
                p.wait_for_timeout(700)
                for o in f.locator("[role=option]:visible,mat-option:visible").all()[:60]:
                    t = plano(o.inner_text())
                    if re.search(rf"\b{v.lower()}\b", t) or nombres[k].get(v, "@@") in t:
                        o.click(timeout=3000)
                        break
                else:
                    p.keyboard.press("Escape")
                p.wait_for_timeout(400)
            except Exception:
                pass


def limpio(s, datos):
    """El aviso de la página, corto y sin tus datos."""
    s = re.sub(r"\s+", " ", s or "").strip()
    for k in ("rfc", "nombre", "correo"):
        if datos.get(k):
            s = re.sub(re.escape(str(datos[k])), "…", s, flags=re.I)
    return s[:220]


def facturar(nav, r, datos, enviar=True):
    """Devuelve {'xml': [...], 'hecha': True}. Si no puede, lanza Alto."""
    ctx = nav.new_context(locale="es-MX", timezone_id="America/Mexico_City", viewport={"width": 1280, "height": 1000}, accept_downloads=True)
    p, X = ctx.new_page(), []
    apretado = pudo = False  # apretado: ya se pidió hacerla (no se repite) · pudo: quizá ya salió

    def respuesta(q):
        try:
            if re.search(r"xml|zip|octet|json|text/plain", q.headers.get("content-type", "")) and int(q.headers.get("content-length") or 0) < 3_000_000:
                X.extend(xmls_de(q.body()))
        except Exception:
            pass

    def bajada(d):
        try:
            X.extend(xmls_de(Path(d.path()).read_bytes()))
        except Exception:
            pass

    def pagina(q):
        q.on("response", respuesta)
        q.on("download", bajada)
        q.on("dialog", lambda d: d.accept() if not MALO.search(plano(d.message)) else d.dismiss())

    pagina(p)
    ctx.on("page", pagina)

    def falta_xml():
        """Ya salió: se baja el XML si la página lo ofrece."""
        for _ in range(2):
            if X:
                break
            b = next(((f, b) for f, L in en_todos(p, BOTONES) for b in L if BAJA_XML.search(plano(b["t"] or b["k"]))), None)
            if not b:
                break
            try:
                b[0].locator(f"[data-mfr='{b[1]['id']}']").click(timeout=4000)
            except Exception:
                pass
            p.wait_for_timeout(5000)
        mios = {x: 1 for x in X if re.search(rf"""Rfc=["']{re.escape(datos['rfc'].replace('&', '&amp;'))}["']""", x, re.I)}
        return {"hecha": True, "xml": list(mios)[:3]}

    try:
        try:
            q = p.goto(r["url"], timeout=45000, wait_until="domcontentloaded")
        except Exception:
            raise Alto("ayuda", "caida")
        p.wait_for_timeout(4000)
        if (q and q.status in (401, 403, 429, 499)) or BLOQUEO.search(plano(texto(p))[:3000]):
            raise Alto("ayuda", "bloqueo")
        for a in r.get("abre", []):
            try:
                p.get_by_text(a, exact=True).first.click(timeout=4000)
                p.wait_for_timeout(2500)
            except Exception:
                pass
        usados, puestos, quieta = set(), set(), 0
        for _ in range(PASOS):
            for _ in range(4):  # hay páginas que abren más campos al llenar los primeros
                faltan, n = set(), len(puestos)
                for f, x in en_todos(p, "(a) => {" + JS + "; return llenarFactura(a[0], a[1]); }", [datos, r.get("mapa", {})]):
                    if x["captcha"]:
                        raise Alto("revisar" if pudo else "ayuda", "captcha")
                    puestos |= set(x["puestos"])
                    faltan |= set(x["faltan"])
                p.wait_for_timeout(1200)
                if len(puestos) == n:
                    break
            listas(p, datos)
            for s in r.get("acepta", []):
                en_todos(p, CASILLA, s)
            p.wait_for_timeout(600)
            if not puestos:
                raise Alto("ayuda", "cambio")
            if not enviar:
                return {"hecha": False, "puestos": sorted(puestos), "faltan": sorted(faltan)}
            antes = plano(texto(p))
            B = [(f, b, plano(b["t"])) for f, L in en_todos(p, BOTONES) for b in L]
            firma = (p.url, hash(antes))
            orden = [plano(o) for o in r.get("orden", [])]
            C = [(f, b, t) for f, b, t in B if t and (SIGUE.search(t) or FINAL.search(t) or t in orden) and (t, firma) not in usados and not (apretado and FINAL.search(t))]
            C.sort(key=lambda x: 1 if FINAL.search(x[2]) else 0)  # primero avanzar; la factura, al final
            if not C:
                raise Alto("revisar" if pudo else "ayuda", "atorado", next(iter(faltan), ""))
            f, b, t = C[0]
            usados.add((t, firma))
            final = len({"rfc", "nombre", "nombres", "cp", "reg", "uso"} & puestos) >= 3  # con tus datos fiscales puestos, ya puede salir
            if final and FINAL.search(t):
                if faltan:
                    raise Alto("ayuda", "falta", sorted(faltan)[0])
                apretado = True
            pudo = pudo or final
            try:
                f.locator(f"[data-mfr='{b['id']}']").click(timeout=8000)
            except Exception:
                if apretado:
                    raise Alto("revisar", "atorado")
                continue
            for _ in range(20 if final else 8):
                p.wait_for_timeout(1000)
                if X:
                    break
                if plano(texto(p)) != antes:
                    p.wait_for_timeout(1500)
                    break
            ahora = plano(texto(p))
            nuevos = [a for _, L in en_todos(p, AVISOS) for a in L if plano(a) not in antes]
            aviso = " ".join(nuevos)
            hecha = pudo and HECHA.search(ahora) and not HECHA.search(antes)
            if X or (hecha and not MALO.search(plano(aviso))):
                return falta_xml()
            if hecha:
                raise Alto("revisar", "rechazo", limpio(aviso, datos))
            if YA_HECHA.search(plano(aviso)) or (YA_HECHA.search(ahora) and not YA_HECHA.search(antes)):
                raise Alto("ayuda", "yafacturada", limpio(aviso, datos))
            if BLOQUEO.search(ahora[:3000]):
                raise Alto("revisar" if pudo else "ayuda", "bloqueo")
            if aviso and MALO.search(plano(aviso)):
                # Un aviso claro de error significa que no la hizo: se puede corregir y volver a intentar.
                raise Alto("ayuda", "rechazo", limpio(next(a for a in nuevos if MALO.search(plano(a))) if any(MALO.search(plano(a)) for a in nuevos) else aviso, datos))
            quieta = quieta + 1 if ahora == antes else 0
            if quieta >= 2:
                raise Alto("revisar" if pudo else "ayuda", "atorado", limpio(aviso, datos))
        raise Alto("revisar" if pudo else "ayuda", "atorado")
    except Alto:
        raise
    except Exception as e:
        print("  fallo interno:", type(e).__name__, flush=True)
        raise Alto("revisar" if pudo else "ayuda", "fallo")
    finally:
        ctx.close()


def llamar(accion, **mas):
    q = urllib.request.Request(os.environ["ROBOT_URL"], data=json.dumps({"accion": accion, **mas}).encode(), method="POST",
                               headers={"Content-Type": "application/json", "x-robot": os.environ["ROBOT_SECRETO"], "User-Agent": "mis-finanzas-robot"})
    with urllib.request.urlopen(q, timeout=60) as r:
        return json.loads(r.read() or b"{}")


def entregar(id_, res):
    for i in range(6):  # la factura ya salió: su resultado no se puede perder por un corte de red
        try:
            return llamar("resultado", id=id_, **res)
        except Exception as e:
            print("  no pude avisar:", type(e).__name__, flush=True)
            time.sleep(5 * 2 ** i)


def atender(t):
    from playwright.sync_api import sync_playwright
    r = receta(t["tienda"])
    if not r:
        return entregar(t["id"], {"estado": "ayuda", "motivo": "tienda"})
    try:
        with sync_playwright() as pw:
            nav = pw.chromium.launch(channel=os.environ.get("ROBOT_NAVEGADOR") or None)
            try:
                x = facturar(nav, r, t["datos"])
                res = {"estado": "lista", "xml": x["xml"]}
            finally:
                nav.close()
    except Alto as e:
        res = {"estado": e.estado, "motivo": e.motivo, "detalle": e.detalle}
    except Exception as e:
        print("  fallo:", type(e).__name__, flush=True)
        res = {"estado": "revisar", "motivo": "fallo"}
    print(time.strftime("%F %T"), t["tienda"], res["estado"], res.get("motivo", ""), "xml" if res.get("xml") else "", flush=True)
    entregar(t["id"], res)


def main():
    una = "--una" in sys.argv
    while True:
        try:
            t = llamar("tomar").get("pedido")
        except Exception as e:
            print("sin conexión:", type(e).__name__, flush=True)
            t = None
        if t:
            atender(t)
            continue
        if una:
            return
        time.sleep(ESPERA)


if __name__ == "__main__":
    main()
