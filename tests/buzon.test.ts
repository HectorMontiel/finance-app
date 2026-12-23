// Un servidor de correo inventado contra el lector de iCloud/Yahoo. Necesita postal-mime:  POSTAL=<carpeta con node_modules> node --test tests/buzon.test.ts
import test from "node:test"; import assert from "node:assert/strict"; import { registerHooks } from "node:module"; import { pathToFileURL } from "node:url"; import { join } from "node:path";
const base = process.env.POSTAL;
if (!base) test("lector de correo (falta POSTAL)", { skip: true }, () => {});
else {
  registerHooks({ resolve: (e, c, s) => (e.startsWith("npm:postal-mime") ? { url: pathToFileURL(join(base, "node_modules/postal-mime/src/postal-mime.js")).href, shortCircuit: true } : e.startsWith("npm:") ? { url: "data:text/javascript,export const createClient=()=>({})", shortCircuit: true } : s(e, c)) });
  const enc = new TextEncoder(), pdf = "%PDF-1.4 prueba", cruz = "\r\n";
  const aviso = ["From: Banamex <notificaciones@banamex.com>", "Subject: =?UTF-8?Q?Retiro/Compra_autom=C3=A1tica?=", "MIME-Version: 1.0", "Content-Type: text/html; charset=utf-8", "Content-Transfer-Encoding: quoted-printable", "", "<p>Monto $ 125.50 en caf=C3=A9 {12}</p>"].join(cruz);
  const estado = ["From: BBVA <clientes@bbva.mx>", "Subject: Estado de cuenta", "MIME-Version: 1.0", 'Content-Type: multipart/mixed; boundary="x"', "", "--x", "Content-Type: text/plain", "", "Adjunto", "--x", 'Content-Type: application/pdf; name="ec.pdf"', "Content-Transfer-Encoding: base64", "", btoa(pdf), "--x--"].join(cruz);
  const CLAVE = 'a"b\\c ñ', recibido: string[] = [];
  /* Manda todo en pedacitos, para probar que se arma bien aunque llegue cortado. */
  function conexion() {
    let sale = new Uint8Array(0), avisa: (() => void) | null = null, ent = "", espera = 0, tag = "", lits: string[] = [], orden = "";
    const di = (s: string) => { const b = enc.encode(s), x = new Uint8Array(sale.length + b.length); x.set(sale); x.set(b, sale.length); sale = x; avisa?.(); };
    const lit = (s: string) => `{${enc.encode(s).length}}${cruz}${s}`;
    const responde = () => {
      recibido.push(orden);
      if (orden.startsWith("LOGIN")) return di(lits[1] === CLAVE ? `${tag} OK dentro${cruz}` : `${tag} NO [AUTHENTICATIONFAILED] mal${cruz}`);
      if (orden.startsWith("LIST")) di(`* LIST (\\HasNoChildren) "/" "INBOX"${cruz}* LIST (\\HasNoChildren \\Archive) "/" "Mi archivo"${cruz}`);
      if (orden.startsWith("EXAMINE")) di(`* 2 EXISTS${cruz}* OK [UIDVALIDITY 77] ok${cruz}`);
      if (orden.startsWith("UID SEARCH")) di(`* SEARCH${/INBOX/.test(recibido.filter((x) => x.startsWith("EXAMINE")).at(-1)!) ? " 4 9" : ""}${cruz}`);
      if (orden.startsWith("UID FETCH")) for (const u of orden.split(" ")[2].split(",")) {
        const m = u === "9" ? estado : aviso, F = `* ${u} FETCH (UID ${u} INTERNALDATE "05-Nov-2026 09:00:00 +0000" `;
        if (/BODYSTRUCTURE/.test(orden)) di(`${F}RFC822.SIZE ${m.length} BODYSTRUCTURE (${u === "9" ? `("APPLICATION" "PDF" ("NAME" ${lit("ec.pdf")}))` : '"TEXT" "HTML"'}))${cruz}`);
        else if (/HEADER/.test(orden)) di(`${F}BODY[HEADER.FIELDS (FROM SUBJECT)] ${lit(m.split(cruz + cruz)[0] + cruz + cruz)})${cruz}`);
        else di(`${F}BODY[] ${lit(m)})${cruz}`);
      }
      di(`${tag} OK listo${cruz}`);
    };
    setTimeout(() => di(`* OK hola${cruz}`));
    return { close() {}, async read(b: Uint8Array) { while (!sale.length) await new Promise<void>((s) => { avisa = s; }); const n = Math.min(b.length, sale.length, 37); b.set(sale.subarray(0, n)); sale = sale.slice(n); return n; },
      async write(b: Uint8Array) {
        ent += Array.from(b, (x) => String.fromCharCode(x)).join("");
        for (;;) {
          if (espera) { if (ent.length < espera) break; lits.push(new TextDecoder().decode(Uint8Array.from(ent.slice(0, espera), (x) => x.charCodeAt(0)))); ent = ent.slice(espera); espera = 0; continue; }
          const i = ent.indexOf(cruz); if (i < 0) break; const l = ent.slice(0, i); ent = ent.slice(i + 2);
          const m = l.match(/\{(\d+)\}$/); if (/^a\d+ /.test(l)) { tag = l.split(" ")[0]; orden = l.slice(tag.length + 1); lits = []; }
          if (m) { espera = +m[1]; di(`+ sigue${cruz}`); } else responde();
        }
        return b.length;
      } };
  }
  (globalThis as any).Deno = { connectTls: async () => conexion(), env: { get: () => Buffer.alloc(32, 7).toString("base64") } };
  const { abrirBuzon, Imap, servidorDe, servidorValido } = await import("../supabase/functions/_comun/buzon.ts"), { cifrarTexto } = await import("../supabase/functions/_comun/finanzas.ts"), { bancoDe, esEstado } = await import("../supabase/functions/_comun/estados.ts");
  const fila = async (c = CLAVE) => ({ id: "abcd1234-0000", user_id: "u", tipo: "imap" as const, correo: "yo@icloud.com", servidor: "imap.mail.me.com", secreto_cifrado: await cifrarTexto(c), historial_completo: false, estado: "ok" });
  test("busca, lee avisos y baja el PDF, siempre en modo de sólo lectura", async () => {
    const b = await abrirBuzon({} as any, await fila()), ids = await b.listar(["santander"], 30);
    assert.deepEqual(ids, ["abcd1234:0:77:9", "abcd1234:0:77:4"]);
    const [c] = await b.traer(["abcd1234:0:77:4"]);
    assert.deepEqual([c.asunto, c.de, c.texto, c.llegada], ["Retiro/Compra automática", "Banamex <notificaciones@banamex.com>", "Monto $ 125.50 en café {12}", "2026-11-05 03:00"]);
    assert.deepEqual((await b.pdfs(["bbva.mx"], 3650)).map((x) => [x.id, x.de, x.f]), [["abcd1234:0:77:9", "clientes@bbva.mx", "2026-11-05"]]);
    assert.equal(new TextDecoder().decode((await b.bajar("abcd1234:0:77:9"))!.pdf), pdf);
    assert.equal(await b.bajar("abcd1234:0:99:9"), null); // el buzón se rehizo: ese número ya no vale
    assert.ok(!recibido.some((x) => /SELECT|STORE|EXPUNGE|BODY\[/.test(x)));
  });
  test("contraseña mala: lo dice claro", async () => { await assert.rejects(async () => abrirBuzon({} as any, await fila("otra")), (e: any) => e.clave === true && /contraseña de aplicación/.test(e.message)); });
  test("servidores y remitentes", () => {
    assert.equal(servidorDe("a@me.com"), "imap.mail.me.com"); assert.equal(servidorDe("a@yahoo.com.mx"), "imap.mail.yahoo.com"); assert.equal(servidorDe("a@midominio.mx"), null);
    for (const h of ["127.0.0.1", "localhost", "db.internal", "a b.com", "[::1]", "x"]) assert.equal(servidorValido(h), false, h); assert.ok(servidorValido("imap.midominio.com.mx"));
    assert.equal(bancoDe("BBVA <clientes@bbva.mx>"), "bbva"); assert.equal(bancoDe("clientes@bbva.mx <x@malo.com>"), ""); assert.equal(bancoDe("a@nobbva.mx"), ""); assert.ok(!esEstado("Tu contrato", "")); assert.ok(esEstado("Estado de cuenta noviembre", ""));
  });
}
