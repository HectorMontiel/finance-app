// Lógica compartida de Mis Finanzas para las funciones de Supabase.
// Los patrones vienen de reglas.ts (generado desde ingesta/ en Python).
import { ASUNTOS, PATRONES, REGLAS } from "./reglas.ts";
import { asuntoConocido, esAviso, esDelBanco, leerGeneral, montos } from "./general.ts";
export { sinEntender } from "./general.ts";

const RX: Record<string, RegExp> = Object.fromEntries(
  Object.entries(PATRONES).map(([k, p]) => [k, new RegExp(p, "iu")]),
);
const REGLAS_RX: [RegExp, string][] = REGLAS.map(([p, c]) => [new RegExp(p, "iu"), c]);

export interface Mov {
  id: string; f: string; h?: string; m: number; tipo: string; c: string;
  tj?: string; cat_auto?: string; fmt?: string; extra?: Record<string, string>; clave?: string; dup?: string[];
}

/** Avisos conocidos que a propósito no son un movimiento. */
const noEsMovimiento = (asunto: string) => /referencia de retiro|cancelaci[oó]n de retiro|cargo fallido|propias|bloqueo/i.test(asunto);

/**
 * Qué correos se piden a Gmail.
 * - Lo reciente: TODO lo que mande Santander, con cualquier asunto (la publicidad se descarta después).
 * - Historial completo: por asunto conocido y, aparte, todo lo de los remitentes de operaciones.
 */
export function consultasGmail(dias: number | null): string[] {
  if (dias) return [`from:santander newer_than:${dias}d`];
  return [`from:santander (${ASUNTOS.map((a) => `subject:"${a}"`).join(" OR ")})`, "from:operaciones.santander.com.mx", "from:notificaciones.santander.com.mx"];
}

const ENT: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
export function aTexto(raw: string): string {
  let s = raw.replace(/<(style|script)[^>]*>[\s\S]*?<\/\1>/gi, " ");
  s = s.replace(/<br\s*\/?>|<\/p>|<\/div>|<\/td>|<\/tr>/gi, " ").replace(/<[^>]+>/g, " ");
  s = s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === "#") return String.fromCodePoint(e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
    const nombres: Record<string, string> = { ...ENT, aacute: "á", eacute: "é", iacute: "í", oacute: "ó", uacute: "ú", ntilde: "ñ", Aacute: "Á", Eacute: "É", Iacute: "Í", Oacute: "Ó", Uacute: "Ú", Ntilde: "Ñ", iexcl: "¡", iquest: "¿", bull: "•" };
    return nombres[e] ?? m;
  });
  return s.replace(/ /g, " ").replace(/\s+/g, " ").trim();
}

const monto = (s: string) => Math.round(parseFloat(s.replace(/,/g, "")) * 100) / 100;
const MES: Record<string, string> = { ene: "01", feb: "02", mar: "03", abr: "04", may: "05", jun: "06", jul: "07", ago: "08", sep: "09", set: "09", oct: "10", nov: "11", dic: "12" };
/** 12/05/2026, 12/05/26 o 12/May/2026 → 2026-05-12 */
const fecha = (dmy: string) => {
  const [d, m, y] = dmy.split("/");
  return `${y.length === 2 ? "20" + y : y}-${/^\d+$/.test(m) ? m.padStart(2, "0") : MES[m.slice(0, 3).toLowerCase()]}-${d.padStart(2, "0")}`;
};
const hora = (h?: string) => { if (!h) return ""; const [a, b] = h.split(":"); return `${String(+a % 24).padStart(2, "0")}:${b}`; }; // SuperMóvil escribe «24:10»
const limpia = (c: string) => c.replace(/\s+/g, " ").replace(/^[\s.,:;]+|[\s.,:;]+$/g, "").toUpperCase().slice(0, 60);

export const esGasolina = (c: string) => RX.GASOLINA.test(c || "");
export function categorizarRegla(comercio: string, tipo = "compra"): string {
  if (tipo === "transferencia") return "transferencias";
  if (tipo === "retiro") return "efectivo";
  if (tipo === "deposito") return "ingreso";
  if (esGasolina(comercio)) return "transporte";
  for (const [rx, cat] of REGLAS_RX) if (rx.test(comercio || "")) return cat;
  return "otros";
}

const catServicio = (c: string) => { const k = categorizarRegla(c); return k === "otros" ? "servicios" : k; };

/**
 * 1. Formatos conocidos. 2. Se comprueba que el monto no sea cashback, saldo o límite.
 * 3. Si nada encaja, el lector general, que no depende del diseño del correo.
 * `llegada` («AAAA-MM-DD HH:MM», hora de México) sólo se usa si el correo no trae fecha.
 */
export function parsear(t: string, id: string, asunto = "", llegada = "", de = ""): Mov | null {
  if (de && !esDelBanco(de)) return null;
  const mov = porFormato(t, id, asunto, llegada);
  if (mov && montos(t)[1].includes(mov.m)) return conCashback(mov, t);
  if (!esAviso(de, asuntoConocido(asunto), asunto, t)) return null;
  const g = leerGeneral(t, asunto, llegada);
  if (!g) return null;
  return conCashback({ id, fmt: "G", ...g, extra: Object.keys(g.extra).length ? g.extra : undefined, cat_auto: categorizarRegla(g.c, g.tipo) }, t);
}

/** Cashback que promete el aviso; Santander sólo lo escribe cuando la compra participa. */
function conCashback(mov: Mov, t: string): Mov {
  if (mov.tipo !== "compra") return mov;
  const v = +(t.match(RX.CASHBACK)?.groups?.cb || "0").replace(/,/g, "");
  if (v > 0 && v <= mov.m * 0.35) mov.extra = { ...(mov.extra || {}), cb: v.toFixed(2) };
  return mov;
}

function porFormato(t: string, id: string, asunto = "", llegada = ""): Mov | null {
  const a = asunto.toLowerCase();
  const tl = t.toLowerCase();
  if (a.includes("tarjeta de crédito propias") || a.includes("tarjeta de credito propias")) return null;
  if (noEsMovimiento(a)) return null;

  let x = t.match(RX.DOMI)?.groups;
  if (x) { const c = limpia(x.c); return { id, f: fecha(x.f), m: monto(x.m), tipo: "compra", c, tj: x.tj, cat_auto: catServicio(c), fmt: "P" }; }
  x = t.match(RX.PAGO)?.groups;
  if (x && !x.c.toLowerCase().includes("tarjeta de cr")) {
    const c = limpia("PAGO DE " + x.c);
    return { id, f: fecha(x.f), h: hora(x.h), m: monto(x.m), tipo: "compra", c, tj: x.tj, cat_auto: catServicio(c), fmt: "I" };
  }
  x = t.match(RX.TRANSF2)?.groups;
  if (x) {
    const banco = (x.banco || "CUENTA").replace(/\s+/g, " ").replace(/^[\s().,]+|[\s().,]+$/g, "").toUpperCase();
    const extra: Record<string, string> = { origen: x.origen };
    if (x.ref) extra.ref = x.ref;
    return { id, f: fecha(x.f), h: hora(x.h), m: monto(x.m), tipo: "transferencia", c: `${banco} ·${x.dest.slice(-4)}`, tj: x.origen.slice(-4), cat_auto: "transferencias", fmt: "S", extra };
  }
  x = t.match(RX.RETIRO2)?.groups;
  if (x) return { id, f: fecha(x.f), h: hora(x.h), m: monto(x.m), tipo: "retiro", c: "RETIRO EN CAJERO", tj: x.cuenta.slice(-4), cat_auto: "efectivo", fmt: "Q" };

  if (a.includes("transferencia") || RX.TRANSF.test(t)) {
    const m = t.match(RX.TRANSF);
    if (!m?.groups) return null;
    const g = m.groups;
    const banco = (g.banco || "CUENTA").replace(/\s+/g, " ").trim().toUpperCase();
    const extra: Record<string, string> = { origen: g.origen };
    if (g.ref) extra.ref = g.ref;
    const conc = t.match(RX.TRANSF_CONCEPTO);
    if (conc) extra.concepto = conc[1].trim().slice(0, 60);
    return { id, f: fecha(g.f), h: hora(g.h), m: monto(g.m), tipo: "transferencia", c: `${banco} ·${g.dest.slice(-4)}`, tj: g.origen.slice(-4), cat_auto: "transferencias", fmt: "T", extra };
  }

  if (a.includes("depósito") || a.includes("deposito") || tl.includes("abono por")) {
    const m = t.match(RX.DEPOSITO);
    if (!m?.groups) return null;
    const g = m.groups;
    const banco = t.match(RX.DEP_BANCO), origen = t.match(RX.DEP_ORIGEN), quien = t.match(RX.DEP_ORDENANTE), conc = t.match(RX.DEP_CONCEPTO);
    let nombre = (quien ? quien[1] : banco ? banco[1] : "DEPÓSITO").trim().toUpperCase();
    if (origen) nombre = `${nombre} ·${origen[1].slice(-4)}`;
    const extra: Record<string, string> = {};
    if (conc) extra.concepto = conc[1].trim().slice(0, 60);
    return { id, f: fecha(g.f), h: hora(g.h), m: monto(g.m), tipo: "deposito", c: nombre.slice(0, 60), tj: g.cuenta.slice(-4), cat_auto: "ingreso", fmt: "E", extra };
  }

  if ((a.includes("retiro") && a.includes("atm")) || tl.includes("retiro de efectivo sin tarjeta por")) {
    const m = t.match(RX.RETIRO);
    if (!m?.groups) return null;
    const g = m.groups;
    return { id, f: fecha(g.f), h: hora(g.h), m: monto(g.m), tipo: "retiro", c: "RETIRO SIN TARJETA", tj: g.cuenta.slice(-4), cat_auto: "efectivo", fmt: "R" };
  }

  for (const [fmt, k] of [["A", "A"], ["C", "C"], ["C", "C2"], ["C", "C3"], ["B", "B"]]) {
    const m = t.match(RX[k]);
    if (!m?.groups) continue;
    const g = { ...m.groups };
    if (g.d) g.f = `${g.d.padStart(2, "0")}/${g.mes.padStart(2, "0")}/${g.a}`;
    const mov: Mov = { id, f: fecha(g.f), h: hora(g.h), m: monto(g.m), tipo: "compra", c: limpia(g.c), tj: (g.tj || "").slice(-4), fmt };
    const mon = (g.mon || "MXN").toUpperCase();
    if (!["MXN", "MXP", "M.N."].includes(mon)) mov.extra = { moneda: mon };
    mov.cat_auto = categorizarRegla(mov.c);
    return mov;
  }

  if (a.includes("unique points") && llegada) {
    const u = t.match(RX.UNIQUE)?.groups;
    if (u) {
      const c = limpia(u.c);
      return { id, f: llegada.slice(0, 10), h: llegada.slice(11, 16), m: monto(u.m), tipo: "compra", c, tj: t.match(RX.UNIQUE_TJ)?.[1] || "", cat_auto: categorizarRegla(c), fmt: "U" };
    }
  }

  return null;
}

/* ── Duplicados: Santander manda a veces dos correos DISTINTOS del mismo movimiento ── */
/** Orden = cuál se queda. Dos correos del mismo formato siempre son movimientos distintos. */
export const ORDEN: Record<string, number> = { A: 0, D: 1, C: 2, U: 3, B: 4, T: 0, S: 1, R: 0, Q: 1, G: 8 };
const minutos = (h?: string | null) => (h ? +h.slice(0, 2) * 60 + +h.slice(3, 5) : null);
export function esDuplicado(x: Mov, p: Mov): boolean {
  if (x.tipo !== p.tipo || x.f !== p.f || Math.abs(x.m - p.m) > 0.004) return false;
  const e = x.extra || {}, q = p.extra || {}, igual = (k: string) => !!e[k] && e[k] === q[k], otra = (k: string) => !!e[k] && !!q[k] && e[k] !== q[k];
  if (igual("aut") || igual("ras")) return true;
  if (otra("aut") || otra("ras")) return false; // el banco les dio folio distinto: son dos
  // Mismo formato: sólo es repetido si coincide hasta el segundo; dos cobros iguales nunca caen en el mismo.
  if (x.fmt === p.fmt) return igual("seg") && x.h === p.h && x.c === p.c && (x.tj || "") === (p.tj || "");
  const a = x.tj || "", b = p.tj || "";
  if (a && b && !a.endsWith(b) && !b.endsWith(a) && x.fmt !== "U" && p.fmt !== "U") return false;
  if (x.tipo === "transferencia" && x.c.slice(-4) !== p.c.slice(-4)) return false;
  const t1 = minutos(x.h), t2 = minutos(p.h);
  return t1 == null || t2 == null || Math.abs(t1 - t2) <= 5;
}

/** Llave del diccionario: comercio sin prefijos de pasarela ni números de sucursal. */
export function normComercio(c: string): string {
  const orig = String(c || "").toUpperCase();
  let s = orig.replace(/\s*\*{2,}\d+$/, "");
  s = s.replace(/^(PAYMNTZ|SC|MERCADO ?PAGO|MERPAGO|MP|CLIP ?MX|BPK|CONEKTA|NMX|SQ|STR|LKL|SYSPAGO|PAYPAL|DLO|DL|OPLINEA|ABTS|ZETTLE|SP|IZ|EB|SR|PAYU|OPENPAY|GOFNDME|SIPAY|NETPAY|BZPAY|LUPAY|RESTS?)\s*\*\s*/, "");
  s = s.replace(/^M\.N\.\s+/, "").replace(/[#*]/g, " ").replace(/\b\d+\b/g, " ").replace(/\s+/g, " ").trim();
  return s || orig;
}
export function claveDe(m: Mov): string {
  if (m.tipo === "transferencia") return "T:" + m.c;
  if (m.tipo === "deposito") return "E:" + m.c;
  if (m.tipo === "retiro") return "R:";
  return "C:" + normComercio(m.c);
}

/* ── Cifrado del token de Gmail (AES-256-GCM, llave TOKEN_KEY en base64) ── */
const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u));
const deb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
async function llave(): Promise<CryptoKey> {
  return crypto.subtle.importKey("raw", deb64(Deno.env.get("TOKEN_KEY")!), "AES-GCM", false, ["encrypt", "decrypt"]);
}
export async function cifrarTexto(t: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const c = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await llave(), new TextEncoder().encode(t)));
  return b64(iv) + "." + b64(c);
}
export async function descifrarTexto(s: string): Promise<string> {
  const [iv, c] = s.split(".");
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: deb64(iv) }, await llave(), deb64(c)));
}

export const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
export const json = (d: unknown, status = 200) =>
  new Response(JSON.stringify(d), { status, headers: { ...CORS, "Content-Type": "application/json" } });
