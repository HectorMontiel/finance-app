import test from "node:test"; import assert from "node:assert/strict";
import { huella } from "../supabase/functions/_comun/huella.ts"; import { esDuplicado } from "../supabase/functions/_comun/finanzas.ts"; import { leerTelefono } from "../supabase/functions/_comun/telefono.ts";
test("folio, rastreo y segundo", () => {
  assert.deepEqual(huella("Compra TIENDA monto $ 50.00 el 23/12/26 03:44:53 PM. Auto. 272846", "15:44"), { aut: "272846", seg: "53" });
  assert.deepEqual(huella("*Hora:* 09:22 hrs *Clave de rastreo:* 085902355570335344 *Concepto", "09:22"), { ras: "085902355570335344" });
  assert.deepEqual(huella("El 30/12/2026 a las 21:56:53 hrs.", "21:56"), { seg: "53" });
  assert.deepEqual(huella("Se autorizó una compra con tu tarjeta. Número de autorización: 004512", "10:00"), { aut: "004512" });
  assert.deepEqual(huella("Te informamos que se autorizó una compra a las 08:00:00", "21:56"), {});
});
test("dos correos iguales: uno sólo si coincide hasta el segundo o el folio", () => {
  const m = (e: Record<string, string>, o = {}) => ({ id: "x", f: "2026-02-15", h: "16:00", m: 960, tipo: "compra", c: "LOSROJOS", tj: "4021", fmt: "C", extra: e, ...o }) as never;
  assert.equal(esDuplicado(m({ seg: "13" }), m({ seg: "40" })), false); assert.equal(esDuplicado(m({ seg: "13" }), m({ seg: "13" })), true); assert.equal(esDuplicado(m({}), m({})), false);
  assert.equal(esDuplicado(m({ aut: "1111" }), m({ aut: "2222" }, { fmt: "A" })), false); assert.equal(esDuplicado(m({ seg: "13" }), m({ seg: "13" }, { fmt: "A" })), true);
});
test("«con tarjeta de crédito» no es un comercio", () => {
  const r = leerTelefono({ texto: "Pagaste $517.00 en con Tarjeta de crédito **4021, el 30/12/2026" }, "santander", new Date("2026-12-31T03:56:00Z"), "a1") as { mov?: { c: string } };
  assert.ok(!/TARJETA/.test(r.mov?.c || "")); 
});
