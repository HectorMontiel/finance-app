import test from "node:test"; import assert from "node:assert/strict";
import { nombresEn, ponerNombres, productoEn } from "../supabase/functions/_comun/nombres.ts";
const uno = (t: string, tj?: string) => nombresEn(t, tj)[0];
test("el banco dice qué tarjeta es", () => {
  assert.deepEqual(uno("Felicidades, tu nueva tarjeta de crédito Santander Fiesta Rewards Oro, terminación 4021 ya está"), { tj: "4021", n: "Fiesta Rewards Oro", nf: 2, tipo: "credito", dig: false });
  assert.deepEqual(uno("Sigue acumulando cashback usando tu tarjeta LikeU. 29/12 compra con tu tarjeta de crédito terminación: **4021.", "4021"), { tj: "4021", tipo: "credito", n: "LikeU", nf: 1 });
  assert.deepEqual(uno("Sigue acumulando cashback usando tu tarjeta de Nómina. Hola 4022 $682.00", "4022"), { tj: "4022", n: "Nómina", nf: 1, tipo: "debito" });
  assert.deepEqual(uno("compra electrónica en el comercio X AIRWAYS con tu tarjeta de Crédito Digital terminación **4023, por"), { tj: "4023", tipo: "credito", dig: true });
  assert.deepEqual(uno("Date más gusto con tu cuenta Nómina. Es el momento. Queremos que saques el máximo de tu tarjeta 4024 y"), { tj: "4024", n: "Nómina", nf: 1, tipo: "debito" });
  assert.equal(uno("tu Tarjeta de Crédito BBVA Azul terminación 4025").n, "Azul"); assert.equal(uno("Tarjeta HSBC 2Now terminación 4026").n, "2Now"); assert.equal(uno("tarjeta de crédito Banorte Oro terminación 4027").n, "Oro");
});
test("un comercio o una promoción no le ponen nombre", () => {
  assert.equal(uno("compra en FIESTA REWARDS ORO SA con tu tarjeta de crédito terminación 4021").n, undefined);
  assert.equal(uno("realizaste una compra en COSTCO con tu tarjeta terminación 4021").n, undefined);
  assert.deepEqual(nombresEn("retiro de tu cuenta terminación 4021"), []);
  assert.deepEqual(nombresEn("Pide tu nueva tarjeta Unique Rewards hoy mismo."), []);
  assert.equal(productoEn("tarjeta de crédito para una compra"), undefined);
});
test("lo más preciso gana y otro banco no la toca", () => {
  let r = ponerNombres({}, "santander", [{ tj: "4021", n: "Nómina", nf: 1, tipo: "debito" }, { tj: "4021", tipo: "debito", dig: true }]); assert.deepEqual(r.fichas["4021"], { banco: "santander", tipo: "debito", n: "Nómina", nf: 1, dig: true });
  r = ponerNombres(r.fichas, "santander", [{ tj: "4021", n: "Fiesta Rewards Oro", nf: 2, tipo: "credito", dig: false }, { tj: "4021", n: "LikeU", nf: 1 }]); assert.equal(r.fichas["4021"].n, "Fiesta Rewards Oro"); assert.equal(r.fichas["4021"].dig, false);
  assert.equal(ponerNombres({ 4021: { banco: "bbva", n: "Azul", tipo: "credito" } }, "santander", [{ tj: "4021", n: "LikeU", nf: 2 }]).fichas["4021"].n, "Azul");
  assert.equal(ponerNombres({ 4021: { banco: "banamex", n: "Joy", tipo: "credito" } }, "banamex", [{ tj: "4021", tipo: "debito" }]).fichas["4021"].n, "Joy");
});
