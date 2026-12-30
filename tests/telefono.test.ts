// node --test tests/telefono.test.ts   (Node 22+ entiende TypeScript)
import test from "node:test";
import assert from "node:assert/strict";
const { leerTelefono, dinero } = await import("../supabase/functions/_comun/telefono.ts");
const { leerOtro, otroBanco, sinPagosDeTarjeta, tarjetasDe } = await import("../supabase/functions/_comun/bancos.ts");
const AHORA = new Date("2026-12-23T20:05:00Z"); // 14:05 en México
const leer = (c: any, via = "banco") => leerTelefono(c, via, AHORA, "a1") as any;

test("montos en los formatos que escribe el iPhone", () => {
  for (const [s, v] of [["$1,234.50", 1234.5], ["MX$45", 45], ["MXN 45.00", 45], ["1.234,50 €", 1234.5], ["$\u00a089.90", 89.9], ["$0.00", 0]] as any) assert.equal(dinero(s)!.v, v, s);
  assert.equal(dinero("USD 14.50")!.moneda, "USD");
  assert.equal(dinero("OXXO 7 ELEVEN"), null);
});
test("Apple Pay: monto, comercio y tarjeta", () => {
  const r = leer({ monto: "$120.00", comercio: "OXXO Verona", tarjeta: "Joy Banamex" }, "apple_pay");
  assert.equal(r.fuente, "W");
  assert.deepEqual([r.mov.m, r.mov.c, r.mov.f, r.mov.h, r.mov.extra.banco, r.mov.extra.cartera, r.mov.clave], [120, "OXXO VERONA", "2026-12-23", "14:05", "banamex", "Joy Banamex", "C:OXXO VERONA"]);
  assert.equal(r.mov.extra.revisar, undefined);
});
test("probar el atajo sin pago no crea nada; $0 y sin monto tampoco", () => {
  assert.equal(leer({ monto: "", comercio: "", tarjeta: "" }).estado, "prueba");
  assert.equal(leer({}).estado, "prueba");
  assert.equal(leer({ monto: "$0.00", comercio: "METRO", tarjeta: "x" }).estado, "ignorado");
  assert.equal(leer({ monto: "", comercio: "OXXO", tarjeta: "x" }).estado, "sin_entender");
});
test("notificaciones del banco, con varias redacciones", () => {
  const casos: any[] = [
    ["Compra aprobada por $120.00 en OXXO VERONA con tu tarjeta *3579", "bbva", 120, "OXXO VERONA", "3579"],
    ["Compra con tu tarjeta terminación 3579 por $1,250.50 en LIVERPOOL QUERETARO.", "bbva", 1250.5, "LIVERPOOL QUERETARO", "3579"],
    ["Realizaste una compra por $89.90 MXN en STARBUCKS con tu tarjeta terminación 5591.", "banamex", 89.9, "STARBUCKS", "5591"],
    ["Compraste en AMAZON MX por $345.00 con tu tarjeta **3579", "bbva", 345, "AMAZON MX", "3579"],
    ["Pagaste $56 en 7 ELEVEN con tu tarjeta **3579", "bbva", 56, "7 ELEVEN", "3579"],
  ];
  for (const [t, via, m, c, tj] of casos) {
    const r = leer({ texto: t }, via);
    assert.equal(r.estado, "mov", t);
    assert.deepEqual([r.mov.m, r.mov.c, r.mov.tj, r.mov.tipo, r.mov.extra.banco, r.mov.extra.revisar], [m, c, tj, "compra", via, undefined], t);
  }
  const x = leer({ titulo: "Retiro de efectivo", texto: "Retiraste $600.00 en cajero con tu tarjeta *3579" }, "bbva");
  assert.deepEqual([x.mov.tipo, x.mov.m], ["retiro", 600]);
});
test("si no dice el comercio se guarda y se pide confirmar", () => {
  const r = leer({ texto: "Compra realizada por $77.00 con tu tarjeta *3579" }, "bbva");
  assert.equal(r.mov.m, 77); assert.match(r.mov.extra.revisar, /comercio/);
});
test("códigos, publicidad, pagos a la tarjeta y transferencias no cuentan", () => {
  for (const t of ["Tu código es 482913 para autorizar una compra por $500.00", "Aprovecha: hasta $5,000 de descuento en tu próxima compra", "Recibimos tu pago por $2,000.00 a tu tarjeta de crédito *3579", "Transferencia enviada por $400.00 a SANTANDER", "Tienes un préstamo preaprobado de $80,000", "Hola"])
    assert.equal(leer({ texto: t }, "bbva").estado, "ignorado", t);
});
test("compra rechazada", () => {
  const r = leer({ texto: "Tu compra por $120.00 en OXXO fue rechazada" }, "bbva");
  assert.deepEqual([r.estado, r.m, r.banco], ["rechazado", 120, "bbva"]);
});
test("notificación de Wallet", () => {
  for (const c of [{ titulo: "Joy Banamex", subtitulo: "Spotify", texto: "$139.00" }, { texto: "Joy Banamex\nSpotify\n$139.00" }]) {
    const r = leer(c, "wallet");
    assert.deepEqual([r.fuente, r.mov.m, r.mov.c, r.mov.extra.cartera], ["V", 139, "SPOTIFY", "Joy Banamex"]);
  }
});

const PIE = " Protege tus cuentas Nunca compartas con nadie";
const joy = (m: string, tipo = "Depósito") => leerOtro("banamex", `Nov 08, 2026 01:01:02 PM Se realizó la siguiente operación: Depósito a cuenta o tarjeta PERSONA JOY BANAMEX**791 Detalle de la operación Monto $ ${m} Medio SPEI Fecha y hora 08 Noviembre 2026 / 13:01:02 No. Autorización 1 Fecha límite de pago 06 Diciembre 2026${PIE}`, "d", tipo + " a Cuenta o Tarjeta Banamex", "2026-11-08 13:01");
const ret = (m: string, est = "") => leerOtro("banamex", `Se realizó la siguiente operación: Retiro/Compra PERSONA Cheques M.N. ***709 Detalle de la operación Monto $ ${m} M.N. ${est}Fecha y hora 08 Noviembre 2026 / 13:00:00 Estatus Exitoso No. Autorización 2${PIE}`, "r", "Retiro/Compra con cuenta Banamex", "2026-11-08 13:01");
test("Banamex: compra, pago de la tarjeta y retiro", () => {
  const c = ret("250.00", "Establecimiento AMAZON.COM SEATTLE US ").movs[0];
  assert.deepEqual([c.tipo, c.m, c.c, c.tj, c.f, c.h], ["compra", 250, "AMAZON.COM SEATTLE US", "709", "2026-11-08", "13:00"]);
  assert.equal(ret("0.00", "Establecimiento AMAZON.COM ").movs.length, 0);
  assert.equal(sinPagosDeTarjeta([ret("2,500.00"), joy("2,500.00")]).length, 0);
  assert.equal(sinPagosDeTarjeta([ret("900.00"), joy("2,500.00")])[0].extra!.revisar, "tipo");
});
test("BBVA: retiro con comisión, y remitentes falsos", () => {
  const r = leerOtro("bbva", "Importe: $600.00 Detalles de operación Cuenta de retiro: **3579 Fecha de operación: 2026-10-31 Hora de operación: 20:57 Comisión: $48.72", "b", "Realizaste un retiro de efectivo de tu tarjeta de crédito", "2026-10-31 20:57").movs;
  assert.deepEqual(r.map((x) => [x.tipo, x.m, x.tj, x.h]), [["retiro", 600, "3579", "20:57"], ["compra", 48.72, "3579", "20:57"]]);
  assert.equal(otroBanco("BBVA <clientes@bbva.mx.falso.com>"), null);
  assert.equal(otroBanco("Banamex <notificaciones@banamex.com>"), "banamex");
});
test("reconoce las tarjetas que mencionan los correos", () => {
  assert.deepEqual(tarjetasDe("banamex", "Depósito a cuenta o tarjeta PERSONA JOY BANAMEX**791 Detalle de la operación"), { "791": { banco: "banamex", tipo: "credito", n: "Joy" } });
  assert.deepEqual(tarjetasDe("bbva", "Tu tarjeta TARJETA AZUL BB terminación 3579 ha sido activada"), { "3579": { banco: "bbva", tipo: "credito", n: "Azul" } });
  assert.deepEqual(tarjetasDe("banamex", "JOY BANAMEX **731 Detalle de la operación Operación Activación de tarjeta Digital"), {});
  assert.deepEqual(tarjetasDe("banamex", "MICUENTA ***994 Te enviamos la versión"), {});
  assert.deepEqual(Object.keys(tarjetasDe("banamex", "Producto MICUENTA AHORRO ** 710 Tarjeta Protege")), ["710"]);
  assert.deepEqual(tarjetasDe("bbva", "Aprovecha tu tarjeta"), {});
});
test("el atajo de avisos manda el texto repetido y con saltos", () => {
  const t = "Compra aprobada por $120.00 en OXXO VERONA con tu tarjeta *3579";
  for (const x of [`${t}\n${t}`, `${t}\n`, `\n${t}`]) { const r = leer({ texto: x }); assert.deepEqual([r.mov.m, r.mov.c, r.mov.tj, r.mov.extra.revisar], [120, "OXXO VERONA", "3579", undefined]); }
  assert.equal(leer({ texto: "\n" }).estado, "prueba");
});
test("avisos REALES de Banamex y Wallet (23-dic-2026), como los junta el atajo", () => {
  const n = leer({ texto: "Notificacion\nRetiro/Compra PAYMNTZ*OPERADORAENTREUER - JOY BANAMEX ADICIONAL 731 monto $ 50.00 el 23/12/26 03:44:53 AM. Auto. 272846" });
  assert.deepEqual([n.fuente, n.mov.m, n.mov.c, n.mov.tj, n.mov.f, n.mov.h, n.mov.cat_auto, n.mov.extra.banco], ["N", 50, "PAYMNTZ*OPERADORAENTREUER", "731", "2026-12-23", "03:44", "apuestas", "banamex"]);
  assert.deepEqual(n.ficha, { banco: "banamex", tipo: "credito", n: "Joy", ad: true });
  assert.equal(leer({ texto: "Retiro/Compra OXXO - MICUENTA DEBITO 710 monto $ 1,250.00 el 23/12/26 01:05:00 PM. Auto. 1" }).mov.h, "13:05");
  for (const via of ["banco", "banamex", "wallet"]) {
    const v = leer({ texto: "Banamex\nSc*novibet\nMXN 50.00" }, via);
    assert.deepEqual([v.fuente, v.mov.c, v.mov.m, v.mov.extra.banco, v.mov.cat_auto], ["V", "SC*NOVIBET", 50, "banamex", "apuestas"], via);
  }
  assert.equal(leer({ texto: "Nu\nCinépolis\n$180.00" }).mov.extra.banco, "nu");
  assert.equal(leer({ texto: "Banamex\nAprovecha hasta 12 meses\n$500.00" }).estado, "ignorado");
  assert.equal(leer({ texto: "Notificacion\nRetiro/Compra rechazada OXXO - JOY BANAMEX 791 monto $ 50.00 el 23/12/26 03:44:53 AM." }).estado, "rechazado");
});
const { comprobar, aTextoPlano } = await import("../supabase/functions/_comun/beneficios.ts");
test("beneficios: en una lista, el porcentaje es del giro que nombra", () => {
  const pag = "El programa de Cashback te devuelve: 6% en farmacias, 5% en restaurantes. " + "x ".repeat(400) + "Tasa: 9% en restaurantes";
  const r = comprobar({ cashback: [{ giro: "farmacias", tasa: 6, frase: "6% en farmacias" }, { giro: "super", tasa: 5, frase: "5% en restaurantes" }, { giro: "restaurantes", tasa: 9, frase: "Tasa: 9% en restaurantes" }] }, pag, "2026-12-23");
  assert.deepEqual(r.cashback, [{ giro: "farmacias", tasa: 6 }]);
});
test("beneficios: sólo pasa lo que la página dice", () => {
  const pag = aTextoPlano("<script>9 % cashback en todo</script><p>Recibe 5&nbsp;% de cashback en restaurantes. 2x1 en Cin&eacute;polis, vigencia del 1 de julio de 2026 al 31 de julio de 2027.</p><p>Promo 2024: 10% de bonificación hasta el 31 de diciembre de 2024</p>");
  const r = comprobar({ cashback: [{ giro: "restaurantes", tasa: 5, frase: "Recibe 5 % de cashback en restaurantes" }, { giro: "super", tasa: 5, frase: "Recibe 5 % de cashback en supermercados" }, { giro: "todo", tasa: 9, frase: "9 % cashback en todo" }, { giro: "cine", tasa: 8, frase: "Recibe 5 % de cashback en restaurantes" }],
    promos: [{ texto: "2x1 en Cinépolis", giro: "cine", tasa: null, hasta: "2027-07-31", frase: "2x1 en Cinépolis, vigencia del 1 de julio de 2026" }, { texto: "10% de bonificación", hasta: "2024-12-31", frase: "10% de bonificación hasta el 31 de diciembre de 2024" }, { texto: "3x1 en Cinépolis", frase: "2x1 en Cinépolis, vigencia" }], ventajas: [{ texto: "Sin anualidad", frase: "sin anualidad de por vida" }] }, pag, "2026-12-23");
  assert.deepEqual(r, { cashback: [{ giro: "restaurantes", tasa: 5 }], tope: null, promos: [{ texto: "2x1 en Cinépolis", giro: "cine", tasa: null, hasta: "2027-07-31" }], ventajas: [] });
});
test("atajo único: cada disparador llega por su rama y la prueba vacía sirve", () => {
  const w = leer({ monto: "$82.50", comercio: "OXXO", tarjeta: "Banamex Joy", texto: "OXXO $82.50" });
  assert.equal(w.mov.m, 82.5); assert.equal(w.mov.fmt, "W"); assert.equal(w.mov.c, "OXXO");
  assert.equal(leer({ monto: "", comercio: "", tarjeta: "", texto: "" }).estado, "prueba");
  // Si el iPhone no llenara el monto, se rescata del texto en vez de perder el pago.
  const v = leer({ monto: "", comercio: "", tarjeta: "Banamex", texto: "Banamex\nSc*novibet\nMXN 50.00" });
  assert.equal(v.mov.m, 50);
});
test("Android: Google Wallet, Nu y Mercado Pago traen comercio, monto y banco", () => {
  const w = leer({ titulo: "OXXO Verona", texto: "$82.50 con BBVA •••• 1234", banco: "Google Wallet" }, "cartera");
  assert.deepEqual([w.fuente, w.mov.m, w.mov.c, w.mov.tj, w.mov.extra.banco], ["V", 82.5, "OXXO VERONA", "1234", "bbva"]);
  const en = leer({ titulo: "Starbucks", texto: "MX$95.00 with Visa •••• 4021" }, "cartera");
  assert.deepEqual([en.mov.m, en.mov.c, en.mov.tj], [95, "STARBUCKS", "4021"]);
  assert.equal(leer({ titulo: "Google Pay", texto: "Gana $50 en tu próximo viaje" }, "cartera").estado, "ignorado");
  const nu = leer({ titulo: "Compra aprobada", texto: "Compra de $120.00 en OXXO con tu tarjeta terminación 1234", banco: "Nu" });
  assert.deepEqual([nu.mov.m, nu.mov.c, nu.mov.tj, nu.mov.extra.banco], [120, "OXXO", undefined, "nu"]);
  const mp = leer({ titulo: "Mercado Pago", texto: "Pagaste $ 89.00 a Farmacia Guadalajara", banco: "Mercado Pago" });
  assert.deepEqual([mp.mov.m, mp.mov.c, mp.mov.extra.banco], [89, "FARMACIA GUADALAJARA", "mercadopago"]);
  assert.equal(leer({ texto: "Prueba", banco: "" }).estado, "prueba");
});

test("Nu: el aviso de su app y el de Wallet son de la misma cuenta, con cualquier terminación", () => {
  const f = new Date("2026-12-30T19:10:00Z"), lee = (t: string) => leerTelefono({ texto: t }, "banco", f, "x") as any;
  const a = lee("Compra aprobada por $50.00\nCompraste en PAYMNTZ*OPERADORAX con tu tarjeta con terminación 1234 por $50.00."), b = lee("Nu\nSc*tienda\nMXN 50.00");
  assert.deepEqual([a.mov.m, a.mov.extra.banco, a.mov.extra.cartera, a.mov.tj, a.fuente], [50, "nu", "Nu", undefined, "N"]);
  assert.deepEqual([b.mov.m, b.mov.extra.banco, b.mov.extra.cartera, b.mov.tj, b.fuente], [50, "nu", "Nu", undefined, "V"]);
  assert.equal(lee("Pagaste $120.00 a OXXO\nCon tu tarjeta terminación 1234").mov.extra.banco, undefined);
});

test("Wallet: el mismo aviso sirve para cualquier tarjeta de cualquier banco", () => {
  const f = new Date("2026-12-30T19:10:00Z"), lee = (c: Record<string, string>) => leerTelefono({ monto: "", comercio: "", tarjeta: "", entrada: "", ...c }, "banco", f, "x") as any;
  for (const [t, b] of [["Nu", "nu"], ["HSBC Zero", "hsbc"], ["Stori", "stori"], ["Banorte Oro", "banorte"], ["The Gold Card American Express", "amex"], ["Mi tarjeta rara", undefined]] as [string, string | undefined][]) {
    const r = lee({ banco: "Wallet", texto: `${t}\nCobro Express Pago\nMXN 1,250.00` });
    assert.deepEqual([r.fuente, r.mov.m, r.mov.c, r.mov.extra.cartera, r.mov.extra.banco], ["V", 1250, "COBRO EXPRESS PAGO", t, b]);
  }
  assert.equal(lee({ banco: "Cartera", texto: "Aeroméxico\nTu vuelo sale a las 10:30" }).estado, "ignorado");
  const p = lee({ banco: "Plata", texto: "Compra aprobada\n\nCompra de $89.00 en OXXO" });
  assert.deepEqual([p.fuente, p.mov.m, p.mov.extra.banco], ["N", 89, "plata"]);
  // Si el iPhone sólo entregara el pago en crudo, no se pierde.
  assert.equal(lee({ texto: "\n\n", entrada: "Nu\nOXXO\nMXN 50.00" }).mov.m, 50);
  assert.equal(lee({ texto: "\n\n" }).estado, "prueba");
});
