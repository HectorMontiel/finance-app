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
