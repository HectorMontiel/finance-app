"""
Lee los correos de Santander México y devuelve un movimiento por correo.

Tipos que entiende (asunto → tipo):
  «Pago/Compra con Tarjeta Santander»        → compra   (con hora, formato A)
  «Tu compra ha sido registrada» (cashback)  → compra   (con hora, formato C; duplica a A)
  «Autorización por encima del límite»       → compra   (sin hora, formato B; duplica a A)
  «Confirmación de transferencia»            → transferencia (sale de tu cuenta)
  «Has recibido un depósito»                 → deposito (entra a tu cuenta)
  «NOTIFICACION DE RETIRO SIN TARJETA EN ATM»→ retiro   (efectivo)

«Pago de tarjeta de crédito propias» no trae monto y es un movimiento entre tus
cuentas: no se cuenta.
"""

import html
import re
from dataclasses import dataclass, field, asdict

from ingesta import general
from ingesta.categorias import categorizar

_MONTO = r"\$[\s$]*([\d,]+(?:\.\d{1,2})?)"
_MES = {"ene": 1, "feb": 2, "mar": 3, "abr": 4, "may": 5, "jun": 6, "jul": 7, "ago": 8, "sep": 9, "set": 9, "oct": 10, "nov": 11, "dic": 12}


def _monto(s: str) -> float:
    return round(float(s.replace(",", "")), 2)


def _fecha(dmy: str) -> str:
    """12/05/2026, 12/05/26 o 12/May/2026 → 2026-05-12."""
    d, m, y = dmy.split("/")
    if not m.isdigit():
        m = str(_MES[m[:3].lower()])
    if len(y) == 2:
        y = "20" + y
    return f"{y}-{int(m):02d}-{int(d):02d}"


def a_texto(raw: str) -> str:
    raw = re.sub(r"<(style|script)[^>]*>.*?</\1>", " ", raw, flags=re.S | re.I)
    raw = re.sub(r"<br\s*/?>|</p>|</div>|</td>|</tr>", " ", raw, flags=re.I)
    raw = re.sub(r"<[^>]+>", " ", raw)
    raw = html.unescape(raw).replace("\xa0", " ")
    return re.sub(r"\s+", " ", raw).strip()


@dataclass
class Movimiento:
    id: str            # id del correo de Gmail
    f: str             # fecha YYYY-MM-DD
    m: float           # monto en pesos (siempre positivo)
    tipo: str          # compra | transferencia | deposito | retiro
    c: str             # comercio / destino / origen
    h: str = ""        # hora HH:MM si el correo la trae
    tj: str = ""       # terminación de tarjeta o cuenta
    cat: str = ""      # categoría automática
    fmt: str = ""      # A, B, C… (para quitar duplicados)
    extra: dict = field(default_factory=dict)

    def a_dict(self) -> dict:
        d = asdict(self)
        return {k: v for k, v in d.items() if v not in ("", {}, None)}


# ── Compras ───────────────────────────────────────────────────────────────── #
_A = re.compile(
    r"compra en el comercio\s+(?P<c>.+?)\s+con (?:tu|la) tarjeta(?: de \w+)?\s+terminaci[oó]n\s*\**\s*(?P<tj>\d{3,4})"
    r".{0,40}?monto de\s*" + _MONTO + r"\s*(?P<mon>MXN|USD|EUR|MXP)?"
    r".{0,20}?El\s+(?P<f>\d{2}/\d{2}/\d{4})(?:\s+a las\s+(?P<h>\d{1,2}:\d{2}))?",
    re.I,
)
_C = re.compile(
    r"terminaci[oó]n:?\s*\**\s*(?P<tj>\d{3,4})\b[^$]{0,80}?Monto:\s*" + _MONTO + r"\s*(?P<mon>MXN|USD|EUR)?"
    r"\s*Comercio:\s*(?P<c>.+?)\s+Fecha y hora:\s*(?P<f>\d{2}/\d{2}/\d{4}),?\s+(?P<h>\d{1,2}:\d{2})",
    re.I,
)
# Formato C viejo (2025): «ganarás $16.32 MXN de cashback en tu Cuenta Santander 7531 $1,632.30 MXN
# COSTCO QUERETARO 02/11/2025 11:41:08 hrs». Es una compra, no un abono.
_C2 = re.compile(
    r"cashback en tu Cuenta Santander\s*(?P<tj>\d{3,4})\s*" + _MONTO + r"\s*(?P<mon>MXN|USD|EUR)?"
    r"\s*(?P<c>.+?)\s+(?P<f>\d{2}/\d{2}/\d{4})\s+(?P<h>\d{1,2}:\d{2})",
    re.I,
)
# Formato C de nómina (2024): «compra con tu tarjeta de débito terminación 4521 por $4,700.00 MXN en el
# comercio RAKATA QUERETARO, el 23 de 06 del 2024 a las 03:27:26 hrs»
_C3 = re.compile(
    r"compra con tu tarjeta de \w+ terminaci[oó]n:?\s*\**\s*(?P<tj>\d{3,4})\s+por\s*" + _MONTO
    + r"\s*(?P<mon>MXN|M\.N\.|USD|EUR)?\s+en el comercio\s+(?P<c>.+?),?\s+el\s+(?P<d>\d{1,2}) de (?P<mes>\d{1,2}) del (?P<a>\d{4})"
    r"(?:\s+a las\s+(?P<h>\d{1,2}:\d{2}))?",
    re.I,
)
_B = re.compile(
    r"compra por\s*" + _MONTO + r".{0,80}?terminaci[oó]n\s*\**\s*(?P<tj>\d{3,4})"
    r".*?Establecimiento:\s*(?P<c>.+?)\.\s*Fecha:\s*(?P<f>\d{2}/\d{2}/\d{4})",
    re.I,
)

# ── Transferencias, depósitos y retiros ───────────────────────────────────── #
_TRANSF = re.compile(
    r"transferencia de tu cuenta terminaci[oó]n\s*\**\s*(?P<origen>\d+)\s+a la cuenta terminaci[oó]n\s*\**\s*(?P<dest>\d+)"
    r"(?:\s+en\s+(?P<banco>.+?))?\s*\.\s*Detalles?.*?Importe:\s*" + _MONTO + r"\s*MX[NP]?"
    r".*?Fecha:\s*(?P<f>\d{2}/\d{2}/\d{4})(?:\s*Hora:\s*(?P<h>\d{1,2}:\d{2}))?"
    r"(?:.*?Referencia:\s*(?P<ref>\S+))?",
    re.I,
)
_TRANSF_CONCEPTO = re.compile(r"Concepto(?: de pago)?:\s*(.+?)\s+(?:Referencia|Clave|¿No|Fecha)", re.I)
_DEPOSITO = re.compile(
    r"abono por\s*" + _MONTO + r"\s*MX[NP]?\s*a tu cuenta terminaci[oó]n\s*\**\s*(?P<cuenta>\d+)"
    r".*?Fecha:\s*(?P<f>\d{2}/\d{2}/\d{4})(?:\s*Hora:\s*(?P<h>\d{1,2}:\d{2}))?",
    re.I,
)
_DEP_BANCO = re.compile(r"Banco emisor:\s*(.+?)\s+(?:Cuenta origen|Clave|Concepto)", re.I)
_DEP_ORIGEN = re.compile(r"Cuenta origen:\s*(\d+)", re.I)
_DEP_ORDENANTE = re.compile(r"(?:Ordenante|Nombre del ordenante|Remitente):\s*(.+?)\s+(?:Cuenta|Banco|Clave|Concepto)", re.I)
_DEP_CONCEPTO = re.compile(r"Concepto de pago:\s*(.+?)\s+El dep[oó]sito", re.I)
_RETIRO = re.compile(
    r"el\s+(?P<f>\d{2}/\d{2}/\d{4})\s+a las\s+(?P<h>\d{1,2}:\d{2})\s*hrs\.?\s*se realiz[oó] un retiro de efectivo"
    r".*?cantidad de\s*" + _MONTO + r".*?cuenta terminaci[oó]n\s*(?P<cuenta>\d+)",
    re.I,
)

# Transferencias de SuperMóvil (hasta jul-2026): «realizar una transferencia, de su cuenta terminación
# 2468 , a la cuenta terminación 6420 en BANAMEX por un importe de $ 90.00 el 20/Ene/2026 a las 09:50»
_TRANSF2 = re.compile(
    r"realizar una transferencia,?\s*de su cuenta terminaci[oó]n\s*\**\s*(?P<origen>\d+)\s*,?\s*a (?:la|su) [^$]{0,40}?terminaci[oó]n\s*\**\s*(?P<dest>\d+)"
    r"\s*,?(?:\s*(?:en|de)\s+(?P<banco>[^$]+?))?\s*,?\s*por un importe de\s*" + _MONTO
    + r"[^/]{0,20}?\s*,?\s*el\s+(?P<f>\d{1,2}/\w{2,10}/\d{2,4})\s+a las\s+(?P<h>\d{1,2}:\d{2})(?:.{0,30}?referencia\s*(?P<ref>\d+))?",
    re.I,
)
# Cargos domiciliados (créditos, seguros, servicios)
_DOMI = re.compile(
    r"el\s+(?P<f>\d{2}/\d{2}/\d{4})\s+se realiz[oó] con [eé]xito el cobro de su domiciliaci[oó]n del servicio\s+(?P<c>.+?)\s+con cargo a"
    r".{0,60}?terminaci[oó]n\s*\**\s*(?P<tj>\d{3,4})\s*,?\s*por un monto de\s*" + _MONTO,
    re.I,
)
# Pago de impuestos o servicios desde SuperNet / SuperMóvil
_PAGO = re.compile(
    r"realizar el pago de\s+(?P<c>.+?)\s*,\s*con cargo a su cuenta.{0,30}?terminaci[oó]n\s*\**\s*(?P<tj>\d{3,4})\s*,?\s*por un (?:importe|monto) de\s*"
    + _MONTO + r"\s*,?\s*el\s+(?P<f>\d{1,2}/\w{2,10}/\d{2,4})\s+a las\s+(?P<h>\d{1,2}:\d{2})",
    re.I,
)
# Retiro en cajero, con o sin tarjeta: «…de tu cuenta terminación 2468, por un monto de $$200.00 MXN … Fecha: 19/12/26 Hora: 23:24:44»
_RETIRO2 = re.compile(
    r"retiro de efectivo(?: sin tarjeta)? de tu (?:cuenta|tarjeta) terminaci[oó]n\s*\**\s*(?P<cuenta>\d{3,4})\s*,?\s*por un monto de\s*"
    + _MONTO + r".*?Fecha:\s*(?P<f>\d{2}/\d{2}/\d{2,4})\s*Hora:\s*(?P<h>\d{1,2}:\d{2})",
    re.I,
)
# Tarjeta Unique Rewards: no trae fecha; se usa la de llegada del correo
_UNIQUE = re.compile(r"se autoriz[oó] una compra en\s+(?P<c>.+?)\s+por un monto de\s*" + _MONTO + r"\s*(?P<mon>MXN|M\.N\.|USD|EUR)?", re.I)
_UNIQUE_TJ = re.compile(r"terminaci[oó]n:?\s*\**\s*(\d{4})", re.I)


def _hora(h: str | None) -> str:
    if not h:
        return ""
    hh, mm = h.split(":")
    return f"{int(hh) % 24:02d}:{mm}"  # SuperMóvil escribe «24:10» a medianoche


def _limpia_comercio(c: str) -> str:
    c = re.sub(r"\s+", " ", c).strip(" .,:;")
    return c.upper()[:60]


def parsear(texto: str, msg_id: str, asunto: str = "", llegada: str = "", de: str = "") -> Movimiento | None:
    """Convierte el texto de un correo en un Movimiento, o None si no es uno.

    1. Los formatos conocidos (abajo). 2. Se comprueba que su monto no sea cashback, saldo o límite.
    3. Si nada encaja, el lector general (general.py), que no depende del diseño.
    `llegada` («AAAA-MM-DD HH:MM», hora de México) sólo se usa si el correo no trae fecha.
    """
    if de and not general._G_BANCO.search(de):
        return None
    mov = _por_formato(texto, msg_id, asunto, llegada)
    if mov and mov.m in general.montos(texto)[1]:
        return _con_cashback(mov, texto)
    if not general.es_aviso(de, general.asunto_conocido(asunto), asunto, texto):
        return None
    g = general.leer(texto, asunto, llegada)
    if not g:
        return None
    m = Movimiento(id=msg_id, fmt="G", **g)
    m.cat = categorizar(m.c, m.tipo)
    return _con_cashback(m, texto)


# Cashback que promete el aviso: «podría darte hasta $15.00 MXN de cashback», «ganarás $4.01 M.N. de Cashback».
# Santander sólo manda ese texto cuando la compra sí participa; las demás llegan sin él.
_CASHBACK = re.compile(
    r"(?:darte|recibir[aá]?s?|ganar[aá]s|ganaste|obtendr[aá]s|obtener|acumular[aá]s|acumulaste|generar[aá]s?)\s+(?:hasta\s+)?"
    r"\$+\s*(?P<cb>[\d,]*\.?\d+)\s*(?:MXN|M\.?N\.?|pesos)?\s*(?:de|en)\s+cash ?back",
    re.I,
)


def cashback(texto: str, monto: float) -> str:
    """Cashback de la compra («15.00») o «» si el correo no lo trae o no cuadra con el monto."""
    m = _CASHBACK.search(texto)
    v = float(m["cb"].replace(",", "")) if m else 0
    return f"{v:.2f}" if 0 < v <= monto * 0.35 else ""


def _con_cashback(mov: Movimiento, texto: str) -> Movimiento:
    if mov.tipo == "compra" and (cb := cashback(texto, mov.m)):
        mov.extra = {**mov.extra, "cb": cb}
    return mov


def _por_formato(texto: str, msg_id: str, asunto: str = "", llegada: str = "") -> Movimiento | None:
    t = texto
    a = asunto.lower()

    if "tarjeta de crédito propias" in a or "tarjeta de credito propias" in a:
        return None
    if "referencia de retiro" in a:
        return None  # sólo se generó la referencia; el retiro llega en otro correo
    if "cargo fallido" in a:
        return None  # no se cobró

    m = _DOMI.search(t)
    if m:
        c = _limpia_comercio(m["c"])
        return Movimiento(id=msg_id, f=_fecha(m["f"]), m=_monto(m.group(_primer_monto(m))), tipo="compra", c=c,
                          tj=m["tj"], cat=_cat_servicio(c), fmt="P")
    m = _PAGO.search(t)
    if m and "tarjeta de cr" not in m["c"].lower():
        c = _limpia_comercio("PAGO DE " + m["c"])
        return Movimiento(id=msg_id, f=_fecha(m["f"]), h=_hora(m["h"]), m=_monto(m.group(_primer_monto(m))), tipo="compra",
                          c=c, tj=m["tj"], cat=_cat_servicio(c), fmt="I")
    m = _TRANSF2.search(t)
    if m:
        banco = re.sub(r"\s+", " ", m["banco"] or "CUENTA").strip(" ().,").upper()
        extra = {"origen": m["origen"]}
        if m["ref"]:
            extra["ref"] = m["ref"]
        return Movimiento(id=msg_id, f=_fecha(m["f"]), h=_hora(m["h"]), m=_monto(m.group(_primer_monto(m))),
                          tipo="transferencia", c=f"{banco} ·{m['dest'][-4:]}", tj=m["origen"][-4:],
                          cat="transferencias", fmt="S", extra=extra)
    m = _RETIRO2.search(t)
    if m:
        return Movimiento(id=msg_id, f=_fecha(m["f"]), h=_hora(m["h"]), m=_monto(m.group(_primer_monto(m))),
                          tipo="retiro", c="RETIRO EN CAJERO", tj=m["cuenta"][-4:], cat="efectivo", fmt="Q")

    if "transferencia" in a or _TRANSF.search(t):
        m = _TRANSF.search(t)
        if m:
            banco = re.sub(r"\s+", " ", m["banco"] or "CUENTA").strip().upper()
            dest = m["dest"]
            conc = _TRANSF_CONCEPTO.search(t)
            extra = {"origen": m["origen"]}
            if m["ref"]:
                extra["ref"] = m["ref"]
            if conc:
                extra["concepto"] = conc.group(1).strip()[:60]
            return Movimiento(id=msg_id, f=_fecha(m["f"]), h=_hora(m["h"]), m=_monto(m.group(_primer_monto(m))),
                              tipo="transferencia", c=f"{banco} ·{dest[-4:]}", tj=m["origen"][-4:],
                              cat="transferencias", fmt="T", extra=extra)
        return None

    if "depósito" in a or "deposito" in a or "abono por" in t.lower():
        m = _DEPOSITO.search(t)
        if m:
            banco = _DEP_BANCO.search(t)
            origen = _DEP_ORIGEN.search(t)
            quien = _DEP_ORDENANTE.search(t)
            conc = _DEP_CONCEPTO.search(t)
            nombre = (quien.group(1) if quien else (banco.group(1) if banco else "DEPÓSITO")).strip().upper()
            if origen:
                nombre = f"{nombre} ·{origen.group(1)[-4:]}"
            extra = {}
            if conc:
                extra["concepto"] = conc.group(1).strip()[:60]
            return Movimiento(id=msg_id, f=_fecha(m["f"]), h=_hora(m["h"]), m=_monto(m.group(1)),
                              tipo="deposito", c=nombre[:60], tj=m["cuenta"][-4:], cat="ingreso",
                              fmt="E", extra=extra)
        return None

    if "retiro" in a and "atm" in a or "retiro de efectivo sin tarjeta por" in t.lower():
        m = _RETIRO.search(t)
        if m:
            return Movimiento(id=msg_id, f=_fecha(m["f"]), h=_hora(m["h"]), m=_monto(m.group(3)),
                              tipo="retiro", c="RETIRO SIN TARJETA", tj=m["cuenta"][-4:],
                              cat="efectivo", fmt="R")
        return None

    # Compras. Ojo: los correos de cashback («ganarás $X de cashback») SÍ son compras.
    for fmt, rx in (("A", _A), ("C", _C), ("C", _C2), ("C", _C3), ("B", _B)):
        m = rx.search(t)
        if m:
            g = m.groupdict()
            if g.get("d"):
                g["f"] = f"{int(g['d']):02d}/{int(g['mes']):02d}/{g['a']}"
            monto = _monto(m.group(_primer_monto(m)))
            mov = Movimiento(id=msg_id, f=_fecha(g["f"]), h=_hora(g.get("h")), m=monto,
                             tipo="compra", c=_limpia_comercio(g["c"]), tj=(g.get("tj") or "")[-4:],
                             fmt=fmt)
            mon = (g.get("mon") or "MXN").upper()
            if mon not in ("MXN", "MXP", "M.N."):
                mov.extra["moneda"] = mon
            mov.cat = categorizar(mov.c)
            return mov

    if "unique points" in a and llegada:
        m = _UNIQUE.search(t)
        if m:
            tj = _UNIQUE_TJ.search(t)
            mov = Movimiento(id=msg_id, f=llegada[:10], h=llegada[11:16], m=_monto(m.group(_primer_monto(m))), tipo="compra",
                             c=_limpia_comercio(m["c"]), tj=tj.group(1) if tj else "", fmt="U")
            mov.cat = categorizar(mov.c)
            return mov

    return None


def _cat_servicio(c: str) -> str:
    cat = categorizar(c)
    return "servicios" if cat == "otros" else cat


def _primer_monto(m: re.Match) -> int:
    """Índice del grupo sin nombre del monto (el único grupo anónimo de cada patrón)."""
    nombrados = set(m.re.groupindex.values())
    for i in range(1, m.re.groups + 1):
        if i not in nombrados:
            return i
    raise ValueError("patrón sin monto")


# ── Quitar duplicados ─────────────────────────────────────────────────────── #
def _minutos(h: str) -> int | None:
    if not h:
        return None
    hh, mm = h.split(":")
    return int(hh) * 60 + int(mm)


# Santander manda a veces dos correos DISTINTOS del mismo movimiento. Orden = cuál se queda.
ORDEN = {"A": 0, "D": 1, "C": 2, "U": 3, "B": 4, "T": 0, "S": 1, "R": 0, "Q": 1, "G": 8}


def es_duplicado(x: dict, p: dict) -> bool:
    """¿x y p (de formatos distintos) son el mismo movimiento? Mismo tipo, día, monto, cuenta y ±5 min."""
    if x["tipo"] != p["tipo"] or x.get("fmt") == p.get("fmt") or x["f"] != p["f"] or round(x["m"], 2) != round(p["m"], 2):
        return False
    a, b = x.get("tj", ""), p.get("tj", "")
    if a and b and not (a.endswith(b) or b.endswith(a)) and "U" not in (x.get("fmt"), p.get("fmt")):
        return False
    if x["tipo"] == "transferencia" and x["c"][-4:] != p["c"][-4:]:
        return False
    t1, t2 = _minutos(x.get("h", "")), _minutos(p.get("h", ""))
    return t1 is None or t2 is None or abs(t1 - t2) <= 5


def quitar_duplicados(movs: list[dict]) -> list[dict]:
    """Dos correos del MISMO formato siempre son movimientos distintos (dos apuestas de $50 en
    3 min son dos compras); de formatos distintos, cada uno tapa a lo más uno de cada formato."""
    quedan: list[dict] = []
    idx: dict[tuple, list[dict]] = {}
    tapados: set[tuple] = set()
    for x in sorted(movs, key=lambda x: (ORDEN.get(x.get("fmt", "A"), 9), x["f"], x.get("h", ""))):
        previos = idx.setdefault((x["tipo"], x["f"], round(x["m"], 2)), [])
        dup = next((q for q in previos if es_duplicado(x, q) and (q["id"], x.get("fmt")) not in tapados), None)
        if dup is not None:
            tapados.add((dup["id"], x.get("fmt")))
            dup.setdefault("dup", []).append(x["id"])
            if (cb := x.get("extra", {}).get("cb")) and not dup.get("extra", {}).get("cb"):
                dup["extra"] = {**dup.get("extra", {}), "cb": cb}  # el cashback sólo viene en uno de los dos avisos
            continue
        previos.append(x)
        quedan.append(x)
    return sorted(quedan, key=lambda x: (x["f"], x.get("h", "")), reverse=True)
