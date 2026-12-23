from ingesta.cifrado import cifrar, descifrar, clave_desde_texto, nueva_clave
from ingesta.categorias import categorizar, es_gasolina
from ingesta.parser import parsear, quitar_duplicados

A = ("Estimado Cliente: Te informamos que se ha realizado una compra en el comercio NMX*NOVIBET con tu "
     "tarjeta de TDC terminación **7531, por un monto de $1,050.00 MXN. El 13/11/2026 a las 13:02:02 hrs. "
     "Atentamente Santander México")
C = ("¡Felicidades! esta compra podría darte hasta $21.06 MXN de cashback en tu cuenta Santander. Te informamos "
     "que se autorizó una compra con tu tarjeta de crédito terminación: 7531 . Monto: $421.30 MXN Comercio: "
     "SUSHI ITTO CENTRO SUR Fecha y hora: 04/11/2026 21:11:33 hrs Cada mes recibirás")
B = ("Autorizamos tu compra por $3,000.00 con tu Tarjeta de Crédito terminación **7531 y has llegado al límite "
     "de tu crédito. Establecimiento: REST BAR FAUNO. Fecha: 09/05/2026.")
T = ("Estimado cliente , realizaste una transferencia de tu cuenta terminación 4597 a la cuenta terminación 0281 "
     "en Mercado Pago W . Detalles de la operación Importe: $3,000.01 MXP Fecha: 13/11/2026 Hora: 10:06 hrs "
     "Referencia: 4801485 ¿No reconoces esta operación?")
E = ("estimado cliente , recibiste vía SPEI un abono por $500.00 MXN a tu cuenta terminación 4597 . Detalle de la "
     "operación Fecha: 12/11/2026 Hora: 07:30 hrs Banco emisor: BANAMEX Cuenta origen: 8111 Clave de rastreo: "
     "0859017 Concepto de pago: deposito El depósito ya se encuentra disponible")
R = ("NOTIFICACION DE RETIRO SIN TARJETA EN ATM. Apreciable cliente: Le informamos que el 12/11/2026 a las 17:40 "
     "hrs. se realizó un retiro de efectivo sin tarjeta por la cantidad de $300.00 pesos de su cuenta terminación 750 .")


def test_compra_a():
    m = parsear(A, "a1", "Pago/Compra con Tarjeta Santander")
    assert (m.f, m.h, m.m, m.tj, m.c, m.tipo, m.fmt) == ("2026-11-13", "13:02", 1050.0, "7531", "NMX*NOVIBET", "compra", "A")
    assert m.cat == "apuestas"


def test_compra_c_y_b():
    c = parsear(C, "c1", "Tu compra ha sido registrada.")
    assert (c.f, c.h, c.m, c.tj, c.c, c.fmt) == ("2026-11-04", "21:11", 421.30, "7531", "SUSHI ITTO CENTRO SUR", "C")
    assert c.cat == "comida"
    b = parsear(B, "b1", "Autorización por encima del límite")
    assert (b.f, b.m, b.c, b.fmt) == ("2026-05-09", 3000.0, "REST BAR FAUNO", "B")


def test_transferencia_deposito_retiro():
    t = parsear(T, "t1", "Confirmación de transferencia")
    assert (t.tipo, t.m, t.f, t.h, t.c, t.tj) == ("transferencia", 3000.01, "2026-11-13", "10:06", "MERCADO PAGO W ·0281", "4597")
    e = parsear(E, "e1", "Has recibido un depósito a tu cuenta")
    assert (e.tipo, e.m, e.c, e.tj, e.cat) == ("deposito", 500.0, "BANAMEX ·8111", "4597", "ingreso")
    r = parsear(R, "r1", "NOTIFICACION DE RETIRO SIN TARJETA EN ATM.")
    assert (r.tipo, r.m, r.h, r.tj, r.cat) == ("retiro", 300.0, "17:40", "750", "efectivo")


def test_pago_de_tarjeta_no_cuenta():
    assert parsear("Le informamos que recibimos su solicitud para pagar su tarjeta", "p", "Pago de tarjeta de crédito propias.") is None


def test_duplicados():
    a = {"id": "1", "f": "2026-11-04", "h": "21:11", "m": 421.3, "tj": "7531", "tipo": "compra", "c": "SUSHI", "fmt": "A"}
    c = {"id": "2", "f": "2026-11-04", "h": "21:12", "m": 421.3, "tj": "7531", "tipo": "compra", "c": "SUSHI", "fmt": "C"}
    b = {"id": "3", "f": "2026-11-04", "m": 421.3, "tj": "7531", "tipo": "compra", "c": "SUSHI", "fmt": "B"}
    # dos apuestas iguales con correo A a 3 minutos: son dos compras
    x1 = {"id": "4", "f": "2026-11-13", "h": "12:59", "m": 50.0, "tj": "7531", "tipo": "compra", "c": "NOVIBET", "fmt": "A"}
    x2 = {"id": "5", "f": "2026-11-13", "h": "13:02", "m": 50.0, "tj": "7531", "tipo": "compra", "c": "NOVIBET", "fmt": "A"}
    r = quitar_duplicados([c, a, b, x1, x2])
    assert sorted(x["id"] for x in r) == ["1", "4", "5"]
    assert next(x for x in r if x["id"] == "1")["dup"] == ["2", "3"]
    # un C sin su A se queda
    assert [x["id"] for x in quitar_duplicados([dict(c)])] == ["2"]


def test_categorias():
    assert categorizar("FARM GUADALAJARA 842") == "salud"
    assert categorizar("CONEKTA*PARCO") == "transporte"
    assert categorizar("OXXO CENTRO") == "super"
    assert categorizar("NETFLIX.COM") == "suscripciones"
    assert categorizar("AIRBNB * HMTMJ") == "viajes"
    assert categorizar("ALGO RARO") == "otros"


def test_cifrado_ida_y_vuelta():
    k = nueva_clave()
    clave = clave_desde_texto(k)
    obj = {"movs": [{"c": "ÑANDÚ", "m": 1.5}]}
    assert descifrar(cifrar(obj, clave), clave) == obj


# ── Formatos de dic-2026 y los que antes no se leían (casos reales, sin datos personales) ──
CB = ("esta compra podría darte hasta $$5.69 MXN de cashback en tu cuenta Santander, si cumple los requisitos. ¡CASH BACK BABY! "
      "Te informamos que se autorizó una compra con tu tarjeta de crédito terminación: **7531 . Detalle de la operación "
      "Monto: $94.93 MXN Comercio: FAR GUAD 2828 Fecha y hora: 16/12/2026, 20:54:41 hrs. Cada mes")


def test_monto_nunca_es_el_cashback():
    m = parsear(CB, "n1", "Tu compra ha sido registrada.")
    assert (m.m, m.c, m.f, m.h, m.tj, m.fmt) == (94.93, "FAR GUAD 2828", "2026-12-16", "20:54", "7531", "C")
    # si cambian otra vez el diseño y sólo se reconoce el cashback, mejor no leerlo que inventar el monto
    assert parsear("compra en el comercio OXXO con tu tarjeta, hasta $5.69 MXN de cashback el 16/12/2026", "n2", "Tu compra ha sido registrada.") is None


def test_doble_signo_de_pesos():
    m = parsear("se ha realizado una compra en el comercio NMX*NOVIBET con tu tarjeta de TDC terminación **7531, por un monto de "
                "$$1,250.00 MXN. El 06/12/2026 a las 02:24:18 hrs.", "n3", "Pago/Compra con Tarjeta Santander")
    assert (m.m, m.h, m.fmt) == (1250.0, "02:24", "A")
    t = parsear("realizaste una transferencia de tu cuenta terminación **2468 a la cuenta terminación **9600 en STP . Detalle de la "
                "operación Importe: $$100.00 MXP MXN Fecha: 05/12/2026 Hora: 13:06 hrs hrs. Referencia: 7439931", "n4", "Confirmación de transferencia")
    assert (t.m, t.c, t.tj, t.f, t.h) == (100.0, "STP ·9600", "2468", "2026-12-05", "13:06")


def test_formatos_que_no_se_leian():
    s = parsear("Le informamos que recibimos su solicitud para realizar una transferencia, de su cuenta terminación 2468 , a la cuenta "
                "terminación 6420 en BANAMEX por un importe de $ 90.00 el 20/Ene/2026 a las 09:50 , con la referencia 9634124 .", "n5",
                "Notificación Transferencia Interbancaria a través de SuperMóvil.")
    assert (s.tipo, s.m, s.c, s.f, s.h, s.tj) == ("transferencia", 90.0, "BANAMEX ·6420", "2026-01-20", "09:50", "2468")
    p = parsear("Le informamos que el 30/11/2026 se realizó con éxito el cobro de su domiciliación del servicio PROCREDIT - FINANZIA, S. A. "
                "DE C. V. con cargo a su medio de pago Santander terminación *********750 , por un monto de $5,105.85 pesos.", "n6", "Notificacion por cargo exitoso")
    assert (p.tipo, p.m, p.f, p.cat) == ("compra", 5105.85, "2026-11-30", "servicios")
    r = parsear("Te informamos que se realizó un retiro de efectivo sin tarjeta de tu cuenta terminación 2468, por un monto de $$200.00 MXN. "
                "Detalle de la operación ATM: X99663 Fecha: 19/12/26 Hora: 23:24:44 hrs.", "n7", "Notificación de retiro de efectivo sin tarjeta.")
    assert (r.tipo, r.m, r.f, r.h) == ("retiro", 200.0, "2026-12-19", "23:24")
    viejo = parsear("Le informamos que el 19/12/2026 a las 23:24 hrs. se realizó un retiro de efectivo sin tarjeta por la cantidad de $200.00 "
                    "pesos de su cuenta terminación 750 .", "n8", "NOTIFICACION DE RETIRO SIN TARJETA EN ATM.")
    assert len(quitar_duplicados([r.a_dict(), viejo.a_dict()])) == 1
    assert parsear("no pudo efectuarse por FONDOS INSUFICIENTES por un monto de $5,198.86 pesos", "n9", "Notificacion por cargo fallido") is None


# ── Lector general: diseños que Santander nunca ha usado ──
OPER = "Santander <notificacion@operaciones.santander.com.mx>"


def leer_nuevo(texto, asunto="Un asunto que nunca habíamos visto", llegada="2026-12-22 20:21", de=OPER):
    return parsear(texto, "g", asunto, llegada, de)


def test_disenos_nuevos_se_leen_bien():
    for t in ("Usaste tu tarjeta •••• 7531. Compra realizada Importe $ 300.00 MXN Establecimiento: GAS FGS GASOL Fecha: 22 de diciembre de 2026 20:20 h Tu saldo disponible: $8,520.00",
              "¡Listo! Tu compra por $300.00 fue aprobada. Comercio GAS FGS GASOL Tarjeta terminación 7531 22-dic-2026, 20:20 Ganaste $15.00 de cashback",
              "Podrías recibir hasta $$ 15.00 MXN de cash back. Detalle: Total pagado: $$ 300.00 MXN Lugar: GAS FGS GASOL Tarjeta: ****7531 Día: 22/12/2026 Hora: 20:20:09",
              "Se registró un cargo por 300.00 MXN en GAS FGS GASOL con tu tarjeta terminada en 7531 el 22/12/2026 a las 20:20. Límite de crédito $15,000.00",
              "Aviso de operación Tipo: Compra exitosa Monto de la operación: 300.00 Negocio: GAS FGS GASOL Cuenta: *7531 Fecha y hora: 2026-12-22 20:20"):
        m = leer_nuevo(t)
        assert (m.m, m.f, m.h, m.tj, m.c, m.tipo, m.cat) == (300.0, "2026-12-22", "20:20", "7531", "GAS FGS GASOL", "compra", "transporte"), t
        assert "revisar" not in m.extra, t
    t = leer_nuevo("Transferiste $400.00 desde tu cuenta •2468 a la cuenta •0022 de BBVA MEXICO. Fecha: 22 de diciembre de 2026, 19:04 h. Comisión $5.00")
    assert (t.tipo, t.m, t.c, t.tj) == ("transferencia", 400.0, "BBVA MEXICO ·0022", "2468")


def test_si_hay_duda_se_guarda_para_confirmar():
    m = leer_nuevo("Tuviste actividad en tu tarjeta •7531: $120.00 y $300.00 en OXXO, 22/12/2026")
    assert m.m == 300.0 and "monto" in m.extra["revisar"] and m.extra["montos"] == "120.00|300.00" and "OXXO" in m.extra["texto"]


def test_publicidad_y_correos_falsos_no_entran():
    promo = "Tu compra por $5,000.00 a meses con tu tarjeta terminación 7531: paga hasta $2,000 de bonificación"
    assert leer_nuevo("Compra desde $2,000 pesos y obtén 3 meses sin intereses. Vigencia 22/12/2026", "Tu súper", de="Santander <clientes@envios.santander.com.mx>") is None
    assert leer_nuevo(promo, "Tu compra ha sido registrada", de="Santander <santander@premios-mx.com>") is None
    assert leer_nuevo("no se pudo completar tu compra por $300.00 en OXXO con tu tarjeta terminación 7531 el 22/12/2026", "Aviso") is None


def test_gasolineras():
    for c in ("GAS FGS GASOL", "SERVICIO PONIENTE", "M.N. ESTACION SAN ANDRES 2", "PMX*GAS JANTTLCO 11935", "OXXO GAS SAN PEDRO QRF", "PETRUM LEON GUZ", "QUADRUM GAS", "SERV SATELITE"):
        assert es_gasolina(c) and categorizar(c) == "transporte", c
    for c in ("OXXO CENTRO", "GAS NATURAL MEXICO", "ZETA GAS", "GASTRONOMIA MX", "OXXO PETROMEX QRO", "CLIP MX*SERV CONTRA PU"):
        assert not es_gasolina(c), c


def test_medianoche_de_supermovil():
    m = parsear("recibimos su solicitud para realizar una transferencia, de su cuenta terminación 2468 , a la cuenta terminación 6420 en BANAMEX "
                "por un importe de $ 90.00 el 20/Ene/2026 a las 24:10 , con la referencia 9634124 .", "h", "Notificación Transferencia")
    assert m.h == "00:10"


def test_cashback_de_cada_diseno():
    a = "¡Felicidades! esta compra podría darte hasta $15.00 MXN de cashback en tu cuenta Santander, si cumple los requisitos. Te informamos que se autorizó una compra con tu tarjeta de crédito terminación: **7531 . Detalle de la operación Monto: $300.00 MXN Comercio: TH PUERTA LA VICTORIA Fecha y hora: 22/12/2026, 20:20:45 hrs."
    b = "¡Felicidades! por esta compra ganarás $10.01 MXN de cashback en tu Cuenta Santander 7531 $1,001.52 MXN COSTCO QUERETARO 31/10/2025 19:55:48 hrs"
    m, n = parsear(a, "a", "Tu compra ha sido registrada."), parsear(b, "b", "Tu compra ha sido registrada.")
    assert (m.m, m.extra["cb"]) == (300.0, "15.00") and (n.m, n.extra["cb"]) == (1001.52, "10.01")
    # Un cashback que no cuadra con el monto no se cree
    assert "cb" not in parsear(a.replace("$15.00", "$290.00"), "c", "Tu compra ha sido registrada.").extra


def test_el_cashback_no_se_pierde_al_quitar_duplicados():
    base = {"f": "2026-12-22", "h": "20:20", "m": 300.0, "tipo": "compra", "c": "TH", "tj": "7531"}
    r = quitar_duplicados([{**base, "id": "1", "fmt": "A"}, {**base, "id": "2", "fmt": "C", "extra": {"cb": "15.00"}}])
    assert len(r) == 1 and r[0]["extra"]["cb"] == "15.00"


def test_remitente_falso_que_empieza_como_el_banco():
    from ingesta import general
    assert general._G_BANCO.search("Santander <avisos@operaciones.santander.com.mx>")
    assert not general._G_BANCO.search("Santander <avisos@santander.com.mx.falso.com>")
