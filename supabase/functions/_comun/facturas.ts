// Facturas (CFDI) que llegan al correo y su comprobación en el SAT.
import type { SupabaseClient } from "npm:@supabase/supabase-js@2.45.4";
import { decodificar, gmail, listarIds } from "./gmail.ts";

export interface Cabeza { uuid: string; f: string; total: number; re: string; ne: string; rr: string; tipo: string }
const entidades = (s: string) => s.replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/&amp;/g, "&");
/** Lo indispensable del XML. Lo demás lo lee la app. */
export function cabezaCFDI(xml: string): Cabeza | null {
  if (!/<(?:[\w-]+:)?Comprobante[\s>]/.test(xml)) return null;
  const et = (n: string) => xml.match(new RegExp(`<(?:[\\w-]+:)?${n}(?=[\\s/>])([^>]*)>`))?.[1] || "";
  const at = (t: string, n: string) => entidades(t.match(new RegExp(`(?:^|\\s)${n}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`))?.slice(1).find((x) => x != null) || "");
  const c = et("Comprobante"), e = et("Emisor"), r = et("Receptor"), uuid = at(et("TimbreFiscalDigital"), "UUID").toUpperCase(), f = at(c, "Fecha").slice(0, 10), total = parseFloat(at(c, "Total"));
  if (!/^[0-9A-F]{8}(-[0-9A-F]{4}){3}-[0-9A-F]{12}$/.test(uuid) || !/^\d{4}-\d\d-\d\d$/.test(f) || !(total >= 0) || total > 9_999_999_999) return null;
  return { uuid, f, total, re: at(e, "Rfc").toUpperCase(), ne: at(e, "Nombre").slice(0, 120), rr: at(r, "Rfc").toUpperCase(), tipo: at(c, "TipoDeComprobante") || "I" };
}
export const deBytes = (u: Uint8Array) => { const s = new TextDecoder().decode(u).replace(/^\uFEFF/, ""); return /encoding=["']ISO-8859-1/i.test(s.slice(0, 120)) ? new TextDecoder("latin1").decode(u) : s; };

/** Consulta pública del SAT: ¿la factura existe y está vigente? */
export async function preguntarSat(x: { re: string; rr: string; total: number; uuid: string }): Promise<string> {
  if (![x.re, x.rr].every((r) => /^[A-ZÑ&]{3,4}\d{6}[A-Z\d]{3}$/.test(r)) || !/^[0-9A-F-]{36}$/.test(x.uuid)) return "";
  const c = (r: string) => r.replace(/&/g, "&amp;"); // hay RFC de empresa con «&», que aquí separa los datos
  const q = `?re=${c(x.re)}&rr=${c(x.rr)}&tt=${x.total.toFixed(2)}&id=${x.uuid}`;
  const r = await fetch("https://consultaqr.facturaelectronica.sat.gob.mx/ConsultaCFDIService.svc", { method: "POST", signal: AbortSignal.timeout(20000), headers: { "Content-Type": "text/xml;charset=utf-8", SOAPAction: "http://tempuri.org/IConsultaCFDIService/Consulta" },
    body: `<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:tem="http://tempuri.org/"><soapenv:Header/><soapenv:Body><tem:Consulta><tem:expresionImpresa><![CDATA[${q}]]></tem:expresionImpresa></tem:Consulta></soapenv:Body></soapenv:Envelope>` });
  const t = await r.text(); if (!r.ok) return "";
  return (t.match(/<a:Estado>([^<]+)</)?.[1] || "").slice(0, 30);
}
/** Revisa las que faltan y las recientes que podrían cancelarse. */
export async function comprobar(sb: SupabaseClient, uid: string, max = 12): Promise<number> {
  const hace = (d: number) => new Date(Date.now() - d * 864e5).toISOString();
  const { data } = await sb.from("facturas").select("id,uuid,rfc_emisor,rfc_receptor,total,sat").eq("user_id", uid).eq("estado", "lista").not("uuid", "is", null).or(`sat_f.is.null,and(sat.neq.Vigente,sat.neq.Cancelado,sat_f.lt.${hace(1)}),and(sat.eq.Vigente,sat_f.lt.${hace(30)})`).order("sat_f", { ascending: true, nullsFirst: true }).limit(max);
  let n = 0;
  for (const f of data || []) {
    try { const e = await preguntarSat({ re: f.rfc_emisor || "", rr: f.rfc_receptor || "", total: Number(f.total), uuid: f.uuid }); await sb.from("facturas").update({ sat: e || f.sat || null, sat_f: new Date().toISOString() }).eq("id", f.id); if (e) n++; } catch (e) { console.error("sat", String((e as Error).message || e)); break; }
  }
  return n;
}
/** Guarda las que son tuyas (por tu RFC). Nómina, pagos y notas de crédito no son compras. */
export async function guardarXml(sb: SupabaseClient, uid: string, rfc: string, xmls: string[], origen: string): Promise<number> {
  const F = new Map<string, Record<string, unknown>>();
  for (const xml of xmls) { const c = xml.length < 400_000 ? cabezaCFDI(xml) : null; if (c && c.tipo === "I" && c.rr === rfc) F.set(c.uuid, { user_id: uid, estado: "lista", uuid: c.uuid, f: c.f, total: c.total, comercio: c.ne, rfc_emisor: c.re, rfc_receptor: c.rr, xml, origen }); }
  if (!F.size) return 0;
  const { data, error } = await sb.from("facturas").upsert([...F.values()], { onConflict: "user_id,uuid", ignoreDuplicates: true }).select("id");
  if (error) throw new Error(error.message);
  return data?.length || 0;
}
/** Los XML adjuntos en Gmail. Sólo se abren mensajes con un archivo .xml. */
export async function xmlDeGmail(at: string, ids: string[]): Promise<string[]> {
  const out: string[] = [], cola = [...ids];
  await Promise.all(Array.from({ length: 5 }, async () => {
    while (cola.length) {
      const id = cola.shift()!;
      try {
        // deno-lint-ignore no-explicit-any
        const m = await gmail(at, `messages/${id}?format=full&fields=payload`), P: any[] = []; const andar = (q: any) => { if (/\.xml$/i.test(q?.filename || "")) P.push(q); (q?.parts || []).forEach(andar); }; andar(m.payload);
        for (const p of P.slice(0, 6)) { if ((p.body?.size || 0) > 400_000) continue; const d = p.body?.data || (p.body?.attachmentId ? (await gmail(at, `messages/${id}/attachments/${p.body.attachmentId}`)).data : ""); if (d) out.push(decodificar(d).replace(/^\uFEFF/, "")); }
      } catch (e) { console.error("xml", String((e as Error).message || e)); }
    }
  }));
  return out;
}
export const idsXmlGmail = (at: string, dias: number) => listarIds(at, `has:attachment filename:xml newer_than:${dias}d`);

/** La dirección donde se factura, o "" si no es una de internet. El robot vuelve a comprobarla antes de abrirla. */
export function urlRobot(t: unknown): string {
  try { const u = new URL(String(t || "").trim()); return /^https?:$/.test(u.protocol) && /\.[a-z]{2,}$/i.test(u.hostname) && !u.username && u.href.length <= 300 && !/\.(local|internal|lan)$/i.test(u.hostname) ? u.href : ""; } catch { return ""; }
}
export const sitioDe = (t: unknown) => { const s = String(t || "").toLowerCase().replace(/^www\d?\./, ""); return /^[a-z0-9.-]{4,120}$/.test(s) ? s : ""; };
const LLAVES = new Set(["ticket", "folio", "folioF", "folioV", "idV", "orden", "barras", "tc", "tr", "web", "reserva", "estacion", "tienda", "caja", "cajero", "asiento", "total", "fecha", "hora", "rfc", "nombre", "nombres", "paterno", "materno", "cp", "correo", "reg", "uso"]);
/** Limpia lo que el robot aprendió antes de guardarlo: textos de botones y qué casilla es cada dato, nunca valores. */
// deno-lint-ignore no-explicit-any
export function aprendido(b: any) {
  const s = sitioDe(b?.sitio), L = (x: unknown, ok: (t: string) => boolean) => (Array.isArray(x) && x.length <= 8 && x.every((t) => typeof t === "string" && ok(t)) ? x as string[] : null); if (!s) return null;
  const boton = (t: string) => t.length > 0 && t.length <= 60 && !/\d{4}|@/.test(t), paso = (t: string) => /^http/.test(t) ? !!urlRobot(t) && t.length <= 200 && !/[?&;](ss|sid|token|jsessionid|session)=/i.test(t) : boton(t);
  const M = b.mapa && typeof b.mapa === "object" ? Object.fromEntries(Object.entries(b.mapa).filter(([k, v]) => k.length <= 120 && LLAVES.has(String(v))).slice(0, 30)) : null;
  return { s, ok: typeof b.ok === "boolean" ? b.ok : null, mo: String(b.motivo || "").slice(0, 30) || null, ca: L(b.camino, paso), ma: M && Object.keys(M).length ? M : null, o: L(b.orden, boton) };
}
/** Lo que el robot escribe en la página. Devuelve null si falta algo indispensable. */
// deno-lint-ignore no-explicit-any
export function datosRobot(f: any, fi: any, uso: string, reg: string): Record<string, unknown> | null {
  const t = (x: unknown, n: number) => String(x ?? "").slice(0, n), campos: Record<string, string> = {};
  for (const [k, v] of Object.entries(f?.datos?.campos || {}).slice(0, 20)) if (/^[a-z]{2,10}$/i.test(k) && v) campos[k] = t(v, 60);
  if (!f?.f || !(Number(f.total) > 0) || !Object.keys(campos).length || !fi?.rfc || !fi?.nombre || !/^\d{5}$/.test(fi?.cp || "") || !fi?.correo || !(fi.reg || []).map(String).includes(reg)) return null;
  return { campos, total: Number(f.total).toFixed(2), fecha: t(f.f, 10), hora: t(f.datos?.h, 5), comercio: t(f.comercio, 60), rfc: t(fi.rfc, 13), nombre: t(fi.nombre, 200), cp: fi.cp, correo: t(fi.correo, 120), reg, uso };
}
