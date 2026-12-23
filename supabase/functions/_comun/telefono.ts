// Entiende lo que manda el atajo del iPhone: el pago de Apple Pay o el texto de una notificación.
import { PATRONES } from "./reglas.ts";
import { leerGeneral } from "./general.ts";
import { categorizarRegla, claveDe, type Mov } from "./finanzas.ts";

export type Leido = { estado: "prueba" | "ignorado" | "sin_entender" } | { estado: "rechazado"; m: number; banco: string } | { estado: "mov"; mov: Mov; fuente: "W" | "V" | "N" };

const sinAcento = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const DINERO = /(MXN|USD|EUR|US\$|MX\$|\$|€)\s*(\d[\d.,]*)|(\d[\d.,]*[.,]\d{2})\s*(MXN|USD|EUR|pesos|€)?/i;

/** «$1,234.50», «MX$45», «1.234,50 €» → número. */
export function dinero(s: string): { v: number; moneda?: string; txt: string } | null {
  const x = String(s || "").replace(/\u00a0/g, " ").match(DINERO);
  if (!x) return null;
  let n = (x[2] || x[3]).replace(/[.,]$/, "");
  const coma = n.lastIndexOf(","), punto = n.lastIndexOf(".");
  if (coma > punto && n.length - coma === 3) n = n.replace(/\./g, "").replace(",", ".");
  else n = n.replace(/,/g, "");
  const v = Math.round(parseFloat(n) * 100) / 100;
  const s2 = (x[1] || x[4] || "").toUpperCase();
  const moneda = /USD|US\$/.test(s2) ? "USD" : /EUR|€/.test(s2) ? "EUR" : undefined;
  return v >= 0 ? { v, moneda, txt: x[0] } : null;
}

export function bancoDe(s: string): string | undefined {
  const t = sinAcento(s);
  return /santander|like ?u|unique/.test(t) ? "santander" : /bbva|bancomer/.test(t) ? "bbva" : /banamex|\bjoy\b|costco/.test(t) ? "banamex" : undefined;
}
const limpia = (s: string) => s.replace(/\s+/g, " ").replace(/^[\s.,:;·\-–|]+|[\s.,:;·\-–|]+$/g, "").toUpperCase().slice(0, 60);

const CODIGO = /c[oó]digo|\btoken\b|\bnip\b|contrase|clave (?:de|din[aá]mica|temporal)|no (?:lo |la )?compartas/i;
const RECHAZO = /rechaz|declinad|no (?:se )?(?:pudo|fue|autoriz)|fallid|denegad|sin fondos|insuficiente/i;
const PROMO = /hasta |aprovecha|gana |ganar|disfruta|promoci|descuento|preaprobad|pr[eé]stamo|te prestamos|solicita|contrata|difiere|invierte|sorteo|cup[oó]n/i;
const PAGO_TARJETA = /pago (?:a|de) (?:tu|la) tarjeta|(?:recibimos|recibi[oó]|se recibi[oó]|aplicamos).{0,25}pago|abono a (?:tu|la) tarjeta|fecha l[ií]mite|pago m[ií]nimo/i;
const GASTO = /compra|cargo|consumo|pagaste|compraste|retir|cobro|domicilia|pago (?:realizad|aprobad|exitos|en |por )/i;
const TRANSF = /transfer|spei|dep[oó]sito|abono|recibiste|enviaste/i;
const EN = /(?:\$\s*[\d,.]+\s*(?:MXN|M\.?N\.?|pesos)?|compra|cargo|consumo|pago|compraste|pagaste)\s+(?:en|a)\s+(?!tu |la |\d+ meses|meses)(.{2,60}?)(?=\s+(?:con|el|a las|desde|por|de tu|usando|tarjeta|terminaci|autoriz|fue|se |ha )|[.,;](?:\s|$)|\n|\s*\$|$)/i;
const TJ = new RegExp(PATRONES.G_TJ, "iu");

export function leerTelefono(cuerpo: Record<string, unknown>, via: string, ahora: Date, id: string): Leido {
  const c: Record<string, string> = {};
  for (const [k, v] of Object.entries(cuerpo)) if (v != null) c[sinAcento(k).trim()] = (typeof v === "object" ? JSON.stringify(v) : String(v)).trim().slice(0, 1200);
  const de = (...ks: string[]) => { for (const k of ks) if (c[k]) return c[k]; return ""; };
  const mx = new Date(ahora.getTime() - 6 * 36e5).toISOString(); // hora de México
  const f = mx.slice(0, 10), h = mx.slice(11, 16);
  const armar = (m: number, com: string, tarjeta: string, fuente: "W" | "V", moneda?: string): Leido => {
    const extra: Record<string, string> = {};
    const cartera = tarjeta.replace(/\s+/g, " ").trim().slice(0, 40), banco = bancoDe(tarjeta), tj = tarjeta.match(TJ);
    if (cartera) extra.cartera = cartera;
    if (banco) extra.banco = banco;
    if (moneda) extra.moneda = moneda;
    const nombre = limpia(com);
    if (!nombre) extra.revisar = "comercio";
    const mov: Mov = { id, f, h, m, tipo: "compra", c: nombre || "COMERCIO SIN NOMBRE", tj: tj ? tj[1] || tj[2] : undefined, fmt: fuente, extra };
    mov.cat_auto = categorizarRegla(mov.c);
    mov.clave = claveDe(mov);
    return { estado: "mov", mov, fuente };
  };

  const monto = de("monto", "importe", "cantidad", "amount", "total"), comercio = de("comercio", "merchant", "establecimiento", "nombre", "name");
  const tarjeta = de("tarjeta", "card", "pase", "card or pass"), titulo = de("titulo", "title"), sub = de("subtitulo", "subtitle");
  const texto = de("texto", "cuerpo", "body", "mensaje", "message", "notificacion", "notification");
  if (!Object.values(c).some(Boolean)) return { estado: "prueba" };

  if (monto || comercio || tarjeta) { // Apple Pay al acercar el teléfono
    const d = dinero(monto) || (/^\d+$/.test(monto) ? { v: +monto, moneda: undefined, txt: monto } : null) || dinero(comercio);
    if (!d) return { estado: "sin_entender" };
    if (!(d.v > 0)) return { estado: "ignorado" }; // torniquetes y pases sin cobro
    return armar(d.v, comercio.replace(d.txt, ""), tarjeta, "W", d.moneda);
  }

  const todo = [titulo, sub, texto].filter(Boolean).join("\n");
  if (/^prueba/i.test(todo)) return { estado: "prueba" };
  if (CODIGO.test(todo)) return { estado: "ignorado" }; // los códigos ni se miran ni se guardan
  const d = dinero(todo);
  if (!d || !(d.v > 0)) return { estado: "ignorado" };

  if (via === "wallet") {
    if (/reembolso|devoluci|refund|pedido|order|recibiste|env[ií]o/i.test(todo)) return { estado: "ignorado" };
    if (RECHAZO.test(todo)) return { estado: "rechazado", m: d.v, banco: bancoDe(todo) || "" };
    const partes = todo.split(/\n|\s[·|]\s/).map((x) => x.replace(d.txt, "").trim()).filter((x) => /[a-z]/i.test(x));
    const t = partes.find((x) => bancoDe(x) || TJ.test(x)) || (partes.length > 1 ? partes[0] : "");
    return armar(d.v, partes.find((x) => x !== t) || "", t, "V", d.moneda);
  }

  const banco = ["santander", "bbva", "banamex"].includes(via) ? via : bancoDe(todo);
  if (RECHAZO.test(todo)) return GASTO.test(todo) ? { estado: "rechazado", m: d.v, banco: banco || "" } : { estado: "ignorado" };
  const conTarjeta = TJ.test(todo);
  if ((PROMO.test(todo) && !conTarjeta) || PAGO_TARJETA.test(todo) || !GASTO.test(todo)) return { estado: "ignorado" };
  // Transferencias y depósitos ya llegan por correo; aquí sólo interesan compras y retiros.
  if (TRANSF.test(todo) && !/compra|retir/i.test(todo)) return { estado: "ignorado" };
  const plano = todo.replace(/\s*\n\s*/g, ". ").replace(/\.\.\s/g, ". ");
  const g = leerGeneral(plano, titulo, `${f} ${h}`);
  if (!g) return { estado: "sin_entender" };
  const retiro = /retir/i.test(todo) && !/compra/i.test(todo);
  const extra: Record<string, string> = {};
  const lugar = retiro ? "RETIRO EN CAJERO" : limpia(plano.match(EN)?.[1] || (g.c === "COMERCIO SIN NOMBRE" ? "" : g.c));
  const duda = (g.extra.revisar || "").split(",").filter((x) => x && x !== "fecha" && x !== "tipo" && x !== "comercio");
  if (!lugar) duda.push("comercio");
  if (duda.length) Object.assign(extra, { revisar: duda.join(","), montos: g.extra.montos || g.m.toFixed(2), texto: plano.slice(0, 400) });
  if (banco) extra.banco = banco;
  if (d.moneda) extra.moneda = d.moneda;
  const mov: Mov = { id, f, h, m: g.m, tipo: retiro ? "retiro" : "compra", c: lugar || "COMERCIO SIN NOMBRE", tj: g.tj || undefined, fmt: "N", extra };
  mov.cat_auto = categorizarRegla(mov.c, mov.tipo);
  mov.clave = claveDe(mov);
  return { estado: "mov", mov, fuente: "N" };
}
