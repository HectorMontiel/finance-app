// Lo que el servidor le entrega al robot. Todo inventado.
import test from "node:test"; import assert from "node:assert/strict"; import { registerHooks } from "node:module";
registerHooks({ resolve: (e, c, s) => (e.startsWith("npm:") ? { url: "data:text/javascript,export const createClient=()=>({});export default {}", shortCircuit: true } : s(e, c)) });
// deno-lint-ignore no-explicit-any
(globalThis as any).Deno ??= { env: { get: () => "" } };
const F = await import("../supabase/functions/_comun/facturas.ts");
const f = { f: "2026-12-29", total: "116", datos: { campos: { ticket: "77", "<x>": "malo" }, h: "14:05" } }, fi = { rfc: "EEAA900101AB1", nombre: "ANA EEA", cp: "76000", correo: "ana@example.com", reg: ["605"] };
test("sale completo y limpio, o no sale", () => {
  assert.deepEqual(F.datosRobot(f, fi, "S01", "605"), { campos: { ticket: "77" }, total: "116.00", fecha: "2026-12-29", hora: "14:05", rfc: "EEAA900101AB1", nombre: "ANA EEA", cp: "76000", correo: "ana@example.com", reg: "605", uso: "S01" });
  assert.equal(F.datosRobot(f, fi, "S01", "612"), null); // un régimen que no es suyo
  for (const x of [{ ...fi, rfc: "" }, { ...fi, cp: "7600" }, { ...fi, correo: "" }]) assert.equal(F.datosRobot(f, x, "S01", "605"), null);
  for (const x of [{ ...f, total: 0 }, { ...f, f: null }, { ...f, datos: { campos: {} } }]) assert.equal(F.datosRobot(x, fi, "S01", "605"), null);
});
