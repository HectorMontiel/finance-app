"""Robot de facturas: toma los pedidos que la persona mandó hacer en la app, llena la página de la tienda y devuelve la factura.

    python robot.py            atiende la fila sin parar (servicio misfinanzas-robot)
    python robot.py --una      atiende lo que haya y termina

Sirve para cualquier página de facturación: la del catálogo o la que venga impresa en el ticket. tiendas.json sólo trae lo
especial de algunas. Usa Chrome normal, sin disfrazarlo. Si la página pide un captcha o algo que no entiende, le enseña la
pantalla a la persona en la app para que ella lo haga; si pide una cuenta o no lo deja entrar, se detiene y lo dice.
Nunca aprieta dos veces el botón que hace la factura.
Necesita ROBOT_URL y ROBOT_SECRETO en el entorno. No escribe datos personales en la bitácora.
"""
import base64
import hashlib
import io
import ipaddress
import json
import multiprocessing
import os
import re
import socket
import sys
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
import zipfile
from pathlib import Path

AQUI = Path(__file__).resolve().parent
JS = (AQUI / "llenador.js").read_text(encoding="utf-8")
TIENDAS = json.loads((AQUI / "tiendas.json").read_text(encoding="utf-8"))
PASOS, ESPERA, MANOS = 18, 30, 3  # MANOS: cuántas atiende a la vez (una puede estar esperando a la persona)
AYUDA_S, QUIETO_S, TOPE_S = 420, 150, 2000  # lo más que espera a la persona, sin que toque nada, y a un pedido completo

# Botones que avanzan, por puntos. FINAL: los que hacen la factura cuando ya están tus datos fiscales.
FINAL = re.compile(r"^(generar?|realizar|emitir|solicitar|crear|timbrar|obtener|procesar|facturar|finalizar|terminar|pedir|confirmar y (facturar|generar))\b")
AVANZA = re.compile(r"siguiente|continuar|avanzar|proceder|validar|verificar|comprobar|buscar|agregar|anadir|consultar|aceptar|acepto|enviar|confirmar|son correctos|es correct|guardar|ingresar|entrar|comenzar|iniciar|^si\b|^ok$|^next$")
FRENA = re.compile(r"cancel|corregir|regres|volver|atras|anterior|limpiar|borrar|vaciar|eliminar|quitar|modificar|editar|ayuda|soporte|manual|instruc|aviso|privacidad|termino|condiciones|politica|contacto|^inicio$|cerrar|salir|sesion|registr|cuenta|historial|mis facturas|consultar? ((mis?|tus?|sus?|las?|unas?) )?(factura|cfdi)|reimpr|reenvi|recuperar|descarg|otr[ao]s? (ticket|factura|compra)|nuev[ao]|escane|camara|foto|imprimir|ejemplo|donde|^como|preguntas|empresas|facebook|instagram|whatsapp|twitter|youtube|\?$|buscar (en|sucursal|tienda|estacion)|ubica|mapa|catalogo|carrito|suscri|promocion|global")
BAJA_XML = re.compile(r"\bxml\b")
HECHA = re.compile(r"(factura|cfdi|comprobante)( fiscal| electronic[ao]| digital)? (ha sido |fue |se ha |se |esta )?(generad|emitid|timbrad|enviad|cread|realizad|lista\b|exitos)|(factura|cfdi|comprobante) se (genero|envio|emitio|timbro)|(se (ha )?(genero|generado|envio|enviado|timbro|emitio)|hemos (enviado|generado|emitido)) (correctamente |exitosamente |con exito )?(la|su|tu|el) (factura|cfdi|comprobante)|facturacion (exitosa|realizada|completa)|folio fiscal|timbrad[oa] (con exito|correctamente)|gracias por facturar")
FALTA = re.compile(r"requerid|obligatori|debes? (aceptar|seleccionar|ingresar|capturar|llenar|elegir)|favor de (aceptar|seleccionar|ingresar|capturar|llenar)|(acept[ae]|selecciona|ingresa|captura|completa)\b.{0,30}(termino|condicion|privacidad|campo|dato|regimen|uso|codigo)|campos? vaci")
YA_HECHA = re.compile(r"(ticket|compra|nota|consumo|folio)[^.]{0,60}(ya (ha sido |fue |esta |se encuentra |se )?facturad|previamente facturad)|ya (existe|cuenta con) (una )?factura|ya (fue|ha sido|esta) facturad")
MALO = re.compile(r"no (se )?(encontr|exist|coincid|corresponde|es valid|pudo|puede|fue posible|se localiz)|invalid|incorrect|error|vencid|expirad|fuera de (tiempo|plazo)|intent[ae] (de nuevo|nuevamente|mas tarde|otra vez)|no disponible")
# Qué tan probable es que un botón o enlace lleve a donde se factura. Se suman; con más de 0 vale la pena probarlo.
RUMBO = [(re.compile(a), b) for a, b in (
    (r"^(obtener|generar|generacion|solicitar|nueva|facturacion|autofacturacion|facturador)$", 14),
    (r"sin (registr|cuenta|iniciar)|invitado|(facturacion|factura) (rapida|express)|(usuario|cliente) no registrado", 60),
    (r"^(quiero |empezar a |comenzar a |ir a |iniciar )?(facturar|autofactura\w*|generar?|obtener|obten|solicitar?|emitir|crear|nueva|realizar?|generacion de|emision de)\b.{0,20}(factura|cfdi|ticket|facturacion|consumo|compra|boleto|electronica)", 45),
    (r"^(quiero |empezar a |comenzar a |ir a )?(facturar|autofactura\w*|facturacion( electronica| en linea)?|factura( electronica| en linea| aqui| tu ticket)?|genera|facturar aqui)$", 40),
    (r"tengo (un |mi )?ticket|(ticket|boleto|consumo|publico|transeunte|contado|particular)", 12), (r"factur|cfdi", 15), (r"aqui|clic|click|portal|continuar|siguiente|ingresar|entrar|comenzar|iniciar|acceder", 6),
    (r"iniciar sesion|inicia sesion|login|registrat|registrar|crear (una )?cuenta|recuperar|consulta|reimpri|descarg|reenvi|preguntas|faq|ayuda|guia|manual|instructivo|requisito|tutorial|video|cancela|contacto|politica|aviso|privacidad|terminos|refactura|global|proveedor|lealtad|flotilla|credito|bolsa|blog|noticia|facebook|instagram|whatsapp|twitter|play store|app store|carrito|promocion|mapa|soporte", -50))]
RUMBO_URL = [(re.compile(a), b) for a, b in ((r"factur|cfdi|autofact|invoice|bajatu|controlgas|kportal|facturagas|interfactura", 18), (r"/(ticket|transeunte|publico)", 8), (r"login|registro|ayuda|faq|contact|privac|manual|blog|\.pdf|\.docx?|\.jpe?g|\.png|\.zip|sat\.gob|facebook|instagram|twitter|x\.com/|youtu|wa\.me|apple\.com|play\.google|google\.com|adobe|mailto|tel:|cloudflare\.com|linkedin|tiktok", -60))]
QUITA = re.compile(r"^(rechazar( todas?| todo| las cookies)?|solo (las )?necesarias|aceptar( todas?| todo| cookies| las cookies)?|entendido|de acuerdo|estoy de acuerdo|cerrar( \w+)?|close|continuar|ok|x|×)$")
MUERTA = re.compile(r"account (has been )?suspended|modulo no esta disponible|sitio (en mantenimiento|no disponible)|domain (is )?for sale|404 not found|page not found|pagina no encontrada|en construccion")
BLOQUEO = re.compile(r"you have been blocked|access denied|attention required|pardon our interruption|verify you are human|unusual traffic|request unsuccessful|verificacion de seguridad en curso|activity and behavior on this|you are a bot|manten presionado|verificando que (usted|eres|es)|comprobando (si|tu navegador)")


def plano(s):
    s = unicodedata.normalize("NFD", str(s or ""))
    return re.sub(r"\s+", " ", "".join(c for c in s if not unicodedata.combining(c))).strip().lower()


def publica(url):
    """¿Es una dirección de internet de verdad? Nunca se abre algo de la red del propio servidor."""
    try:
        u = urllib.parse.urlsplit(url)
        if u.scheme not in ("http", "https") or not u.hostname or u.username or "." not in u.hostname:
            return False
        ips = {x[4][0] for x in socket.getaddrinfo(u.hostname, u.port or 443, type=socket.SOCK_STREAM)}
        return bool(ips) and all(ipaddress.ip_address(i).is_global for i in ips)
    except (OSError, ValueError):
        return False


def receta_de(tienda, url):
    """Lo especial de esa tienda, si hay; si no, sólo su dirección."""
    t = receta(tienda)
    if t:
        return t
    h = urllib.parse.urlsplit(url or "").hostname
    for x in TIENDAS.values():
        if "url" in x and h and urllib.parse.urlsplit(x["url"]).hostname == h:
            return {**x, "url": url}
    return {"url": url} if url else None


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
  const M = [...document.querySelectorAll('.modal.show,.modal.in,[role=dialog],[role=alertdialog],.swal2-popup,.ui-dialog,mat-dialog-container')].filter(v), S = 'button,input[type=submit],input[type=button],input[type=image],a,area,[role=button],[onclick]', T = M[M.length - 1], zona = T && [...T.querySelectorAll(S)].some(v) ? T : document;
  const hondo = (sel, d) => { const L = [...d.querySelectorAll(sel)]; for (const x of d.querySelectorAll('*')) if (x.shadowRoot) L.push(...hondo(sel, x.shadowRoot)); return L; };
  const B = hondo(S, zona).filter((e) => v(e) || e.tagName === 'AREA').slice(0, 220), ya = new Set(B);
  // Lo que se aprieta sin ser botón: opciones de una lista y cuadros con la manita
  for (const e of zona.querySelectorAll('label,div,span,li,p,img,mat-card')) { if (B.length > 260) break; if (ya.has(e) || e.closest('a,button,[role=button],[onclick]') || !v(e)) continue; const op = e.tagName === 'LABEL' && e.querySelector('input[type=radio]:not(:checked)'), t = (e.innerText || e.alt || '').trim();
    if (op || (t && t.length < 60 && getComputedStyle(e).cursor === 'pointer' && getComputedStyle(e.parentElement).cursor !== 'pointer' && !e.querySelector('input,select,button,a'))) B.push(e); }
  const dice = (e) => { let t = (e.innerText || e.value || e.title || e.alt || e.getAttribute('aria-label') || (e.querySelector('img') || {}).alt || '').trim(); if (/\\n/.test(t) && e.querySelector('.material-icons,mat-icon,[class*=material-symbols]')) t = t.split(/\\n+/).filter((x) => !/^[a-z_]+$/.test(x.trim())).join(' '); t = t.trim(); if (!t && !/^A(REA)?$/.test(e.tagName)) t = ((e.nextElementSibling || {}).innerText || (e.id || e.name || '').replace(/^(btn|boton|button|cmd)/i, '').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ')).trim(); return t.slice(0, 60); };
  return B.map((e) => { e.dataset.mfr = e.dataset.mfr || Math.random().toString(36).slice(2); const im = e.tagName === 'IMG' ? e : e.querySelector('img');
    return { id: e.dataset.mfr, t: dice(e), k: e.id || '', u: /^https?:/.test(e.href || '') ? e.href : '', im: ((im || {}).src || '').split('/').pop().slice(0, 60),
      m: zona !== document, s: e.type === 'submit' ? 1 : 0, nav: !!e.closest('nav,header,footer,[class*=menu i],[class*=footer i]'),
      z: (() => { let x = e.parentElement; for (let i = 0; i < 6 && x; i++, x = x.parentElement) if ([...x.querySelectorAll('input,select')].some((c) => c.value && c.type !== 'hidden' && c.type !== 'checkbox' && c.type !== 'submit' && c.type !== 'button' && v(c))) return i < 5 ? 1 : 0; return 0; })(),
      f: !!e.form && [...e.form.elements].some((x) => /^(text|password|email|tel|number|date|)$/.test(x.type) && v(x)) }; }); }"""
AVISOS = """() => { const v = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  return [...document.querySelectorAll('.modal.show,.modal.in,[role=dialog],[role=alert],[role=alertdialog],.swal2-popup,.toast,.ui-dialog,.ui-messages,.ui-growl,mat-error,mat-dialog-container,[class*=error i],[class*=alert i],[class*=invalid i],[id*=error i],[id*=mensaje i]')].filter(v).map((e) => (e.innerText || '').replace(/\\s+/g, ' ').trim()).filter((t) => t.length > 3 && t.length < 500).slice(0, 8); }"""
ACEPTA = """() => { let n = 0; for (const e of document.querySelectorAll('input[type=checkbox]:not(:checked)')) { if (e.disabled) continue;
  const t = ((e.labels && e.labels[0] && e.labels[0].innerText) || (e.parentElement && e.parentElement.innerText) || '').normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').toLowerCase().slice(0, 300);
  if (/acept|termino|condicion|privacidad|he leido|conforme|correct|autoriz/.test(t + (e.name + e.id).toLowerCase()) && !/promoci|publicid|oferta|noticia|boletin|marketing|recordar|extranjer/.test(t)) { e.click(); if (!e.checked && e.labels && e.labels[0]) e.labels[0].click(); n++; } } return n; }"""
CASILLA = "(s) => { const e = document.querySelector(s); if (e && !e.checked) e.click(); return !!(e && e.checked); }"


class Alto(Exception):
    """Se detiene y se le explica a la persona. estado: ayuda (sin factura) · revisar (pudo salir)."""

    def __init__(self, estado, motivo, detalle=""):
        super().__init__(motivo)
        self.vista = {}  # qué había en la pantalla; sólo lo usa el entrenamiento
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


CON_CLAVE = "() => [...document.querySelectorAll('input[type=password]')].some((e) => e.getBoundingClientRect().width > 0)"
CLARO = {"ticket", "folio", "folioF", "folioV", "idV", "orden", "barras", "tc", "tr", "web", "reserva"}  # con uno basta para saber que es aquí
DATO_TICKET = {"ticket", "folio", "folioF", "folioV", "idV", "orden", "barras", "tc", "tr", "web", "reserva", "estacion", "tienda", "caja", "total", "fecha"}


def en_forma(p, vio, mapa=None):
    """¿Ya es la página donde se escribe el ticket (o el RFC o la estación, que muchas piden primero)?"""
    if re.search(r"historial|consulta|recuperar|reimpr|reenvi", p.url.lower()):
        return False  # ahí se buscan las ya hechas
    if any(x for _, x in en_todos(p, CON_CLAVE)):
        return bool(vio & CLARO)
    if vio & CLARO or len(vio & DATO_TICKET) >= (1 if mapa else 2) or "rfc" in vio:
        return True
    return bool(vio & {"estacion", "tienda"}) and bool(re.search(r"factur|cfdi", plano(p.url + texto(p))))


def apretar(f, id_):
    """El clic normal; si algo lo tapa o el botón no deja de moverse, se aprieta por dentro."""
    try:
        f.locator(f"[data-mfr='{id_}']").click(timeout=4000)
    except Exception:
        f.evaluate("(i) => { const e = document.querySelector(`[data-mfr='${i}']`); e.scrollIntoView({ block: 'center' }); e.click(); }", id_)


def senas(datos):
    """Con qué se reconoce la opción de tu tienda en un menú de marcas o estaciones: su nombre y su número."""
    c = datos.get("campos") or {}
    return ([x for x in re.split(r"[^a-z0-9]+", plano(datos.get("comercio")).replace("'", "")) if len(x) > 3 and x not in ("tienda", "grupo", "restaurante", "servicio", "gasolinera", "estacion", "farmacia", "farmacias")],
            {re.sub(r"\D", "", str(c.get(k) or "")).lstrip("0") for k in ("estacion", "tienda")} - {""})


def rumbo(b, sena=((), ())):
    """Puntos de un botón o enlace: lo que dice, a dónde va y cómo se llama su imagen."""
    t = plano(b["t"])
    cab = next((plano(x) for x in b["t"].split("\n") if len(re.sub(r"\W", "", x)) > 2), t)  # el título del cuadro; lo de abajo es explicación
    n = sum(v for x, v in RUMBO if x.search(cab if v < 0 else cab if x.pattern[0] == "^" else t)) + sum(v for x, v in RUMBO_URL if b["u"] and x.search(b["u"].lower()))
    if not t and re.search(r"factur|cfdi", b["im"].lower()):
        n += 25
    todo = t + " " + b["im"].lower() + " " + b["u"].lower()
    if n > -40 and (any(x in todo.replace("'", "") for x in sena[0]) and not b["nav"] or any(len(x) > 2 and re.search(rf"(?<!\d)0*{x}(?!\d)", todo) for x in sena[1])):
        n += 35
    return n if t or b["u"] else 0


def empuje(b, veces, final, manda=()):
    """Puntos de un botón para avanzar en el formulario. 0 o menos: no se toca."""
    t = plano(b["t"])
    if not t or (FRENA.search(t) and t not in manda and not re.search(r"^(si|acepto|aceptar|confirmar)\b", t)):
        return 0
    n = 50 if t in manda else 0
    if FINAL.search(t):
        n += 30 if final else 14
    elif AVANZA.search(t):
        n += 22
    if not n:
        return 0
    n += 8 * b["z"] + 6 * b["s"] - 14 * b["nav"] + (4 if re.search(r"ticket|compra|boleto|consumo|datos", t) else 0)
    if b["u"] and not b["z"]:
        n -= 10  # un enlace a otra página
    return n - 16 * veces.get(t, 0)


def quitar_avisos(p):
    """Cierra el letrero de cookies o de bienvenida, si tapa la página."""
    for _ in range(2):
        L = [(f, b, plano(b["t"])) for f, x in en_todos(p, BOTONES) for b in x]
        b = next(((f, b) for f, b, t in L if QUITA.match(t) and not b["f"] and (len(L) <= 8 or re.search(r"cookie|acept|entend|acuerdo|^cerrar .", t))), None)
        if not b:
            return
        try:
            b[0].locator(f"[data-mfr='{b[1]['id']}']").click(timeout=3000)
            p.wait_for_timeout(900)
        except Exception:
            return


def vueltas_quietas(p):
    """Espera a que la página termine de dibujarse. True si ya no cambia."""
    a = (len(texto(p)), sum(len(L) for _, L in en_todos(p, BOTONES)))
    p.wait_for_timeout(1700)
    return a[0] > 40 and a == (len(texto(p)), sum(len(L) for _, L in en_todos(p, BOTONES)))


def explorar(p, camino, mira, sena=((), ()), tope=14, segundos=110):
    """Busca la página donde se escribe el ticket. Prueba primero lo aprendido; si no, el camino con más puntos, y si no
    lleva a nada regresa y prueba otro. Sólo mira: aquí no se escribe ningún dato. Devuelve (página, camino) o (página, None).
    Un camino es una lista de pasos: una dirección que se abre o el texto de un botón que se aprieta."""
    raiz, fin, cola, vistas, lejos, dichos = p.url, time.time() + segundos, [], set(), None, {}

    def ir(pasos):
        nonlocal p
        for x in pasos:
            if x.startswith("http"):
                if p.url.split("#")[0] != x.split("#")[0] or p.url != x:
                    if not publica(x) and not raiz.startswith("http://127.0.0.1"):
                        return False
                    p.goto(x, timeout=25000, wait_until="domcontentloaded")
                    p.wait_for_timeout(1800)
                continue
            quitar_avisos(p)
            b = next(((f, b) for f, L in en_todos(p, BOTONES) for b in L if (plano(b["t"])[:60] or "img:" + b["im"].lower()) == x), None)
            if not b:
                return False
            n = len(p.context.pages)
            apretar(b[0], b[1]["id"])
            p.wait_for_timeout(2800)
            if len(p.context.pages) > n:
                p = p.context.pages[-1]
                try:
                    p.wait_for_load_state("domcontentloaded", timeout=20000)
                except Exception:
                    pass
                p.wait_for_timeout(2000)
        return True

    if camino:
        try:
            if ir(camino) and mira(p):
                return p, camino
            p.goto(raiz, timeout=25000, wait_until="domcontentloaded")
            p.wait_for_timeout(2500)
        except Exception:
            pass
    aqui = []
    for vuelta in range(tope):
        for _ in range(3):  # las que tardan en dibujarse
            quitar_avisos(p)
            if mira(p):
                return p, aqui
            if vueltas_quietas(p):
                break
        t = plano(texto(p))
        if BLOQUEO.search(t[:3000]):
            lejos = "bloqueo"
        firma = (p.url, hash(t[:4000]))
        if firma not in vistas and not BLOQUEO.search(t[:3000]) and len(aqui) < 5:
            vistas.add(firma)
            clave = any(x for _, x in en_todos(p, CON_CLAVE))
            yo = urllib.parse.urlsplit(p.url)
            conocidos, nuevos = dichos.get(p.url), set()
            for f, L in en_todos(p, BOTONES):
                for b in L:
                    n, q = rumbo(b, sena), plano(b["t"])[:60] or (b["im"] and "img:" + b["im"].lower())
                    nuevos.add(q)
                    if conocidos and n > 0 and q not in conocidos:
                        n += 25  # apareció al elegir la opción anterior: es lo que sigue
                    if b["f"] and n < 40 or n <= 0 or (b["f"] and clave and n < 60):  # el botón de un formulario se aprieta al llenarlo, no aquí
                        continue
                    if b["u"] and b["u"].split("#")[0] != p.url.split("#")[0]:
                        paso, clave_ = [b["u"]], b["u"].rstrip("/")
                    elif q:
                        paso, clave_ = (aqui or [p.url]) + [q], (p.url, q)
                    else:
                        continue
                    if clave_ in vistas:
                        continue
                    vistas.add(clave_)
                    otro = b["u"] and urllib.parse.urlsplit(b["u"]).hostname != yo.hostname
                    cola.append((n + (3 if n >= 40 else -4) * len(aqui) - 2 * vuelta + (6 if otro and "factur" in b["u"].lower() else 0), -len(cola), paso))
            dichos.setdefault(p.url, set()).update(nuevos)
        if not cola or time.time() > fin:
            break
        cola.sort()
        _, _, aqui = cola.pop()
        try:
            if not ir(aqui):
                aqui = []
        except Exception:
            aqui = []
    if lejos:
        raise Alto("ayuda", lejos)
    return p, None


CASILLAS = """() => Object.fromEntries([...document.querySelectorAll('input:not([type=hidden]):not([type=password]):not([type=checkbox]):not([type=radio]),select,textarea')].filter((e) => e.getBoundingClientRect().width > 0 && (e.id || e.name))
  .map((e) => { const fijo = (s) => s && !/[0-9a-f]{8}|\\d{4}/i.test(s); return [fijo(e.id) ? '#' + CSS.escape(e.id) : fijo(e.name) ? `${e.tagName.toLowerCase()}[name="${CSS.escape(e.name)}"]` : '', e.value]; }).filter((x) => x[0]))"""


def casillas(p):
    return {k: v for _, L in en_todos(p, CASILLAS) for k, v in L.items()}


def aprender_casillas(saber, antes, ahora, datos):
    """Lo que la persona escribió a mano, si es un dato que ya teníamos: esa casilla es de ese dato. Se guarda cuál, no el valor."""
    v = {}
    for k, x in [*(datos.get("campos") or {}).items(), *((k, datos.get(k)) for k in ("rfc", "nombre", "cp", "correo", "total", "reg", "uso"))]:
        if x and len(str(x)) > 2:
            v.setdefault(plano(x), []).append(k)
    for sel, x in ahora.items():
        k = v.get(plano(x))
        if x != antes.get(sel) and k and len(k) == 1:
            saber.setdefault("mapa", {})[sel] = k[0]


def facturar(nav, r, datos, enviar=True, ayudante=None, saber=None):
    """Devuelve {'xml': [...], 'hecha': True}. Si no puede, lanza Alto.
    ayudante(pagina, motivo, listo) le enseña la pantalla a la persona; devuelve 'sigue', 'hecha' o '' (no contestó).
    saber: aquí se anota lo que se aprendió de la página (camino, casillas, botones); nunca los datos."""
    saber = {} if saber is None else saber
    ctx = nav.new_context(locale="es-MX", timezone_id="America/Mexico_City", viewport={"width": 1280, "height": 1000}, accept_downloads=True, ignore_https_errors=False)
    X = []
    est = {"apretado": False, "pudo": False, "ayudas": 0, "camino": None, "textos": set(), "ya": False, "manda": 0}  # apretado: ya se pidió hacerla (no se repite) · pudo: quizá ya salió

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

    def pide(q):
        est["manda"] += q.method != "GET" and q.resource_type in ("document", "xhr", "fetch", "other")

    ctx.on("page", pagina)
    ctx.on("request", pide)
    p = ctx.new_page()

    def alto(motivo, detalle=""):
        e = Alto("revisar" if est["pudo"] else "ayuda", motivo, detalle)
        if not enviar:
            e.vista = vista()
        return e

    def vista():
        return {"url": p.url, "camino": est.get("camino"), "otros": otros(p), "botones": [b["t"] + ("*" if b["f"] else "") for _, L in en_todos(p, BOTONES) for b in L if b["t"]][:40], "texto": plano(texto(p))[:500]}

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

    def ayuda(motivo, detalle=""):
        """La persona sigue desde aquí con sus propias manos. True: ya quedó la factura."""
        if not enviar or not ayudante or est["ayudas"] >= 3 or any(x for _, x in en_todos(p, CON_CLAVE)):
            raise alto(motivo, detalle)
        antes = plano(texto(p))
        if not re.search(r"factur|cfdi|\brfc\b|ticket", antes + p.url.lower()):
            raise alto(motivo, detalle)  # no es una página de facturas: no se enseña
        est["ayudas"] += 1
        previo, botones = casillas(p), []

        def listo(boton=""):
            if boton:
                botones.append(boton)
                return False
            aprender_casillas(saber, previo, casillas(p), datos)
            return bool(X) or bool(HECHA.search(plano(texto(p))) and not HECHA.search(antes))
        x, toco = ayudante(p, motivo, listo)
        est["pudo"] = est["pudo"] or toco
        utiles = [b for b in dict.fromkeys(botones) if not re.search(r"cancel|regres|volver|limpiar|salir|cerrar", b)]
        if x and est["camino"] is None:
            saber["camino"] = [p.url] if p.url != raiz and p.url.startswith("http") else utiles[:4]
        elif x and utiles:
            saber["orden"] = list(dict.fromkeys((r.get("orden") or []) + utiles))[-8:]
        if not x:
            raise alto(motivo, detalle)
        return x == "hecha"

    def otros(p):
        return [o for _, x in en_todos(p, "(a) => {" + JS + "; return llenarFactura(a[0], a[1]).otros; }", [datos, r.get("mapa", {})]) for o in x][:12]

    def llenar():
        puestos, faltan, captcha = set(), set(), False
        for _ in range(4):  # hay páginas que abren más campos al llenar los primeros
            faltan, n = set(), len(puestos)
            for f, x in en_todos(p, "(a) => {" + JS + "; return llenarFactura(a[0], a[1]); }", [datos, r.get("mapa", {})]):
                captcha = captcha or x["captcha"]
                puestos |= set(x["puestos"])
                faltan |= set(x["faltan"])
            p.wait_for_timeout(1200)
            if len(puestos) == n:
                break
        return puestos, faltan, captcha

    try:
        if not r.get("local") and not publica(r["url"]):
            raise alto("direccion")
        q = None
        if r["url"].startswith("http://") and not r.get("local"):  # si también atiende cifrada, mejor por ahí; en otra pestaña, para no estropear la normal
            t = ctx.new_page()
            try:
                q = t.goto("https" + r["url"][4:], timeout=12000, wait_until="domcontentloaded")
                q = q if q and q.status < 400 and re.search(r"factur|cfdi", plano(texto(t))) else None
            except Exception:
                q = None
            if q:
                p, t = t, p
            t.close()
        try:
            q = q or p.goto(r["url"], timeout=45000, wait_until="domcontentloaded")
        except Exception:
            raise alto("caida")
        p.wait_for_timeout(4000)
        if (q and q.status in (401, 403, 429, 499)) or BLOQUEO.search(plano(texto(p))[:3000]):
            raise alto("bloqueo")
        if q and q.status >= 400 and not (q.status == 404 and re.search(r"factur|cfdi", plano(texto(p)))):  # algunas contestan 404 y sí abren
            raise alto("caida")
        for a in r.get("abre", []):
            try:
                p.get_by_text(a, exact=True).first.click(timeout=4000)
                p.wait_for_timeout(2500)
            except Exception:
                pass
        # Llegar a donde se escriben los datos del ticket
        raiz = p.url
        ver = {**datos, "ver": 1}

        def mira(q):
            L = [x for _, x in en_todos(q, "(a) => {" + JS + "; return llenarFactura(a[0], a[1]); }", [ver, r.get("mapa", {})])]
            return en_forma(q, {k for x in L for k in x["puestos"]}, r.get("mapa"))
        p, camino = explorar(p, r.get("camino"), mira, senas(datos))
        if camino is not None:
            puestos, faltan, captcha = llenar()
            est["camino"] = saber["camino"] = camino
        else:
            t = plano(texto(p))
            if any(x for _, x in en_todos(p, CON_CLAVE)):
                raise alto("cuenta")
            if MUERTA.search(t) or len(t) < 15:
                raise alto("caida")
            if re.search(r"inici(o|ar|a) (de )?sesion|registrarse|crear cuenta", t) and not re.search(r"sin (registr|cuenta)|invitado", t):
                raise alto("cuenta")
            captcha = any(x["captcha"] for _, x in en_todos(p, "(a) => {" + JS + "; return llenarFactura(a, {}); }", ver))
            if not enviar:
                raise alto("captcha" if captcha else "cambio")
            if p.url != raiz:
                p.goto(raiz, timeout=25000, wait_until="domcontentloaded")
            if ayuda("captcha" if captcha else "cambio"):
                return falta_xml()
            puestos, faltan, captcha = llenar()
        if not enviar:
            return {"hecha": False, "puestos": sorted(puestos), "faltan": sorted(faltan), "captcha": captcha, **vista()}
        usados, todos, resuelto, quieta, veces, corrige = set(), set(puestos), set(), 0, {}, 0
        fin = time.time() + 600
        for _ in range(PASOS):
            if time.time() > fin:
                break
            puestos, faltan, captcha = llenar()
            todos |= puestos
            listas(p, datos)
            for x in r.get("acepta", []):
                en_todos(p, CASILLA, x)
            en_todos(p, ACEPTA)
            p.wait_for_timeout(600)
            antes = plano(texto(p))
            firma = (p.url, hash(antes))
            if est["pudo"] and not est["ya"] and HECHA.search(antes) and not any(MALO.search(plano(a)) for _, L in en_todos(p, AVISOS) for a in L):
                return falta_xml()  # terminó de salir mientras se miraba otra cosa
            reto = (p.url.split("#")[0], frozenset(puestos | faltan))
            if captcha and reto not in resuelto and not any(b["m"] for _, L in en_todos(p, BOTONES) for b in L):
                resuelto.add(reto)
                if ayuda("captcha"):
                    return falta_xml()
                continue
            manda = [plano(o) for o in r.get("orden", [])]
            final = len({"rfc", "nombre", "nombres", "cp", "reg", "uso"} & todos) >= 3  # con tus datos fiscales puestos, ya puede salir
            C = []
            for f, L in en_todos(p, BOTONES):
                for b in L:
                    t = plano(b["t"])
                    if (t, firma) in usados or (final and not b["m"] and (t in est["textos"] or (est["apretado"] and FINAL.search(t)))):
                        continue
                    n = empuje(b, veces, final, manda)
                    if n > 0:
                        C.append((n, -len(C), f, b, t))
            C.sort(key=lambda x: (x[0], x[1]))
            if not C and not est["apretado"] and ("enter", firma) not in usados:  # hay buscadores sin botón
                usados.add(("enter", firma))
                try:
                    p.keyboard.press("Enter")
                    p.wait_for_timeout(3500)
                except Exception:
                    pass
                if plano(texto(p)) != antes:
                    continue
            if not C or (final and FINAL.search(C[-1][4]) and faltan):
                if ayuda("falta" if C else "atorado", next(iter(sorted(faltan)), "")):
                    return falta_xml()
                usados.clear()
                veces.clear()
                continue
            _, _, f, b, t = C[-1]
            usados.add((t, firma))
            veces[t] = veces.get(t, 0) + 1
            if final:
                if not est["pudo"]:
                    est["ya"] = bool(HECHA.search(antes))
                est["textos"].add(t)
                est["apretado"] = est["apretado"] or bool(FINAL.search(t))
                est["pudo"] = True
            nx, n, mando = len(X), len(ctx.pages), est["manda"]
            baja = {b["id"] for _, L in en_todos(p, BOTONES) for b in L if BAJA_XML.search(plano(b["t"]))}
            try:
                apretar(f, b["id"])
            except Exception:
                continue
            for _ in range(25 if final else 10):
                p.wait_for_timeout(1000)
                if len(ctx.pages) > n:
                    p = ctx.pages[-1]
                    p.wait_for_timeout(2500)
                if len(X) > nx:
                    p.wait_for_timeout(1200)
                    break
                if plano(texto(p)) != antes:
                    p.wait_for_timeout(1200)
                    break
            if final and not X:  # puede seguir trabajando: no se toca nada hasta que termine
                try:
                    p.wait_for_load_state("networkidle", timeout=12000)
                except Exception:
                    pass
                p.wait_for_timeout(500)
            ahora = plano(texto(p))
            nuevos = [a for _, L in en_todos(p, AVISOS) for a in L if plano(a) not in antes]
            if not nuevos and ahora == antes and est["manda"] == mando:  # repitió el mismo aviso y no mandó nada a la tienda: no la hizo
                nuevos = [a for _, L in en_todos(p, AVISOS) for a in L if FALTA.search(plano(a))]
            aviso = " ".join(nuevos)
            pa = plano(aviso)
            sale_xml = any(BAJA_XML.search(plano(b["t"])) and b["id"] not in baja for _, L in en_todos(p, BOTONES) for b in L)
            hecha = est["pudo"] and ((HECHA.search(ahora) and not est["ya"]) or sale_xml)
            if X or (hecha and not MALO.search(pa)):
                return falta_xml()
            if hecha:
                raise Alto("revisar", "rechazo", limpio(aviso, datos))
            if YA_HECHA.search(pa) or (YA_HECHA.search(ahora) and not YA_HECHA.search(antes)):
                raise Alto("ayuda", "yafacturada", limpio(aviso, datos))
            if BLOQUEO.search(ahora[:3000]):
                raise alto("bloqueo")
            if aviso and re.search(r"captcha|codigo de (seguridad|verificacion|la imagen)|no (eres|soy) un robot", pa):
                est.update(apretado=False, pudo=False, textos=set())  # la página dijo que no la hizo: falta el captcha
                if ayuda("captcha"):
                    return falta_xml()
                usados.clear()
                veces.clear()
                continue
            if aviso and FALTA.search(pa) and corrige < 2:
                corrige += 1  # dijo qué falta y no la hizo: se vuelve a llenar y se intenta otra vez
                est.update(apretado=False, pudo=False, textos=set())
                usados.clear()
                veces.clear()
                continue
            if aviso and FALTA.search(pa) and not MALO.search(pa):  # no supo qué falta: que lo vea la persona
                est.update(apretado=False, pudo=False, textos=set())
                if ayuda("falta", limpio(aviso, datos)):
                    return falta_xml()
                usados.clear()
                veces.clear()
                continue
            if aviso and (MALO.search(pa) or FALTA.search(pa)):
                # Un aviso claro de error significa que no la hizo.
                raise Alto("ayuda", "rechazo", limpio(next((a for a in nuevos if MALO.search(plano(a)) or FALTA.search(plano(a))), aviso), datos))
            quieta = quieta + 1 if ahora == antes else 0
            if quieta >= 2:
                if ayuda("atorado", limpio(aviso, datos)):
                    return falta_xml()
                usados.clear()
                veces.clear()
                quieta = 0
        raise alto("atorado")
    except Alto:
        raise
    except Exception as e:
        print("  fallo interno:", type(e).__name__, str(e).split("\n")[0][:90] if not enviar else "", file=sys.stderr, flush=True)
        raise alto("fallo")
    finally:
        ctx.close()


def mostrar(id_, p, motivo, listo, mirar=None):
    """La pantalla en vivo: manda la imagen cuando cambia y repite en la página lo que la persona toca o escribe."""
    mirar = mirar or (lambda **k: llamar("mirar", id=id_, **k))
    p.set_viewport_size({"width": 460, "height": 820})
    p.wait_for_timeout(800)
    en_todos(p, """() => { const e = document.querySelector('iframe[src*="recaptcha"][src*="anchor"],iframe[src*="hcaptcha"],iframe[src*="challenges.cloudflare"],[id*="aptcha" i],img[src*="aptcha" i]'); if (e) e.scrollIntoView({ block: 'center' }); }""")
    fin, tocado, ult, toco = time.time() + AYUDA_S, time.time(), "", False
    while time.time() < fin and time.time() - tocado < QUIETO_S:
        img = p.screenshot(type="jpeg", quality=55)
        h = hashlib.sha1(img).hexdigest()
        try:
            x = mirar(motivo=motivo, **({"img": base64.b64encode(img).decode(), "w": 460, "h": 820} if h != ult else {}))
            ult = h
        except Exception as e:
            print("  pantalla:", type(e).__name__, flush=True)
            p.wait_for_timeout(2000)
            continue
        for t in x.get("toques") or []:
            tocado = time.time()
            k = t.get("t")
            if k == "sigue":
                listo()
                try:
                    llamar("sigo", id=id_)
                except Exception:
                    pass
                return "sigue", toco
            if k == "deja":
                return "", toco
            try:
                if k == "toca":
                    listo(plano(p.evaluate("([x, y]) => { const e = document.elementFromPoint(x, y), b = e && e.closest('button,a,[role=button],input[type=submit],input[type=button]'); return b ? (b.innerText || b.value || '').trim().slice(0, 60) : ''; }", [float(t["x"]), float(t["y"])])))
                    p.mouse.click(max(0, min(459, float(t["x"]))), max(0, min(819, float(t["y"]))))
                    toco = True
                elif k == "mueve":
                    p.mouse.move(230, 410)
                    p.mouse.wheel(max(-900, min(900, float(t.get("x") or 0))), max(-900, min(900, float(t.get("y") or 0))))
                elif k == "escribe":
                    p.keyboard.type(str(t.get("v") or "")[:120])
                elif k == "borra":
                    p.keyboard.press("Control+A")
                    p.keyboard.press("Backspace")
            except Exception:
                pass
        if any(v for _, v in en_todos(p, CON_CLAVE)):
            return "", toco  # nunca se pide una contraseña por aquí
        if toco and listo():
            return "hecha", toco
        p.wait_for_timeout(700 if x.get("toques") else 1300)
    return "", toco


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


def sitio(url):
    """La clave de la memoria: el dominio y la ruta, porque muchas tiendas comparten dominio."""
    u = urllib.parse.urlsplit(url)
    return re.sub(r"[^a-z0-9.-]+", ".", re.sub(r"^www\d?\.", "", (u.hostname or "").lower()) + u.path.lower()).strip(".")[:120]


NEUTRO = {"rechazo", "falta", "yafacturada", "captcha", "caida", "direccion"}  # no dicen nada de si el camino sirve


def recordar(r):
    """Junta lo que ya se sabe de la página con lo especial de tiendas.json."""
    try:
        m = llamar("memoria", sitio=sitio(r["url"])).get("memoria") or {}
    except Exception:
        return r
    return {**r, "camino": m.get("camino") or r.get("camino"), "mapa": {**(m.get("mapa") or {}), **r.get("mapa", {})}, "orden": list(dict.fromkeys(r.get("orden", []) + (m.get("orden") or [])))}


def aprender(r, saber, res):
    m = res.get("motivo")
    ok = True if res["estado"] == "lista" else None if m in NEUTRO else False
    if ok is None and not saber:
        return
    try:
        llamar("aprende", sitio=sitio(r["url"]), ok=ok, motivo=m, **({k: saber[k] for k in ("camino", "mapa", "orden") if saber.get(k)} if ok is not False else {}))
    except Exception as e:
        print("  no pude guardar lo aprendido:", type(e).__name__, flush=True)


def atender(t):
    from playwright.sync_api import sync_playwright
    r = receta_de(t.get("tienda"), t.get("url"))
    if not r:
        return entregar(t["id"], {"estado": "ayuda", "motivo": "tienda"})
    r, saber = recordar(r), {}
    try:
        with sync_playwright() as pw:
            nav = pw.chromium.launch(channel=os.environ.get("ROBOT_NAVEGADOR") or None)
            try:
                x = facturar(nav, r, t["datos"], ayudante=lambda p, motivo, listo: mostrar(t["id"], p, motivo, listo), saber=saber)
                res = {"estado": "lista", "xml": x["xml"]}
            finally:
                nav.close()
    except Alto as e:
        res = {"estado": e.estado, "motivo": e.motivo, "detalle": e.detalle}
    except Exception as e:
        print("  fallo:", type(e).__name__, flush=True)
        res = {"estado": "revisar", "motivo": "fallo"}
    print(time.strftime("%F %T"), t.get("tienda") or "otra", res["estado"], res.get("motivo", ""), "xml" if res.get("xml") else "", flush=True)
    entregar(t["id"], res)
    aprender(r, saber, res)


def cuidar(t):
    """Cada pedido en su propio proceso: si la página cuelga al navegador, los demás siguen y la persona se entera."""
    x = multiprocessing.Process(target=atender, args=(t,))
    x.start()
    x.join(TOPE_S)
    if x.is_alive() or x.exitcode:
        x.kill()
        print(time.strftime("%F %T"), "colgado", flush=True)
        entregar(t["id"], {"estado": "revisar", "motivo": "fallo"})  # si ya se había entregado, no cambia nada


def turno(una=False):
    while True:
        try:
            t = llamar("tomar").get("pedido")
        except Exception as e:
            print("sin conexión:", type(e).__name__, flush=True)
            t = None
        if t:
            cuidar(t)
            continue
        if una:
            return
        time.sleep(ESPERA)


def main():
    if "--una" in sys.argv:
        return turno(True)
    L = [multiprocessing.Process(target=turno) for _ in range(MANOS)]
    for i, x in enumerate(L):
        x.start()
        time.sleep(ESPERA / MANOS)  # escalonados: alguien pregunta cada 10 segundos
    while all(x.is_alive() for x in L):
        time.sleep(5)
    for x in L:
        x.terminate()
    sys.exit(1)  # systemd lo vuelve a levantar completo


if __name__ == "__main__":
    main()
