"""Construye y firma los atajos del iPhone: el de siempre (iOS 27: Apple Pay y notificaciones en uno) y el clásico.   python atajo/crear.py

iOS sólo instala atajos firmados por Apple y eso pide una Mac con iCloud. Se usa la API gratuita de
Shortcuty (https://github.com/Shortcuty/Signing-Server-API-Documentation), que conserva la automatización.
Lo que se manda a firmar es genérico: sin nombre de la app, sin dirección y sin claves. Cada quien
pega su enlace al instalar.
"""
import base64
import json
import plistlib
import re
import subprocess
import sys
import struct
import urllib.request
import uuid
from pathlib import Path

DESTINO = Path(__file__).resolve().parents[1] / "docs" / "atajos"
OBJ = "\ufffc"
ENTRADA = {"Type": "ExtensionInput"}
AVISO = {"Type": "TriggerOutput", "TriggerIdentifier": "WFNotificationTrigger"}
# Identificadores publicados por cada banco (apple-app-site-association)
APPS = [("BBVA México", "com.bancomer.bbva.bancomermovil", "ZDDN98SXY5"),
        ("Banamex", "com.citibanamex.iphoneprod", "H984KB2LA3"),
        ("Santander", "com.isban.santander.mx.supermovil", "6H5W63H9H3"),
        # Wallet avisa de cualquier tarjeta de Apple Pay, también en línea. Las apps de Apple no llevan equipo.
        ("Wallet", "com.apple.Passbook", "0000000000")]


def ident(n):
    return str(uuid.uuid5(uuid.NAMESPACE_URL, "atajo/" + n)).upper()


def texto(*partes):
    s, r = "", {}
    for p in partes:
        if isinstance(p, dict):
            r["{%d, 1}" % len(s)] = p
            p = OBJ
        s += p
    return {"Value": {"string": s, "attachmentsByRange": r}, "WFSerializationType": "WFTextTokenString"}


def salida(n):
    return {"Type": "ActionOutput", "OutputUUID": ident(n), "OutputName": "Texto"}


def dato(prop):
    return {**ENTRADA, "Aggrandizements": [{"Type": "WFPropertyVariableAggrandizement", "PropertyName": prop}]}


def accion(tipo, **p):
    return {"WFWorkflowActionIdentifier": "is.workflow.actions." + tipo, "WFWorkflowActionParameters": p}


def enviar(campos, uid="enviar"):
    return accion("downloadurl", UUID=ident(uid), ShowHeaders=False, WFHTTPMethod="POST", WFHTTPBodyType="JSON", WFURL=texto(salida("enlace")),
                  WFJSONValues={"Value": {"WFDictionaryFieldValueItems": [{"WFItemType": 0, "WFKey": texto(k), "WFValue": texto(*v)} for k, v in campos]},
                                "WFSerializationType": "WFDictionaryFieldValue"})


def atajo(acciones, disparadores, color):
    return {
        "WFWorkflowClientVersion": "5037.0.17", "WFWorkflowMinimumClientVersion": 900, "WFWorkflowMinimumClientVersionString": "900",
        "WFWorkflowIcon": {"WFWorkflowIconStartColor": color, "WFWorkflowIconGlyphNumber": 61440},
        "WFWorkflowHasShortcutInputVariables": True, "WFWorkflowHasOutputFallback": False,
        "WFWorkflowInputContentItemClasses": ["WFStringContentItem", "WFRichTextContentItem", "WFGenericFileContentItem", "WFURLContentItem", "WFAppContentItem"],
        "WFWorkflowOutputContentItemClasses": [], "WFQuickActionSurfaces": [], "WFWorkflowTypes": ["WFWorkflowTypeShowInSearch"],
        "WFWorkflowImportQuestions": [{"ActionIndex": 0, "Category": "Parameter", "ParameterKey": "WFTextActionText", "DefaultValue": "",
                                       "Text": "Pega tu enlace. Ya está copiado: toca el recuadro y elige Pegar."}],
        "WFWorkflowTriggers": disparadores,
        "WFWorkflowActions": [accion("gettext", UUID=ident("enlace"), WFTextActionText="")] + acciones,
    }


TOCAR = [{"WFTriggerIdentifier": "WFWalletTransactionTrigger", "WFTriggerUUID": ident("tocar"),
          "WFTriggerSerializedParameters": {"WFWalletMerchantTypes": [{"merchantType": n} for n in range(1, 7)]}}]


def apple_pay():
    return atajo([enviar([("monto", [dato("Amount")]), ("comercio", [dato("Merchant")]), ("tarjeta", [dato("Card or Pass")])])],
                 TOCAR, 431817727)


def rama(modo, grupo, **p):
    return accion("conditional", GroupingIdentifier=grupo, WFControlFlowMode=modo, **p)


def con(v):
    return {"Type": "Variable", "Variable": {"Value": v, "WFSerializationType": "WFTextTokenAttachment"}}


def unico():
    """Un solo atajo con varios disparadores (iOS 27): cualquiera de ellos lo corre."""
    si, cual = ident("si"), ident("cual")
    return atajo([
        accion("gettext", UUID=ident("aviso"), WFTextActionText=texto(AVISO, "\n", ENTRADA)),
        # Los códigos de seguridad no salen del teléfono: sólo se envía si NO dice «código» (999 = no contiene)
        rama(0, si, WFCondition=999, WFConditionalActionString="ódigo", WFInput=con(salida("aviso"))),
        # ¿Lo disparó una notificación? (100 = tiene algún valor). Si no, fue Apple Pay al acercar el teléfono.
        rama(0, cual, WFCondition=100, WFInput=con(AVISO)),
        enviar([("texto", [salida("aviso")])]),
        rama(1, cual),
        enviar([("monto", [dato("Amount")]), ("comercio", [dato("Merchant")]), ("tarjeta", [dato("Card or Pass")]), ("texto", [ENTRADA])], "enviar2"),
        rama(2, cual),
        rama(2, si),
    ], TOCAR + [{"WFTriggerIdentifier": "WFNotificationTrigger", "WFTriggerUUID": ident(b), "WFTriggerSerializedParameters": {
        "SelectedApps": {"BundleIdentifier": b, "Name": n, "TeamIdentifier": t},
        "Conditions": {"Value": {"WFContentPredicateBoundedDate": False, "WFActionParameterFilterPrefix": 1, "WFActionParameterFilterTemplates": []},
                       "WFSerializationType": "WFContentPredicateTableTemplate"}}} for n, b, t in APPS], 4251333119)


def firmar(w):
    d = plistlib.dumps(w, fmt=plistlib.FMT_BINARY)
    assert not re.search(rb"supabase|otxg|[0-9a-f]{64}", d), "Lo que se firma no debe llevar direcciones ni claves"
    req = urllib.request.Request("https://sign.shortcuty.app/api/v1/sign?response=json", data=d,
                                 headers={"Content-Type": "application/octet-stream", "X-Filename": "Atajo.shortcut", "User-Agent": "shortcut-builder/1.0"})
    s = base64.b64decode(json.loads(urllib.request.urlopen(req, timeout=60).read())["file"]["content_base64"])
    assert s[:4] == b"AEA1"
    return s


def vence(s):
    a = plistlib.loads(s[12:12 + struct.unpack("<I", s[8:12])[0]])
    try:
        r = subprocess.run(["openssl", "x509", "-inform", "DER", "-noout", "-enddate"], input=a["SigningCertificateChain"][0], capture_output=True)
        return r.stdout.decode().strip()
    except OSError:
        return "?"


if __name__ == "__main__":
    DESTINO.mkdir(exist_ok=True)
    for nombre, w in (("Mis Finanzas", unico()), ("Mis Finanzas clasico", apple_pay())):
        if len(sys.argv) > 1 and sys.argv[1] != nombre:  # python atajo/crear.py "Mis Finanzas"
            continue
        s = firmar(w)
        (DESTINO / f"{nombre}.shortcut").write_bytes(s)
        print(nombre, len(s), "bytes ·", vence(s))
