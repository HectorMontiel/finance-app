"""Teléfono simulado contra el servidor real: crea cuenta con llave, entra, importa y borra todo al final.
   python tests/llaves_e2e.py   (usa supabase/supa.py para el código de correo y comprobar que no queda nada)"""
import base64, hashlib, json, os, re, struct, sys, urllib.error, urllib.request
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import ec
sys.path.insert(0, "supabase"); import supa
U, ORIGEN, RP = f"https://{supa.REF}.supabase.co", "https://hectormontiel.github.io", b"hectormontiel.github.io"
ANON = re.search(r"SUPA_ANON = '([^']+)'", open("docs/app.js", encoding="utf-8").read())[1]
b64 = lambda b: base64.urlsafe_b64encode(b).rstrip(b"=").decode()

def pide(m, ruta, cuerpo=None, t=None):
    q = urllib.request.Request(U + ruta, method=m, data=None if cuerpo is None else json.dumps(cuerpo).encode(),
                               headers={"apikey": ANON, "Authorization": "Bearer " + (t or ANON), "Content-Type": "application/json", "User-Agent": "mis-finanzas"})
    try:
        x = urllib.request.urlopen(q, timeout=40).read(); return 200, json.loads(x) if x else None
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read() or b"{}")

def bien(nombre, cond, extra=""):
    print("bien " if cond else "MAL  ", nombre, extra if not cond else ""); fallas.append(nombre) if not cond else None

class Telefono:
    def __init__(s): s.k = ec.generate_private_key(ec.SECP256R1()); s.id = os.urandom(20); s.n = 0
    def cliente(s, tipo, reto, origen=ORIGEN): return json.dumps({"type": tipo, "challenge": reto, "origin": origen, "crossOrigin": False}).encode()
    def crear(s, o):
        n = s.k.public_key().public_numbers(); by = lambda b: b"\x58" + bytes([len(b)]) + b
        cose = b"\xa5\x01\x02\x03\x26\x20\x01\x21" + by(n.x.to_bytes(32, "big")) + b"\x22" + by(n.y.to_bytes(32, "big"))
        ad = hashlib.sha256(RP).digest() + b"\x5d" + struct.pack(">I", 0) + bytes(16) + struct.pack(">H", 20) + s.id + cose
        att = b"\xa3\x63fmt\x64none\x67attStmt\xa0\x68authData" + b"\x59" + struct.pack(">H", len(ad)) + ad
        s.uid = o["user"]["id"]
        return {"id": b64(s.id), "rawId": b64(s.id), "type": "public-key", "clientExtensionResults": {}, "response": {"attestationObject": b64(att), "clientDataJSON": b64(s.cliente("webauthn.create", o["challenge"]))}}
    def firmar(s, o, origen=ORIGEN, clave=None):
        ad = hashlib.sha256(RP).digest() + b"\x1d" + struct.pack(">I", 0); c = s.cliente("webauthn.get", o["challenge"], origen)
        f = (clave or s.k).sign(ad + hashlib.sha256(c).digest(), ec.ECDSA(hashes.SHA256()))
        return {"id": b64(s.id), "rawId": b64(s.id), "type": "public-key", "clientExtensionResults": {}, "response": {"authenticatorData": b64(ad), "clientDataJSON": b64(c), "signature": b64(f), "userHandle": s.uid}}

def opciones(que, t=None):
    c, j = pide("POST", f"/auth/v1/passkeys/{que}/options", {}, t); o = j.get("options", {}); return c, j.get("challenge_id"), o.get("publicKey", o)

fallas, T = [], None
fn = lambda n, b, t=None: pide("POST", f"/functions/v1/{n}", b, t)
try:
    c, j = fn("entrar", {"accion": "nueva", "nombre": "Prueba"}); bien("crea cuenta sin correo", c == 200, j)
    c, s = pide("POST", "/auth/v1/verify", {"token_hash": j["token_hash"], "type": "magiclink"}); T = s.get("access_token"); bien("abre sesión", bool(T), s)
    uid = s["user"]["id"]; bien("correo interno", s["user"]["email"].endswith("@cuenta.invalid"))
    bien("el pase no sirve dos veces", pide("POST", "/auth/v1/verify", {"token_hash": j["token_hash"], "type": "magiclink"})[0] != 200)
    tel = Telefono(); c, ch, o = opciones("registration", T); bien("pide reto", c == 200)
    print("      pide:", {k: o.get(k) for k in ("rp", "authenticatorSelection", "attestation")})
    c, j = pide("POST", "/auth/v1/passkeys/registration/verify", {"challenge_id": ch, "credential": tel.crear(o)}, T); bien("guarda la llave", c == 200, j)
    c, l = pide("GET", "/auth/v1/passkeys", None, T); bien("la lista", c == 200 and len(l if isinstance(l, list) else l["passkeys"]) == 1, l)
    c, ch, o = opciones("authentication"); c, j = pide("POST", "/auth/v1/passkeys/authentication/verify", {"challenge_id": ch, "credential": tel.firmar(o)})
    s = (j or {}).get("session") or j; bien("entra con la llave", c == 200 and s.get("access_token") and s["user"]["id"] == uid, j); T = s.get("access_token") or T
    print("      forma de la respuesta:", sorted(j)[:8])
    for nom, kw in (("otra página no puede", {"origen": "https://otro.github.io"}), ("otra llave no puede", {"clave": ec.generate_private_key(ec.SECP256R1())})):
        c, ch, o = opciones("authentication"); bien(nom, pide("POST", "/auth/v1/passkeys/authentication/verify", {"challenge_id": ch, "credential": tel.firmar(o, **kw)})[0] != 200)
    c, ch, o = opciones("authentication"); f = {"challenge_id": ch, "credential": tel.firmar(o)}
    pide("POST", "/auth/v1/passkeys/authentication/verify", f); bien("un reto no sirve dos veces", pide("POST", "/auth/v1/passkeys/authentication/verify", f)[0] != 200)
    bien("nadie se registra por fuera", pide("POST", "/auth/v1/signup", {"email": f"x{os.urandom(4).hex()}@example.com", "password": os.urandom(9).hex()})[0] != 200)
    # Vincular Google
    p = os.urandom(16).hex(); bien("preparar pide sesión", fn("entrar", {"accion": "preparar", "pareo": p})[0] == 401)
    bien("preparar", fn("entrar", {"accion": "preparar", "pareo": p}, T)[0] == 200); bien("nadie pisa un pase", fn("entrar", {"accion": "preparar", "pareo": p}, T)[0] == 409)
    bien("sigue pendiente", fn("entrar", {"accion": "recoger", "pareo": p})[1].get("pendiente") is True)
    bien("código por correo apagado", fn("entrar", {"accion": "codigo", "correo": "a@example.com"})[0] == 503)
    # Importar y pegar
    # Otros correos
    bien("correo pide sesión", fn("correo", {"accion": "estados"})[0] == 401)
    c, r = fn("correo", {"accion": "conectar", "correo": "prueba@hotmail.com", "clave": "x"}, T); bien("hotmail explica qué usar", c == 400 and "Outlook" in r["error"], r)
    c, r = fn("correo", {"accion": "conectar", "correo": "prueba@midominio-inventado.com", "clave": "x"}, T); bien("dominio propio pide servidor", r.get("falta") == "servidor", r)
    for h in ("127.0.0.1", "db.internal", "localhost"): bien(f"no se conecta a {h}", fn("correo", {"accion": "conectar", "correo": "p@midominio-inventado.com", "clave": "x", "servidor": h}, T)[0] == 400)
    c, r = fn("correo", {"accion": "conectar", "correo": f"noexiste{os.urandom(5).hex()}@aol.com", "clave": "abcdabcdabcdabcd"}, T); bien("contraseña mala se explica (servidor real)", c == 400 and "contraseña de aplicación" in r["error"], r)
    c, r = fn("correo", {"accion": "estados"}, T); bien("sin correo lo dice", c == 400 and "conectarlo" in r["error"], r)
    bien("Microsoft con permiso inventado no entra", fn("correo", {"accion": "microsoft", "code": "x", "estado": "m" + "a" * 32})[0] == 400)
    bien("la contraseña guardada no se puede leer", pide("GET", "/rest/v1/cuentas_correo?select=secreto_cifrado", None, T)[0] in (401, 403))
    c, r = pide("GET", "/rest/v1/cuentas_correo?select=id,correo,estado", None, T); bien("lista mis correos", c == 200 and r == [], r)
    bien("importar pide sesión", fn("importar", {"filas": []})[0] == 401)
    F = [{"f": "2026-12-01", "m": 120.5, "tipo": "compra", "c": "Oxxo Centro"}, {"f": "2026-12-02", "m": 9000, "tipo": "deposito", "c": "Nomina"}, {"f": "2026-12-03", "m": 2500, "tipo": "compra", "c": "PAGO TARJETA DE CREDITO"}, {"f": "mal", "m": 1, "tipo": "compra", "c": "x"}]
    c, r1 = fn("importar", {"filas": F}, T); bien("importa 3", c == 200 and r1["nuevos"] == 3, r1)
    c, r2 = fn("importar", {"filas": F}, T); bien("no repite", c == 200 and r2["nuevos"] == 0 and r2["repetidos"] == 3, r2)
    c, m = pide("GET", "/rest/v1/movimientos?select=c,cat_auto,clave", None, T); bien("pagar la tarjeta no es gasto", {x["c"]: x["cat_auto"] for x in m}.get("PAGO TARJETA DE CREDITO") == "propias", m)
    c, r = fn("importar", {"texto": "BBVA: Compra aprobada por $120.50 en OXXO CENTRO con tu tarjeta *3579 el 01/12/2026"}, T); bien("aviso pegado con fecha se une", r.get("estado") not in ("nuevo", None) and r.get("f") == "2026-12-01", r)
    c, r = fn("importar", {"texto": "Compra por $89.90 en STARBUCKS con tu tarjeta *3579"}, T); bien("aviso pegado nuevo", r.get("estado") == "nuevo" and r.get("m") == 89.9, r)
    bien("código de seguridad se ignora", fn("importar", {"texto": "Tu código es 123456 para compra de $500.00"}, T)[1].get("estado") == "ignorado")
    c, r = fn("importar", {"deshacer": r1["lote"]}, T); bien("deshacer respeta lo confirmado", r.get("quitados") == 2, r)
    import time; t0 = time.time(); G = [{"f": f"2025-{i % 12 + 1:02d}-{i % 28 + 1:02d}", "m": 10 + i % 400, "tipo": "compra", "c": f"Tienda {i % 90}"} for i in range(5000)]
    c, r = fn("importar", {"filas": G}, T); t1 = time.time(); c2, r2 = fn("importar", {"filas": G}, T); bien(f"5,000 de una vez ({t1 - t0:.1f} s y {time.time() - t1:.1f} s)", c == 200 and r["nuevos"] == 5000 and c2 == 200 and r2["nuevos"] == 0, (c, r, c2, r2))
    # Recordatorios: cada quien sólo lo suyo, y un aparato que ya no existe se borra solo
    z = "00000000-0000-0000-0000-000000000000"; B = {"endpoint": "https://fcm.googleapis.com/fcm/send/prueba-" + os.urandom(8).hex(), "p256dh": "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4", "auth": "BTBZMqHH6r4Tts7J_aSIgg"}
    bien("buzón de otro no", pide("POST", "/rest/v1/buzones", {**B, "user_id": z}, T)[0] in (401, 403)); bien("buzón propio", pide("POST", "/rest/v1/buzones", {**B, "user_id": uid}, T)[0] == 200)
    bien("agenda de otro no", pide("POST", "/rest/v1/agendas", {"user_id": z, "items": []}, T)[0] in (401, 403)); bien("agenda propia", pide("POST", "/rest/v1/agendas", {"user_id": uid, "items": [{"f": "2026-12-24", "t": "x"}]}, T)[0] == 200)
    bien("buzones cerrados sin sesión", not (lambda r: r[0] == 200 and r[1])(pide("GET", "/rest/v1/buzones?select=endpoint")))
    bien("recordar pide sesión", fn("recordar", {"prueba": True})[0] == 401); fn("recordar", {"prueba": True}, T)
    bien("aparato muerto se borra", pide("GET", "/rest/v1/buzones?select=endpoint", None, T)[1] == [])
    bien("no se llaman por fuera", pide("POST", "/rest/v1/rpc/importar_movimientos", {"uid": uid, "filas": [], "lote": "z"}, T)[0] in (401, 403, 404))
finally:
    if T: bien("borra la cuenta", fn("borrar-cuenta", {}, T)[0] == 200)
    supa.sql("delete from diccionario where ejemplo ~ '^TIENDA [0-9]+$' and creado > now() - interval '10 minutes'")
    q = supa.sql("select (select count(*) from auth.users where email like '%@cuenta.invalid') u, (select count(*) from auth.webauthn_credentials) l, (select count(*) from auth.users) total, (select count(*) from diccionario where ejemplo ~ '^TIENDA [0-9]+$') dic"); print("quedan:", q)
print("TODO BIEN" if not fallas else f"FALLARON {len(fallas)}: {fallas}")
