"""
Lector general: entiende un aviso de Santander SIN depender de su diseño.

Los patrones de parser.py describen cada formato palabra por palabra; si el banco lo cambia,
dejan de servir. Aquí se busca lo que cualquier aviso tiene que decir: qué pasó, cuánto,
cuándo, dónde y con qué tarjeta. Si algo no queda claro, el movimiento se guarda igual pero
marcado para confirmar (extra.revisar); nunca se pierde ni se da por bueno un monto dudoso.

Los patrones con nombre _G_… se copian a TypeScript con supabase/generar_ts.py.
"""

import re
from datetime import date

# Asuntos que Santander ha usado en avisos de dinero. Sólo sirven para bajar el historial viejo:
# lo nuevo se revisa TODO, tenga el asunto que tenga.
ASUNTOS = [
    "Pago/Compra", "Tu compra ha sido registrada", "Autorización por encima del límite",
    "Confirmación de transferencia", "Has recibido un depósito", "RETIRO SIN TARJETA EN ATM",
    "Notificación Transferencia", "Notificacion por cargo exitoso", "retiro de efectivo", "Pago de Impuestos",
    "Pago de servicio", "acaba de generar Unique Points", "Notificacion de cargos a su tarjeta",
]


def asunto_conocido(asunto: str) -> bool:
    a = asunto.lower()
    return any(x.lower() in a for x in ASUNTOS)

# Remitentes que sólo mandan avisos de operación, y dominio real del banco
_G_OPERATIVO = re.compile(r"@(?:operaciones|notificaciones)\.santander\.com(?:\.mx)?(?![a-z0-9_.-])", re.I)
_G_BANCO = re.compile(r"@(?:[a-z0-9-]+\.)*santander\.com(?:\.mx)?(?![a-z0-9_.-])", re.I)

# Avisos que hablan de dinero pero no lo movieron
_G_NO = re.compile(
    r"no se pudo|no pudo|fallid[oa]|rechazad[oa]|declinad[oa]|no fue posible|no fue autorizad|referencia de retiro|cancelaci[oó]n de|"
    r"monto autorizado|para pagar su tarjeta|tarjeta de cr[eé]dito propias|pago vencido|l[ií]mite para las operaciones|dar de (?:alta|baja)|alta de cuenta",
    re.I)
# Algo ya ocurrió
_G_PASO = re.compile(
    r"se (?:ha )?(?:realiz|autoriz|registr|efectu|carg|cobr|retir|proces)(?:[oó]|ado)|realizaste|compraste|pagaste|transferiste|retiraste|enviaste|"
    r"recibiste|autorizamos|recibimos su solicitud para realizar|hiciste|usaste|esta compra|total pagado|te deposit|"
    r"(?:compra|cargo|pago|retiro|transferencia|abono|dep[oó]sito|operaci[oó]n)\s+(?:realizad|registrad|autorizad|exitos|aprobad|recibid|por\s*\$)",
    re.I)

_G_MONTO = re.compile(r"(?:\$[\s$]*|(?<![\d,.$])(?=[\d,]+\.\d{2}\s*(?:MXN|MXP|pesos|M\.N\.))|(?:monto|importe|cantidad|total)(?:\s+(?:de|del|la|tu|operaci[oó]n|compra|cargo|pago|pagado|cargado))*\s*:?\s*(?=[\d,]+\.\d{2}(?!\d)))([\d,]+(?:\.\d{1,2})?)", re.I)
# Lo que va pegado DESPUÉS del número y delata que no es lo que pagaste
_G_NO_DER = re.compile(
    r"^\s*(?:MXN|MXP|M\.?N\.?|pesos)?\s*(?:MXN)?\s*(?:de|en|como)\s+(?:tu\s+)?(?:cash ?back|bonificaci|descuento|recompensa|regalo|puntos|unique|saldo|l[ií]mite|comisi)", re.I)
# Lo que va pegado ANTES
_G_NO_IZQ = re.compile(
    r"(?:hasta|m[aá]xim[oa]|m[ií]nim[oa]|l[ií]mite|saldo|disponible|comisi[oó]n|iva|anualidad|bonificaci[oó]n|recompensa|ganar[aá]s|ganaste|puntos|mensualidad)"
    r"[^$.:]{0,22}:?\s*$|cash ?back\s*(?:de|por|:|es)*\s*$", re.I)
_G_SI_IZQ = re.compile(
    r"(?:monto|importe|cantidad|total|valor)(?:\s+(?:de|del|la|tu|su|compra|cargo|operaci[oó]n|pago|total|pagado|cargado))*\s*:?\s*$"
    r"|(?:compra|cargo|abono|retiro|pago|transferencia)\s+por\s*$", re.I)

_G_FECHA = re.compile(r"(\d{1,2})\s?[/.-]\s?(\d{1,2}|[a-z]{3,10})\.?\s?[/.-]\s?(\d{4}|\d{2})(?!\d)", re.I)
_G_FECHA_ISO = re.compile(r"(20\d{2})-(\d{2})-(\d{2})")
_G_FECHA_TXT = re.compile(r"(\d{1,2}) (?:de )?([a-z]{3,10}|\d{2})\.?,? (?:de |del )?(20\d{2})", re.I)
_G_HORA = re.compile(r"(\d{1,2}):(\d{2})(?::\d{2})?\s*([ap]\.?\s?m)?", re.I)

_G_TJ = re.compile(r"(?:terminaci[oó]n|termina(?:da)? en|(?:cuenta|tarjeta)(?: santander)?)\s*:?\s*[*•xX.\s-]*(\d{3,4})(?!\d|[/:.,]\d)|[*•]{2,}\s?(\d{3,4})(?!\d)", re.I)
_G_COM = re.compile(
    r"(?:comercio|establecimiento|tienda|negocio|lugar|domiciliaci[oó]n del servicio)\s*:?\s+(.{2,60}?)\s*"
    r"(?=,\s|(?<=[^\s.]{3})\.\s|\s(?:el (?=\d)|(?:con|por|fecha|monto|importe|hora|tarjeta|terminaci[oó]n|referencia|folio|cada|a las|detalle|autorizaci[oó]n|cuenta|d[ií]a|folio)[\s:])|\$|$)", re.I)
_G_COM2 = re.compile(r"(?:compra|cargo|pago|consumo)(?:\s+por\s+\$?[\s$]*[\d,.]+\s*(?:MXN|MXP|pesos|M\.N\.)?)?\s+(?:en|a)\s+(?!meses|tu |su |el comercio)(.{2,60}?)\s*(?=,\s|(?<=[^\s.]{3})\.\s|\s(?:el (?=\d)|(?:con|por|fecha|monto|importe)[\s:])|\$|$)", re.I)
_G_COM3 = re.compile(r"^\s*(?:MXN|MXP|M\.N\.|pesos)?\s*([^$]{3,45}?)\s*$", re.I)
_G_BANCO_DEST = re.compile(r"^\s*(?:en|de|del banco|banco:?)\s+\(?([^$.,)]{2,30}?)\)?\s*(?=\.|,|por|detalle|importe|monto|$)", re.I)
_G_BANCO_ORI = re.compile(r"(?:banco (?:emisor|origen|ordenante)|ordenante|remitente)\s*:?\s+(.{2,30}?)\s+(?=cuenta|clave|concepto|referencia|banco|fecha)", re.I)
_G_CTA_ORI = re.compile(r"cuenta (?:origen|ordenante|emisora)\s*:?\s*[*•]*\d*?(\d{4})(?!\d)", re.I)
_G_ABONO = re.compile(r"recibiste|abono|te (?:deposit|transfiri)|dep[oó]sito", re.I)
_G_RETIRO = re.compile(r"retiro|retiraste", re.I)
_G_TRANSF = re.compile(r"transferencia|transferiste|spei|enviaste", re.I)
_G_COMPRA = re.compile(r"compra|cargo|cobro|consumo|domiciliaci", re.I)

_MES3 = {"ene": 1, "feb": 2, "mar": 3, "abr": 4, "may": 5, "jun": 6, "jul": 7, "ago": 8, "sep": 9, "set": 9, "oct": 10, "nov": 11, "dic": 12}


def montos(t: str) -> tuple[list[float], list[float], list[float]]:
    """(todos, los que pueden ser lo pagado, los que dicen «monto/importe/compra por») en orden de aparición."""
    todos, posibles, claros = [], [], []
    for m in _G_MONTO.finditer(t):
        try:
            v = round(float(m.group(1).replace(",", "")), 2)
        except ValueError:
            continue
        if v <= 0:
            continue
        if v not in todos:
            todos.append(v)
        izq, der = re.sub(r"[$\s]+$", "", t[max(0, m.start(1) - 60):m.start(1)]), t[m.end():m.end() + 45]
        if _G_NO_DER.search(der) or _G_NO_IZQ.search(izq):
            continue
        if v not in posibles:
            posibles.append(v)
        if _G_SI_IZQ.search(izq) and v not in claros:
            claros.append(v)
    return todos, posibles, claros


def _dia(d: str, m: str, a: str) -> date | None:
    try:
        mes = int(m) if m.isdigit() else _MES3[m[:3].lower()]
        return date(int(a) + (2000 if len(a) == 2 else 0), mes, int(d))
    except (ValueError, KeyError):
        return None


def fecha_hora(t: str, llegada: str = "") -> tuple[str, str, bool]:
    """(fecha, hora, ¿la fecha viene en el correo?). Sólo vale una fecha cercana a la llegada."""
    cand: list[tuple[int, int, date]] = []
    for rx, orden in ((_G_FECHA, (1, 2, 3)), (_G_FECHA_ISO, (3, 2, 1)), (_G_FECHA_TXT, (1, 2, 3))):
        for m in rx.finditer(t):
            d = _dia(*(m.group(i) for i in orden))
            if d:
                cand.append((m.start(), m.end(), d))
    cand.sort(key=lambda x: x[0])
    if llegada:
        ref = date.fromisoformat(llegada[:10])
        cand = [c for c in cand if -1 <= (ref - c[2]).days <= 12]
    if not cand:
        return llegada[:10], "", False
    # si la misma fecha sale varias veces, la que trae la hora al lado
    for _, fin, d in cand:
        h = _G_HORA.search(t[fin:fin + 32])
        if h and d == cand[-1][2] and int(h.group(1)) < 24:
            hh = int(h.group(1))
            if h.group(3) and h.group(3)[0].lower() == "p" and hh < 12:
                hh += 12
            return d.isoformat(), f"{hh:02d}:{h.group(2)}", True
    return cand[-1][2].isoformat(), "", True


def es_aviso(de: str, asunto_conocido: bool, asunto: str, t: str) -> bool:
    """¿Es un aviso de operación del banco (y no publicidad ni alguien que se hace pasar por él)?"""
    if de and not _G_BANCO.search(de):
        return False
    if _G_NO.search(asunto) or _G_NO.search(t[:900]):
        return False
    if asunto_conocido or _G_OPERATIVO.search(de):
        return True
    return bool(_G_PASO.search(t[:900]) and _G_TJ.search(t[:1500]) and montos(t[:1500])[2])


def sin_entender(de: str, asunto: str, t: str) -> bool:
    """Un aviso que sí es de dinero pero del que no se pudo sacar el monto: se avisa en la app."""
    return asunto_conocido(asunto) and es_aviso(de, True, asunto, t)


def leer(t: str, asunto: str = "", llegada: str = "") -> dict | None:
    """Datos del movimiento o None si el correo no trae ningún monto que se haya podido mover."""
    todos, posibles, claros = montos(t)
    if not posibles:
        return None
    duda = []
    if len(claros) == 1:
        m = claros[0]
    elif len(posibles) == 1:
        m = posibles[0]
    else:
        m = max(claros or posibles)
        duda.append("monto")
    paso = _G_PASO.search(t)
    if not paso:
        duda.append("tipo")
    ini = paso.start() if paso else 0
    trozo = asunto + " . " + t[ini:ini + 260]
    if _G_COMPRA.search(trozo):
        tipo = "compra"
    elif _G_ABONO.search(trozo):
        tipo = "deposito"
    elif _G_RETIRO.search(trozo):
        tipo = "retiro"
    elif _G_TRANSF.search(trozo):
        tipo = "transferencia"
    else:
        tipo = "compra"
    f, h, hay = fecha_hora(t, llegada)
    if not f:
        return None
    if not h and f == llegada[:10]:
        h = llegada[11:16]
    if not hay and "unique points" not in asunto.lower():
        duda.append("fecha")

    tjs = [(x.group(1) or x.group(2), x.end()) for x in _G_TJ.finditer(t)]
    tj = tjs[0][0] if tjs else ""
    c = ""
    if tipo == "retiro":
        c = "RETIRO EN CAJERO"
    elif tipo == "transferencia":
        dest = next(((n, fin) for n, fin in tjs[1:] if n != tj), None)
        banco = _G_BANCO_DEST.search(t[dest[1]:dest[1] + 45]) if dest else None
        c = f"{(banco.group(1).strip().upper() if banco else 'CUENTA')} ·{dest[0]}" if dest else ""
    elif tipo == "deposito":
        b, o = _G_BANCO_ORI.search(t), _G_CTA_ORI.search(t)
        c = (b.group(1).strip().upper() if b else "DEPÓSITO") + (f" ·{o.group(1)}" if o else "")
    else:
        k = _G_COM.search(t) or _G_COM2.search(t)
        if k:
            c = k.group(1)
        else:  # «$1,632.30 MXN COSTCO QUERETARO 02/11/2025»: entre el monto y la fecha
            for x in _G_MONTO.finditer(t):
                if round(float(x.group(1).replace(",", "") or 0), 2) != m:
                    continue
                d = _G_FECHA.search(t, x.end())
                k = _G_COM3.search(t[x.end():d.start()]) if d else None
                if k:
                    c = k.group(1)
                    break
    c = re.sub(r"^M\.N\.\s+", "", re.sub(r"\s+", " ", c).strip(" .,:;").upper())[:60]
    if not c:
        c = {"transferencia": "CUENTA", "compra": "COMERCIO SIN NOMBRE"}.get(tipo, "")
        duda.append("comercio")
    extra: dict = {}
    if duda:
        extra = {"revisar": ",".join(duda), "montos": "|".join(f"{v:.2f}" for v in todos[:6]), "texto": t[max(0, ini - 40):ini + 420]}
    return {"f": f, "h": h, "m": m, "tipo": tipo, "c": c, "tj": tj[-4:], "extra": extra}
