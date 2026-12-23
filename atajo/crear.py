"""Construye el atajo «Mis Finanzas» (sin firmar). python atajo/crear.py salida.shortcut

No lleva datos de nadie: al instalarlo pide la clave personal que da la app.
"""
import plistlib
import sys
import uuid

URL = "https://otxgrrczeznexxobamtv.supabase.co/functions/v1/avisos?de=apple_pay&k="
U = lambda n: str(uuid.uuid5(uuid.NAMESPACE_URL, "mis-finanzas/" + n)).upper()
CLAVE = U("clave")


def texto(antes, *adj):
    s, r = antes, {}
    for a in adj:
        r["{%d, 1}" % len(s)] = a
        s += "\ufffc"
    return {"Value": {"string": s, "attachmentsByRange": r}, "WFSerializationType": "WFTextTokenString"}


def entrada(prop):
    return texto("", {"Type": "ExtensionInput", "Aggrandizements": [{"Type": "WFPropertyVariableAggrandizement", "PropertyName": prop}]})


def campo(nombre, valor):
    return {"WFItemType": 0, "WFKey": texto(nombre), "WFValue": valor}


ATAJO = {
    "WFWorkflowClientVersion": "4528.0.4.3",
    "WFWorkflowMinimumClientVersion": 900,
    "WFWorkflowMinimumClientVersionString": "900",
    "WFWorkflowIcon": {"WFWorkflowIconStartColor": 431817727, "WFWorkflowIconGlyphNumber": 61440},
    "WFWorkflowHasShortcutInputVariables": True,
    "WFWorkflowHasOutputFallback": False,
    "WFWorkflowInputContentItemClasses": ["WFStringContentItem", "WFGenericFileContentItem", "WFURLContentItem", "WFRichTextContentItem", "WFAppContentItem"],
    "WFWorkflowOutputContentItemClasses": [],
    "WFQuickActionSurfaces": [],
    "WFWorkflowTypes": ["WFWorkflowTypeShowInSearch"],
    "WFWorkflowImportQuestions": [{
        "ActionIndex": 0, "Category": "Parameter", "ParameterKey": "WFTextActionText", "DefaultValue": "",
        "Text": "Pega aquí tu clave de Mis Finanzas (ya está copiada: mantén presionado y toca Pegar)",
    }],
    "WFWorkflowTriggers": [{
        "WFTriggerIdentifier": "WFWalletTransactionTrigger", "WFTriggerUUID": U("tocar"),
        "WFTriggerSerializedParameters": {"WFWalletMerchantTypes": [{"merchantType": n} for n in range(1, 7)]},
    }],
    "WFWorkflowActions": [
        {"WFWorkflowActionIdentifier": "is.workflow.actions.gettext", "WFWorkflowActionParameters": {"UUID": CLAVE, "WFTextActionText": ""}},
        {"WFWorkflowActionIdentifier": "is.workflow.actions.downloadurl", "WFWorkflowActionParameters": {
            "UUID": U("enviar"), "ShowHeaders": False, "WFHTTPMethod": "POST", "WFHTTPBodyType": "JSON",
            "WFURL": texto(URL, {"Type": "ActionOutput", "OutputUUID": CLAVE, "OutputName": "Texto"}),
            "WFJSONValues": {"Value": {"WFDictionaryFieldValueItems": [
                campo("monto", entrada("Amount")), campo("comercio", entrada("Merchant")), campo("tarjeta", entrada("Card or Pass")),
            ]}, "WFSerializationType": "WFDictionaryFieldValue"},
        }},
    ],
}

if __name__ == "__main__":
    with open(sys.argv[1], "wb") as f:
        plistlib.dump(ATAJO, f, fmt=plistlib.FMT_BINARY)
