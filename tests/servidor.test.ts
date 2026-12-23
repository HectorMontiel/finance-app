// Entrada con otros correos y facturas del correo: reglas del servidor, sin red. Todo inventado.
import test from "node:test"; import assert from "node:assert/strict"; import { registerHooks } from "node:module";
registerHooks({ resolve: (e, c, s) => (e.startsWith("npm:") ? { url: "data:text/javascript,export const createClient=()=>({});export default {}", shortCircuit: true } : s(e, c)) });
// deno-lint-ignore no-explicit-any
(globalThis as any).Deno ??= { env: { get: () => "" } };
const E = await import("../supabase/functions/_comun/entrada.ts"), F = await import("../supabase/functions/_comun/facturas.ts");
const PER = "9188040d-6c67-4c5b-b112-36a304b66dad";

test("sólo se cree el correo de una cuenta personal de Microsoft", () => {
  assert.equal(E.correoDeMicrosoft({ tid: PER, email: " Ana@Outlook.com " }), "ana@outlook.com");
  assert.equal(E.correoDeMicrosoft({ tid: PER, email: "ana@gmail.com", preferred_username: "ana@hotmail.com.mx" }), "ana@hotmail.com.mx");
  assert.equal(E.correoDeMicrosoft({ tid: "otra-empresa", email: "ana@outlook.com" }), "");
  for (const m of ["ana@gmail.com", "ana@outlook.com.evil.io", "ana@notoutlook.com", "a b@outlook.com", ""]) assert.equal(E.correoDeMicrosoft({ tid: PER, email: m }), "", m);
});
test("el correo tapado no se puede adivinar", () => { for (const c of ["ana@gmail.com", "a@gmail.com", "ab@gmail.com", "nombrelargo@icloud.com"]) { const t = E.taparCorreo(c); assert.ok(t.includes("•") && t.endsWith(c.slice(c.indexOf("@"))) && t !== c, t); } });

const cfdi = (o: Record<string, string> = {}) => `<?xml version="1.0" encoding="UTF-8"?><cfdi:Comprobante xmlns:cfdi="http://www.sat.gob.mx/cfd/4" Version="4.0" Fecha="${o.f ?? "2026-12-20T10:00:00"}" SubTotal="1000" Total="${o.t ?? "1160.00"}" TipoDeComprobante="${o.k ?? "I"}"><cfdi:Emisor Rfc="${o.re ?? "TIE150320QR4"}" Nombre="CAF&#201; &amp; &quot;NUBE&quot;"/><cfdi:Receptor Rfc="${o.rr ?? "EEAA900101AB1"}" UsoCFDI="G03"/><cfdi:Complemento><tfd:TimbreFiscalDigital UUID="${o.u ?? "0aa1bb2c-1111-2222-3333-444455556666"}"/></cfdi:Complemento></cfdi:Comprobante>`;
test("lee la cabecera de la factura", () => {
  assert.deepEqual(F.cabezaCFDI(cfdi()), { uuid: "0AA1BB2C-1111-2222-3333-444455556666", f: "2026-12-20", total: 1160, re: "TIE150320QR4", ne: 'CAFÉ & "NUBE"', rr: "EEAA900101AB1", tipo: "I" });
  for (const x of ["", "<html></html>", cfdi({ u: "no-es" }), cfdi({ f: "ayer" }), cfdi({ t: "x" })]) assert.equal(F.cabezaCFDI(x), null);
});
test("del correo sólo entran compras a tu RFC y una sola vez", async () => {
  // deno-lint-ignore no-explicit-any
  let filas: any[] = []; const sb: any = { from: () => ({ upsert: (L: any[], o: any) => { assert.deepEqual(o, { onConflict: "user_id,uuid", ignoreDuplicates: true }); filas = L; return { select: async () => ({ data: L, error: null }) }; } }) };
  const n = await F.guardarXml(sb, "u1", "EEAA900101AB1", [cfdi(), cfdi(), cfdi({ rr: "OTRA900101AB1", u: "1aa1bb2c-1111-2222-3333-444455556666" }), cfdi({ k: "N", u: "2aa1bb2c-1111-2222-3333-444455556666" }), cfdi({ k: "E", u: "3aa1bb2c-1111-2222-3333-444455556666" }), "basura"], "correo");
  assert.equal(n, 1); assert.equal(filas[0].rfc_receptor, "EEAA900101AB1"); assert.equal(filas[0].user_id, "u1");
  assert.equal(await F.guardarXml(sb, "u1", "NADA900101AB1", [cfdi()], "correo"), 0);
});
test("la pregunta al SAT no se puede alterar", async () => {
  const de = globalThis.fetch; let cuerpo = "", veces = 0;
  globalThis.fetch = (async (_u: string, o: { body: string }) => { veces++; cuerpo = o.body; return new Response("<s:Envelope><a:Estado>Vigente</a:Estado></s:Envelope>"); }) as unknown as typeof fetch;
  try {
    const b = { re: "TIE150320QR4", rr: "EEAA900101AB1", total: 1160, uuid: "0AA1BB2C-1111-2222-3333-444455556666" };
    assert.equal(await F.preguntarSat(b), "Vigente"); assert.ok(cuerpo.includes("?re=TIE150320QR4&rr=EEAA900101AB1&tt=1160.00&id=0AA1BB2C-1111-2222-3333-444455556666"));
    await F.preguntarSat({ ...b, re: "A&B150320QR4" }); assert.ok(cuerpo.includes("?re=A&amp;B150320QR4&rr="));
    const v = veces; for (const m of [{ re: "]]><x>" }, { rr: "" }, { uuid: "1&tt=0" }]) assert.equal(await F.preguntarSat({ ...b, ...m }), ""); assert.equal(veces, v);
  } finally { globalThis.fetch = de; }
});
