// Correos que no son Gmail: iCloud, Yahoo, AOL, Zoho y otros por IMAP (sólo lectura) y Outlook/Hotmail por Microsoft.
import type { SupabaseClient } from "npm:@supabase/supabase-js@2.45.4";
import PostalMime from "npm:postal-mime@2.4.3";
import { aTexto, cifrarTexto, descifrarTexto } from "./finanzas.ts";
import { type Correo, horaMx } from "./gmail.ts";

export interface FilaBuzon { id: string; user_id: string; tipo: "imap" | "microsoft"; correo: string; servidor: string | null; secreto_cifrado: string; historial_completo: boolean; estado: string }
export interface Pdf { id: string; de: string; asunto: string; f: string; nom: string; kb: number }
export interface Buzon {
  listar(de: string[], dias: number | null): Promise<string[]>;
  traer(ids: string[]): Promise<Correo[]>;
  pdfs(de: string[], dias: number): Promise<Pdf[]>;
  bajar(id: string): Promise<{ de: string; pdf: Uint8Array; texto: string } | null>;
  /** Los .xml adjuntos de los últimos días: ahí llegan las facturas. */
  xmls(dias: number): Promise<Uint8Array[]>;
  cerrar(): void;
}
export class SinPermiso extends Error { clave = true; }

/* ── Qué servidor usa cada correo ───────────────────────────────────────── */
const SERVIDORES: [RegExp, string][] = [
  [/@(icloud|me|mac)\.com$/i, "imap.mail.me.com"], [/@(yahoo\.[a-z.]+|ymail\.com|rocketmail\.com)$/i, "imap.mail.yahoo.com"], [/@aol\.com$/i, "imap.aol.com"],
  [/@(zoho\.com|zohomail\.com)$/i, "imap.zoho.com"], [/@gmx\.(com|net|es)$/i, "imap.gmx.com"], [/@(fastmail\.com|fastmail\.fm)$/i, "imap.fastmail.com"], [/@(prodigy\.net\.mx)$/i, "imap.mail.yahoo.com"],
];
export const servidorDe = (correo: string) => SERVIDORES.find(([re]) => re.test(correo))?.[1] || null;
/** Sólo nombres públicos: nada de direcciones internas. */
export const servidorValido = (h: string) => /^(?=.{4,120}$)([a-z0-9-]+\.)+[a-z]{2,24}$/i.test(h) && !/(^|\.)(localhost|local|internal|lan|home|corp|supabase\.\w+)$/i.test(h);

/* ── IMAP ───────────────────────────────────────────────────────────────── */
const td = new TextDecoder("latin1"), te = new TextEncoder();
const conTope = <T>(p: Promise<T>, ms: number) => { let t = 0; return Promise.race([p, new Promise<never>((_, n) => { t = setTimeout(() => n(new Error("El correo tardó en responder")), ms); })]).finally(() => clearTimeout(t)); };
/** Una respuesta: el texto con «{literal}» sustituido por su número, y los literales aparte. */
interface Resp { t: string; lit: Uint8Array[] }
export class Imap {
  private buf = new Uint8Array(0); private n = 0;
  private c: Deno.TlsConn;
  private constructor(c: Deno.TlsConn) { this.c = c; }
  static async abrir(host: string, usuario: string, clave: string): Promise<Imap> {
    const c = await conTope(Deno.connectTls({ hostname: host, port: 993 }), 10000), i = new Imap(c);
    try {
      await i.linea();
      // En literales: así la contraseña puede traer cualquier carácter.
      await i.manda("LOGIN", [usuario, clave]);
      return i;
    } catch (e) { i.cerrar(); throw /^NO|^BAD/.test(String((e as Error).message)) ? new SinPermiso("Ese correo no aceptó la contraseña. Usa una contraseña de aplicación, no la de siempre.") : e; }
  }
  cerrar() { try { this.c.close(); } catch { /* ya estaba cerrada */ } }
  private async mas() {
    const b = new Uint8Array(65536), n = await conTope(this.c.read(b), 30000);
    if (!n) throw new Error("El correo cerró la conexión");
    const x = new Uint8Array(this.buf.length + n); x.set(this.buf); x.set(b.subarray(0, n), this.buf.length); this.buf = x;
  }
  private async linea(): Promise<string> {
    for (;;) { const i = this.buf.indexOf(10); if (i >= 0) { const l = td.decode(this.buf.subarray(0, i)).replace(/\r$/, ""); this.buf = this.buf.slice(i + 1); return l; } if (this.buf.length > 5e6) throw new Error("Respuesta demasiado larga"); await this.mas(); }
  }
  private async bytes(n: number): Promise<Uint8Array> {
    if (n > 2e7) throw new Error("El archivo es demasiado grande");
    const partes = new Uint8Array(n); let k = Math.min(n, this.buf.length); partes.set(this.buf.subarray(0, k)); this.buf = this.buf.slice(k);
    while (k < n) { const b = new Uint8Array(Math.min(65536, n - k)), r = await conTope(this.c.read(b), 30000); if (!r) throw new Error("El correo cerró la conexión"); partes.set(b.subarray(0, r), k); k += r; }
    return partes;
  }
  private async escribe(s: string) { const b = te.encode(s); for (let i = 0; i < b.length;) i += await this.c.write(b.subarray(i)); }
  /** Manda una orden. `lits` van al final, cada uno como literal. */
  async manda(orden: string, lits: string[] = []): Promise<Resp[]> {
    const tag = "a" + ++this.n, out: Resp[] = [];
    await this.escribe(`${tag} ${orden}`);
    for (const l of lits) {
      await this.escribe(` {${te.encode(l).length}}\r\n`);
      for (;;) { const r = await this.linea(); if (r.startsWith("+")) break; if (r.startsWith(tag)) throw new Error(r.slice(tag.length + 1)); }
      await this.escribe(l);
    }
    await this.escribe("\r\n");
    for (;;) {
      let t = await this.linea(); const lit: Uint8Array[] = []; let m;
      while ((m = t.match(/\{(\d+)\}$/))) { lit.push(await this.bytes(+m[1])); t = t.slice(0, m.index) + `\u0000${lit.length - 1}\u0000` + await this.linea(); }
      if (t.startsWith(tag + " ")) { const r = t.slice(tag.length + 1); if (/^OK/i.test(r)) return out; throw new Error(r); }
      out.push({ t, lit });
    }
  }
}
const MES_I = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const desde = (dias: number) => { const d = new Date(Date.now() - dias * 864e5); return `${d.getUTCDate()}-${MES_I[d.getUTCMonth()]}-${d.getUTCFullYear()}`; };
const comillas = (s: string) => `"${s.replace(/["\\\r\n]/g, "")}"`;
const enTandas = <T>(L: T[], n: number) => Array.from({ length: Math.ceil(L.length / n) }, (_, i) => L.slice(i * n, i * n + n));

async function buzonImap(f: FilaBuzon): Promise<Buzon> {
  const im = await Imap.abrir(f.servidor!, f.correo, await descifrarTexto(f.secreto_cifrado)), pre = f.id.slice(0, 8);
  // Bandeja de entrada y, si hay, archivo. EXAMINE = sólo lectura: ni siquiera los marca como leídos.
  const cajas = ["INBOX"];
  for (const r of await im.manda('LIST "" "*"').catch(() => [] as Resp[])) { const m = r.t.match(/^\* LIST \(([^)]*)\) (?:"[^"]*"|NIL) (.+)$/i); if (m && /\\(Archive|All)\b/i.test(m[1])) cajas.push(m[2].replace(/^"|"$/g, "")); }
  let en = -1;
  const val: string[] = [];
  const caja = async (i: number) => { if (en === i || !cajas[i]) return; const r = await im.manda(`EXAMINE ${comillas(cajas[i])}`); val[i] = r.map((x) => x.t.match(/UIDVALIDITY (\d+)/i)?.[1]).find(Boolean) || "0"; en = i; };
  const partes = (id: string) => { const [, c, v, u] = id.split(":"); return { c: +c, v, u: +u }; };
  const buscar = async (de: string[], dias: number | null) => {
    const out: string[] = [];
    for (let i = 0; i < cajas.length; i++) {
      await caja(i);
      for (let k = 0; k < de.length; k += 10) for (const r of await im.manda(`UID SEARCH ${de.slice(k, k + 10).map((d, n, L) => `${n < L.length - 1 ? "OR " : ""}FROM ${comillas(d)}`).join(" ")}${dias ? ` SINCE ${desde(dias)}` : ""}`)) if (/^\* SEARCH/i.test(r.t)) out.push(...r.t.slice(8).trim().split(/\s+/).filter(Boolean).map((u) => `${pre}:${i}:${val[i]}:${u}`));
    }
    return [...new Set(out)].reverse();
  };
  const porCaja = async (ids: string[], tanda: number, que: string, usar: (id: string, r: Resp) => void | Promise<void>) => {
    for (let i = 0; i < cajas.length; i++) {
      const L = ids.map(partes).filter((x) => x.c === i && x.u > 0); if (!L.length) continue; await caja(i);
      for (const t of enTandas(L.filter((x) => x.v === val[i]), tanda)) for (const r of await im.manda(`UID FETCH ${t.map((x) => x.u).join(",")} (UID INTERNALDATE ${que})`)) { const u = r.t.match(/\bUID (\d+)/i)?.[1]; if (u && /^\* \d+ FETCH/i.test(r.t)) await usar(`${pre}:${i}:${val[i]}:${u}`, r); }
    }
  };
  const llego = (r: Resp) => Date.parse(r.t.match(/INTERNALDATE "([^"]+)"/i)?.[1].trim() || "") || Date.now();
  return {
    listar: buscar,
    async traer(ids) {
      const out: Correo[] = [];
      await porCaja(ids, 10, "BODY.PEEK[]<0.400000>", async (id, r) => { if (!r.lit[0]) return; const m = await PostalMime.parse(r.lit[0]); out.push({ id, asunto: m.subject || "", de: m.from ? `${m.from.name || ""} <${m.from.address || ""}>` : "", texto: [m.html, m.text].map((x) => aTexto(x || "")).sort((a, b) => b.length - a.length)[0], llegada: horaMx(llego(r)) }); });
      return out;
    },
    async pdfs(de, dias) {
      const ids = (await buscar(de, dias)).slice(0, 600), con: string[] = [], out: Pdf[] = [], peso: Record<string, number> = {};
      await porCaja(ids, 100, "RFC822.SIZE BODYSTRUCTURE", (id, r) => { if (/\.pdf|"pdf"/i.test(r.t + r.lit.map((x) => td.decode(x)).join(" "))) { con.push(id); peso[id] = +(r.t.match(/RFC822\.SIZE (\d+)/i)?.[1] || 0); } });
      await porCaja(con, 60, "BODY.PEEK[HEADER.FIELDS (FROM SUBJECT)]", async (id, r) => { const m = await PostalMime.parse(r.lit[0]); out.push({ id, de: m.from?.address || "", asunto: m.subject || "", f: horaMx(llego(r)).slice(0, 10), nom: "", kb: Math.round(peso[id] / 1370) }); });
      return out;
    },
    async bajar(id) {
      let x: { de: string; pdf: Uint8Array; texto: string } | null = null;
      await porCaja([id], 1, "BODY.PEEK[]", async (_i, r) => { const m = await PostalMime.parse(r.lit[0]), a = m.attachments.find((y) => /pdf/i.test(y.mimeType) || /\.pdf$/i.test(y.filename || "")); if (a) x = { de: m.from?.address || "", texto: [m.html, m.text].map((y) => aTexto(y || "")).join(". "), pdf: typeof a.content === "string" ? te.encode(a.content) : new Uint8Array(a.content as ArrayBuffer) }; });
      return x;
    },
    async xmls(dias) {
      // Se miran los nombres de los adjuntos; sólo se abre el mensaje que trae un .xml.
      const ids: string[] = [], con: string[] = [], out: Uint8Array[] = [];
      for (let i = 0; i < cajas.length; i++) { await caja(i); for (const r of await im.manda(`UID SEARCH SINCE ${desde(dias)}`)) if (/^\* SEARCH/i.test(r.t)) ids.push(...r.t.slice(8).trim().split(/\s+/).filter(Boolean).map((u) => `${pre}:${i}:${val[i]}:${u}`)); }
      await porCaja(ids.slice(-3000), 150, "BODYSTRUCTURE", (id, r) => { if (/\.xml"?/i.test(r.t + r.lit.map((x) => td.decode(x)).join(" "))) con.push(id); });
      await porCaja(con.slice(-150), 1, "BODY.PEEK[]", async (_i, r) => { if (!r.lit[0]) return; const m = await PostalMime.parse(r.lit[0]); for (const a of m.attachments) if (/\.xml$/i.test(a.filename || "") && out.length < 300) out.push(typeof a.content === "string" ? te.encode(a.content) : new Uint8Array(a.content as ArrayBuffer)); });
      return out;
    },
    cerrar: () => im.cerrar(),
  };
}

/* ── Outlook, Hotmail, Live y Microsoft 365 ─────────────────────────────── */
export const MS_ALCANCE = "offline_access openid email https://graph.microsoft.com/Mail.Read";
export async function tokenMicrosoft(p: Record<string, string>) {
  const id = Deno.env.get("MS_CLIENT_ID"), sec = Deno.env.get("MS_CLIENT_SECRET");
  if (!id || !sec) throw new Error("Outlook todavía no está disponible");
  const r = await fetch("https://login.microsoftonline.com/common/oauth2/v2.0/token", { method: "POST", body: new URLSearchParams({ client_id: id, client_secret: sec, scope: MS_ALCANCE, ...p }) }), j = await r.json();
  if (!r.ok) throw /invalid_grant|interaction_required/.test(j.error) ? new SinPermiso("Microsoft pidió volver a dar permiso a tu correo.") : new Error("Microsoft no respondió. Intenta otra vez.");
  return j as { access_token: string; refresh_token?: string; id_token?: string };
}
async function graph(at: string, ruta: string, crudo = false, intento = 0): Promise<any> {
  const r = await fetch(ruta.startsWith("https://graph.microsoft.com/") ? ruta : "https://graph.microsoft.com/v1.0/me/" + ruta, { headers: { Authorization: "Bearer " + at, Prefer: 'IdType="ImmutableId", outlook.body-content-type="html"' } });
  if (r.ok) return crudo ? new Uint8Array(await r.arrayBuffer()) : r.json();
  await r.body?.cancel();
  if ((r.status === 429 || r.status >= 500) && intento < 4) { await new Promise((s) => setTimeout(s, Math.min(20, +(r.headers.get("Retry-After") || 2 ** intento)) * 1000)); return graph(at, ruta, crudo, intento + 1); }
  throw r.status === 401 ? new SinPermiso("Microsoft pidió volver a dar permiso a tu correo.") : new Error(`Outlook ${r.status}`);
}
async function buzonMicrosoft(sb: SupabaseClient, f: FilaBuzon): Promise<Buzon> {
  const tk = await tokenMicrosoft({ grant_type: "refresh_token", refresh_token: await descifrarTexto(f.secreto_cifrado) }), at = tk.access_token, pre = f.id.slice(0, 8);
  if (tk.refresh_token) await sb.from("cuentas_correo").update({ secreto_cifrado: await cifrarTexto(tk.refresh_token) }).eq("id", f.id);
  const real = (id: string) => id.slice(pre.length + 1);
  const todos = async (de: string[], dias: number | null, campos: string, extra = "") => {
    const out: any[] = [];
    for (let k = 0; k < de.length; k += 12) {
      // $search no se combina con $filter: la fecha va dentro de la búsqueda.
      let u: string | null = `messages?$search=${encodeURIComponent(`"(${de.slice(k, k + 12).map((d) => `from:${d}`).join(" OR ")})${extra}${dias ? ` AND received>=${new Date(Date.now() - dias * 864e5).toISOString().slice(0, 10)}` : ""}"`)}&$top=250&$select=${campos}`;
      for (let i = 0; u && i < 12; i++) { const j: any = await graph(at, u); out.push(...j.value); u = j["@odata.nextLink"] || null; }
    }
    return [...new Map(out.map((x) => [x.id, x])).values()];
  };
  return {
    listar: async (de, dias) => (await todos(de, dias, "id")).map((x) => `${pre}:${x.id}`),
    async traer(ids) {
      const out: Correo[] = [], cola = [...ids];
      await Promise.all(Array.from({ length: 4 }, async () => { while (cola.length) { const id = cola.shift()!; try { const m = await graph(at, `messages/${encodeURIComponent(real(id))}?$select=subject,from,body,receivedDateTime`); out.push({ id, asunto: m.subject || "", de: `${m.from?.emailAddress?.name || ""} <${m.from?.emailAddress?.address || ""}>`, texto: aTexto(m.body?.content || ""), llegada: horaMx(Date.parse(m.receivedDateTime)) }); } catch (e) { if ((e as SinPermiso).clave) throw e; } } }));
      return out;
    },
    pdfs: async (de, dias) => (await todos(de, dias, "id,subject,from,receivedDateTime", " AND hasAttachments:true")).map((m) => ({ id: `${pre}:${m.id}`, de: m.from?.emailAddress?.address || "", asunto: m.subject || "", f: horaMx(Date.parse(m.receivedDateTime)).slice(0, 10), nom: "", kb: 0 })),
    async bajar(id) {
      const m = await graph(at, `messages/${encodeURIComponent(real(id))}?$select=from,body`), a = (await graph(at, `messages/${encodeURIComponent(real(id))}/attachments?$select=id,name,contentType,size`)).value.find((x: any) => /pdf/i.test(x.contentType || "") || /\.pdf$/i.test(x.name || ""));
      if (!a || a.size > 1e7) return null;
      return { de: m.from?.emailAddress?.address || "", texto: aTexto(m.body?.content || ""), pdf: await graph(at, `messages/${encodeURIComponent(real(id))}/attachments/${encodeURIComponent(a.id)}/$value`, true) };
    },
    async xmls(dias) {
      const out: Uint8Array[] = [], L: any[] = []; let u: string | null = `messages?$search=${encodeURIComponent(`"hasAttachments:true AND (attachment:xml OR cfdi OR factura) AND received>=${new Date(Date.now() - dias * 864e5).toISOString().slice(0, 10)}"`)}&$top=100&$select=id`;
      for (let i = 0; u && i < 6; i++) { const j: any = await graph(at, u); L.push(...j.value); u = j["@odata.nextLink"] || null; }
      for (const m of L.slice(0, 200)) for (const a of (await graph(at, `messages/${encodeURIComponent(m.id)}/attachments?$select=id,name,size`)).value) if (/\.xml$/i.test(a.name || "") && a.size < 4e5) out.push(await graph(at, `messages/${encodeURIComponent(m.id)}/attachments/${encodeURIComponent(a.id)}/$value`, true));
      return out;
    },
    cerrar: () => {},
  };
}
export const abrirBuzon = (sb: SupabaseClient, f: FilaBuzon): Promise<Buzon> => (f.tipo === "microsoft" ? buzonMicrosoft(sb, f) : buzonImap(f));
