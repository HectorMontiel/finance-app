"""Construye y firma los atajos del iPhone: el de siempre (iOS 27: Apple Pay y notificaciones en uno) y el clásico.   python atajo/crear.py

iOS sólo instala atajos firmados por Apple y eso pide una Mac con iCloud. Se usa la API gratuita de
Shortcuty (https://github.com/Shortcuty/Signing-Server-API-Documentation), que conserva la automatización.
El atajo normal lo arma y firma la función «atajo» con el enlace de cada quien ya puesto (ese enlace sólo
sirve para AGREGAR pagos) a partir de las plantillas que este archivo escribe. Los de docs/atajos son el
respaldo si la firma falla: genéricos, sin dirección ni claves, y piden pegar el enlace.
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

VERSION = 5  # súbela si cambias el atajo: se firman nuevos y la app ofrece el actual
DESTINO = Path(__file__).resolve().parents[1] / "docs" / "atajos"
OBJ = "\ufffc"
ENTRADA = {"Type": "ExtensionInput"}
AVISO = {"Type": "TriggerOutput", "TriggerIdentifier": "WFNotificationTrigger"}
PAGO = {"Type": "TriggerOutput", "TriggerIdentifier": "WFWalletTransactionTrigger"}
# Lo estándar es Wallet: avisa igual para cualquier tarjeta de cualquier banco, también en línea. Los bancos son el respaldo
# de lo que no pasa por Wallet (la tarjeta de plástico); el mismo pago por dos lados se une en uno. Todos van en UN
# disparador, o sea un interruptor. Sólo apps con su equipo comprobado (apple-app-site-association del banco): sin él,
# si la persona no tiene la app, iOS mete otra parecida (pasó: Klar → Zenfi). Fuera quedan tiendas y chats.
APPS = [("Wallet", "com.apple.Passbook", "0000000000"), ("BBVA México", "com.bancomer.bbva.bancomermovil", "ZDDN98SXY5"),
        ("Banamex", "com.citibanamex.iphoneprod", "H984KB2LA3"), ("Santander", "com.isban.santander.mx.supermovil", "6H5W63H9H3"),
        ("Nu", "com.nu.iphone", "BHQN2ZAK75"), ("Mercado Pago", "com.mercadopago.MercadoPago", "8KBWNHXN4Z"),
        ("Banco Azteca", "mx.com.bancoazteca.bazdigitalmovil", "5NP75FXQ73"), ("Plata", "dif.tech.bank", "6NV3U8F9SN"),
        ("Klar", "mx.klar.app", "BXQ7H9QH2B"), ("Stori", "ai.powerup.stori", "6KF8V6Z8HJ"), ("Amex", "mx.co.americanexpress.amexmx", "X8H4MT7BV8"),
        ("Ualá", "com.bancar.uala", "G38NNHTK29"), ("Spin by OXXO", "com.pagopopmobile", "NSJ5SX5972")]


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


def dato(prop, de=ENTRADA):
    return {**de, "Aggrandizements": [{"Type": "WFPropertyVariableAggrandizement", "PropertyName": prop}]}


def accion(tipo, **p):
    return {"WFWorkflowActionIdentifier": "is.workflow.actions." + tipo, "WFWorkflowActionParameters": p}


def enviar(campos, uid="enviar"):
    return accion("downloadurl", UUID=ident(uid), ShowHeaders=False, WFHTTPMethod="POST", WFHTTPBodyType="JSON", WFURL=texto(salida("enlace")),
                  WFJSONValues={"Value": {"WFDictionaryFieldValueItems": [{"WFItemType": 0, "WFKey": texto(k), "WFValue": texto(*v)} for k, v in campos]},
                                "WFSerializationType": "WFDictionaryFieldValue"})


def atajo(acciones, disparadores, color, enlace=""):
    return {
        "WFWorkflowClientVersion": "5037.0.17", "WFWorkflowMinimumClientVersion": 900, "WFWorkflowMinimumClientVersionString": "900",
        "WFWorkflowIcon": {"WFWorkflowIconStartColor": color, "WFWorkflowIconGlyphNumber": 61440},
        "WFWorkflowHasShortcutInputVariables": True, "WFWorkflowHasOutputFallback": False,
        "WFWorkflowInputContentItemClasses": ["WFStringContentItem", "WFRichTextContentItem", "WFGenericFileContentItem", "WFURLContentItem", "WFAppContentItem"],
        "WFWorkflowOutputContentItemClasses": [], "WFQuickActionSurfaces": [], "WFWorkflowTypes": ["WFWorkflowTypeShowInSearch"],
        "WFWorkflowImportQuestions": [] if enlace else [{"ActionIndex": 0, "Category": "Parameter", "ParameterKey": "WFTextActionText", "DefaultValue": "",
                                       "Text": "Pega tu enlace. Ya está copiado: toca el recuadro y elige Pegar."}],
        "WFWorkflowTriggers": disparadores,
        "WFWorkflowActions": [accion("gettext", UUID=ident("enlace"), WFTextActionText=enlace)] + acciones,
    }


TOCAR = [{"WFTriggerIdentifier": "WFWalletTransactionTrigger", "WFTriggerUUID": ident("tocar"),
          "WFTriggerSerializedParameters": {"WFWalletMerchantTypes": [{"merchantType": n} for n in range(1, 7)]}}]


def con(v):
    return {"Type": "Variable", "Variable": {"Value": v, "WFSerializationType": "WFTextTokenAttachment"}}


def rama(modo, grupo, **p):
    return accion("conditional", GroupingIdentifier=grupo, WFControlFlowMode=modo, **p)


def menu(modo, **p):
    return accion("choosefrommenu", GroupingIdentifier=ident("menu"), WFControlFlowMode=modo, **p)


def alerta(titulo, mensaje):
    return accion("alert", WFAlertActionTitle=titulo, WFAlertActionMessage=mensaje, WFAlertActionCancelButtonShown=False)


def guia(mensaje):
    """Al tocarlo a mano (sin pago ni notificación: 101 = no tiene valor) el propio atajo dice qué falta."""
    g = ident("guia")
    return [rama(0, g, WFCondition=101, WFInput=con(ENTRADA)),
            accion("alert", WFAlertActionTitle="Falta encenderlo", WFAlertActionMessage=mensaje, WFAlertActionCancelButtonShown=False),
            rama(2, g)]


def apple_pay(enlace=""):
    return atajo([enviar([("monto", [dato("Amount")]), ("comercio", [dato("Merchant")]), ("tarjeta", [dato("Card or Pass")])])]
                 + guia("Falta un paso: en Automatización toca +, elige Transacción, Ejecutar inmediatamente y escoge Mis Finanzas clasico."),
                 TOCAR, 431817727, enlace)


def unico(enlace=""):
    """Un solo atajo para cualquier tarjeta (iOS 27), con dos disparadores: acercar el teléfono y los avisos de cobro.
    Siempre manda lo mismo y sin decidir nada aquí: lo que no venga llega vacío y el servidor sabe qué fue."""
    si, prueba, listo = ident("si"), ident("prueba"), ident("listo")
    return atajo([
        accion("gettext", UUID=ident("aviso"), WFTextActionText=texto(dato("Title", AVISO), "\n", dato("Subtitle", AVISO), "\n", dato("Body", AVISO))),
        # Los códigos de seguridad no salen del teléfono: sólo se envía si NO dice «código» (999 = no contiene)
        rama(0, si, WFCondition=999, WFConditionalActionString="ódigo", WFInput=con(salida("aviso"))),
        enviar([("monto", [dato("Amount", PAGO)]), ("comercio", [dato("Merchant", PAGO)]), ("tarjeta", [dato("Card or Pass", PAGO)]),
                ("banco", [dato("App", AVISO)]), ("texto", [salida("aviso")]), ("entrada", [ENTRADA])]),
        # Tocado a mano no hay pago. El atajo no puede ver si sus interruptores están encendidos: el servidor contesta
        # «prueba» (falta, o no se sabe) o «listo» (ya entró una compra o la persona dijo que ya). 99 = contiene.
        accion("gettext", UUID=ident("respuesta"), WFTextActionText=texto(salida("enviar"))),
        rama(0, prueba, WFCondition=99, WFConditionalActionString="prueba", WFInput=con(salida("respuesta"))),
        menu(0, WFMenuPrompt="Faltan 2 toques. Se abre este atajo por dentro: hay 2 recuadros que dicen «Automatización desactivada». Toca cada uno y enciéndelo.",
             WFMenuItems=["Abrir y encender", "Ya están encendidos"]),
        menu(1, WFMenuItemTitle="Abrir y encender"),
        # iOS no deja encenderla desde fuera; esto abre la pantalla exacta (enlace documentado por Apple).
        accion("url", UUID=ident("abrir"), WFURLActionURL="shortcuts://open-shortcut?name=Mis%20Finanzas"),
        accion("openurl", WFInput={"Value": salida("abrir"), "WFSerializationType": "WFTextTokenAttachment"}),
        menu(1, WFMenuItemTitle="Ya están encendidos"),
        enviar([("encendido", ["si"])], "enviar2"),
        alerta("Todo listo", "Tus compras se anotan solas. No tienes que volver a tocar este atajo."),
        menu(2),
        rama(2, prueba),
        rama(0, listo, WFCondition=99, WFConditionalActionString="listo", WFInput=con(salida("respuesta"))),
        alerta("Todo listo", "Tus compras se anotan solas. No tienes que volver a tocar este atajo."),
        rama(2, listo),
        rama(2, si),
    ], TOCAR + [{"WFTriggerIdentifier": "WFNotificationTrigger", "WFTriggerUUID": ident("avisos"), "WFTriggerSerializedParameters": {
        "SelectedApps": [{"BundleIdentifier": b, "Name": n, "TeamIdentifier": t} for n, b, t in APPS],
        "Conditions": {"Value": {"WFContentPredicateBoundedDate": False, "WFActionParameterFilterPrefix": 1, "WFActionParameterFilterTemplates": []},
                       "WFSerializationType": "WFContentPredicateTableTemplate"}}}], 4251333119, enlace)


def llenar():
    """«Llenar factura»: se usa desde Compartir en Safari. Toma los datos que la app copió y llena la página abierta.
    No envía el formulario ni toca el captcha: eso lo hace la persona. No lleva cuenta, direcciones ni claves."""
    robot = DESTINO.parents[1] / "robot"
    js = (robot / "llenador.js").read_text(encoding="utf-8")
    mapas = {t["url"].split("/")[2]: t["mapa"] for t in json.loads((robot / "tiendas.json").read_text(encoding="utf-8")).values() if t.get("mapa")}
    # El portapapeles llega codificado como dirección: no puede cerrar las comillas ni ejecutarse, sólo se lee como datos.
    antes = "(function(){try{" + js + "\nvar D;try{D=JSON.parse(decodeURIComponent(\""
    despues = ("\"));}catch(e){D=null}\nif(!D||D.mf!==1){completion('Primero toca \"Copiar y abrir\" en Mis Finanzas y vuelve a intentarlo.');return}\n"
               "var r=llenarFactura(D," + json.dumps(mapas) + "[location.hostname]);\n"
               "completion(r.puestos.length?('Listo: '+r.puestos.length+' datos puestos. Revisa, '+(r.captcha?'marca el captcha ':'')+'y toca el boton de la tienda. Si sale otra pantalla con datos, repite.'):'Aqui no hay nada que llenar. Avanza a la pantalla con los datos y repite.');"
               "}catch(e){completion('Esta pagina no se dejo llenar. Usa Copiar en Mis Finanzas.')}})();")
    assert (antes + despues).isascii(), "el atajo cuenta posiciones: el código va sin acentos"
    w = atajo([
        accion("getclipboard", UUID=ident("porta")),
        accion("urlencode", UUID=ident("codificado"), WFEncodeMode="Encode", WFInput=texto(salida("porta"))),
        accion("runjavascriptonwebpage", UUID=ident("js"), WFInput={"Value": ENTRADA, "WFSerializationType": "WFTextTokenAttachment"},
               WFJavaScript=texto(antes, salida("codificado"), despues)),
        accion("notification", WFNotificationActionTitle="Mis Finanzas", WFNotificationActionBody=texto(salida("js")), WFNotificationActionSound=False),
    ], [], 4282601983)
    w["WFWorkflowActions"].pop(0)  # sin enlace: no habla con ningún servidor
    w.update(WFWorkflowTypes=["ActionExtension"], WFWorkflowImportQuestions=[], WFWorkflowInputContentItemClasses=["WFSafariWebPageContentItem"])
    return w


def firmar(w):
    d = plistlib.dumps(w, fmt=plistlib.FMT_XML)  # el binario daba 502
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
    P = {n: plistlib.dumps(f("__ENLACE__"), fmt=plistlib.FMT_XML).decode() for n, f in (("nuevo", unico), ("clasico", apple_pay))}
    (DESTINO.parents[1] / "supabase/functions/_comun/plantillas_atajo.ts").write_text(
        "// Lo escribe atajo/crear.py. No editar a mano.\nexport const VERSION = %d;\nexport const PLANTILLAS: Record<string, string> = " % VERSION + json.dumps(P, ensure_ascii=False) + ";\n", encoding="utf-8")
    for nombre, w in (("Mis Finanzas", unico()), ("Mis Finanzas clasico", apple_pay()), ("Llenar factura", llenar())):
        if len(sys.argv) > 1 and sys.argv[1] != nombre:  # python atajo/crear.py "Mis Finanzas"
            continue
        s = firmar(w)
        (DESTINO / f"{nombre}.shortcut").write_bytes(s)
        print(nombre, len(s), "bytes ·", vence(s))
