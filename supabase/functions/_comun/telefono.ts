// Entiende lo que manda el teléfono (iPhone o Android): el pago de Apple Pay o el texto de una notificación.
import { conHuella, huella } from "./huella.ts";
import { PATRONES } from "./reglas.ts";
import { leerGeneral } from "./general.ts";
import { categorizarRegla, claveDe, type Mov } from "./finanzas.ts";
import { type Ficha, fichaDe, otroBancoDe } from "./tarjetas.ts";

export type Leido = { estado: "prueba" | "ignorado" | "sin_entender" } | { estado: "rechazado"; m: number; banco: string } | { estado: "mov"; mov: Mov; fuente: "W" | "V" | "N"; ficha?: Ficha };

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
// «Retiro/Compra COMERCIO - JOY BANAMEX ADICIONAL 731 monto $ 50.00 el 23/12/26 03:44:53 AM. Auto. 272846»
const BANAMEX = /(retiro\/compra|compra|retiro|cargo)\s+(.{2,70}?)\s+-\s+([a-záéíóúñ0-9 .\/]{2,45}?)\s*[*•]*\s*(\d{3,4})\s+(?:por )?monto\s*(?:de )?\$\s*([\d,]+(?:\.\d{2})?)(?:\s+el\s+(\d{1,2})\/(\d{1,2})\/(\d{2,4})(?:\s+(\d{1,2}):(\d{2})(?::\d{2})?\s*([ap])?)?)?/i;
const SOLO_MONTO = /^(?:MXN|USD|EUR|MX\$|US\$|\$|€)\s*[\d.,]+(?:\s*(?:MXN|USD|EUR))?$/i;
// Nu no dice su nombre: «Compraste en X con tu tarjeta con terminación 1234 por $50.00.»
const DE_NU = /compraste en .{2,70} con tu tarjeta (?:de (?:cr[eé]dito|d[eé]bito) )?con terminaci[oó]n \d{4} por \$/i;
const TJ = new RegExp(PATRONES.G_TJ, "iu");

export function leerTelefono(cuerpo: Record<string, unknown>, via: string, ahora: Date, id: string): Leido {
  const c: Record<string, string> = {};
  for (const [k, v] of Object.entries(cuerpo)) if (v != null) c[sinAcento(k).trim()] = (typeof v === "object" ? JSON.stringify(v) : String(v)).trim().slice(0, 1200);
  const de = (...ks: string[]) => { for (const k of ks) if (c[k]) return c[k]; return ""; };
  const mx = new Date(ahora.getTime() - 6 * 36e5).toISOString(); // hora de México
  const f = mx.slice(0, 10), h = mx.slice(11, 16);
  const armar = (m: number, com: string, tarjeta: string, fuente: "W" | "V", moneda?: string): Leido => {
    const extra: Record<string, string> = {};
    const cartera = tarjeta.replace(/\s+/g, " ").trim().slice(0, 40), banco = bancoDe(tarjeta) || otroBancoDe(tarjeta), tj = tarjeta.match(TJ);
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
  const deApp = de("banco"); // qué app avisó (Android y el atajo de iOS 27)
  const appWallet = /^(?:wallet|cartera|apple wallet)$/i.test(deApp);
  if (!Object.values(c).some(Boolean)) return { estado: "prueba" };

  if (monto || comercio || tarjeta) { // Apple Pay al acercar el teléfono
    const d = dinero(monto) || (/^\d+$/.test(monto) ? { v: +monto, moneda: undefined, txt: monto } : null) || dinero(comercio);
    if (!d && !dinero(texto)) return { estado: "sin_entender" };
    if (d && !(d.v > 0)) return { estado: "ignorado" }; // torniquetes y pases sin cobro
    if (d) return armar(d.v, comercio.replace(d.txt, ""), tarjeta, "W", d.moneda);
  }

  // «entrada» es lo que el atajo recibió en crudo: sólo cuenta si lo demás llegó vacío.
  const todo = [titulo, sub, texto].filter(Boolean).join("\n") || de("entrada");
  if (/^prueba/i.test(todo)) return { estado: "prueba" };
  if (CODIGO.test(todo)) return { estado: "ignorado" }; // los códigos ni se miran ni se guardan
  const d = dinero(todo);
  if (!d || !(d.v > 0)) return { estado: "ignorado" };

  // Google Wallet y Samsung Wallet: comercio en el título y «$82.50 con BBVA •••• 1234» en el texto.
  if (via === "cartera") {
    if (/reembolso|devoluci|refund|pedido|order|recibiste|env[ií]o/i.test(todo)) return { estado: "ignorado" };
    if (RECHAZO.test(todo)) return { estado: "rechazado", m: d.v, banco: bancoDe(todo) || "" };
    const x = texto.replace(/\s+/g, " ").match(/^(.*?)(?:MXN|USD|EUR|US\$|MX\$|\$|€)\s*[\d.,]+(?:\s*(?:MXN|USD|EUR))?\s*(?:(?:con|with|en|on|·|-)\s+)?(.*)$/i);
    const t = (x?.[2] || "").replace(/^(?:tu|your)\s+/i, "").replace(/[.\s]+$/, "");
    if (!TJ.test(t) && !bancoDe(t) && !otroBancoDe(t) && !/[•*]{2,}|visa|master|amex|american/i.test(t) && !SOLO_MONTO.test(texto)) return { estado: "ignorado" };
    return armar(d.v, titulo && !/^(?:google |samsung )?(?:wallet|pay)$/i.test(titulo) ? titulo : (x?.[1] || "").replace(/\b(?:en|at|a)\s*$/i, ""), t, "V", d.moneda);
  }

  // Aviso de Wallet: tarjeta, comercio y monto, cada uno en su renglón. Llega igual para cualquier banco.
  const renglones = [...new Set(todo.split("\n").map((x) => x.trim()).filter(Boolean))];
  const deWallet = renglones.length >= 2 && renglones.length <= 4 && renglones.some((x) => SOLO_MONTO.test(x)) && renglones.every((x) => x.length <= 50) && (appWallet || (!PROMO.test(todo) && !GASTO.test(todo) && !TRANSF.test(todo)));
  if (via === "wallet" || deWallet) {
    if (/reembolso|devoluci|refund|pedido|order|recibiste|env[ií]o/i.test(todo)) return { estado: "ignorado" };
    if (RECHAZO.test(todo)) return { estado: "rechazado", m: d.v, banco: bancoDe(todo) || "" };
    const partes = todo.split(/\n|\s[·|]\s/).map((x) => x.replace(d.txt, "").trim()).filter((x) => /[a-z]/i.test(x));
    const t = partes.find((x) => bancoDe(x) || otroBancoDe(x) || TJ.test(x)) || (partes.length > 1 ? partes[0] : "");
    return armar(d.v, partes.find((x) => x !== t) || "", t, "V", d.moneda);
  }

  const banco = ["santander", "bbva", "banamex"].includes(via) ? via : bancoDe(deApp) || otroBancoDe(deApp) || (/^plata$/i.test(deApp) ? "plata" : undefined) || bancoDe(todo) || (DE_NU.test(todo.replace(/\s+/g, " ")) ? "nu" : undefined);
  if (RECHAZO.test(todo)) return GASTO.test(todo) ? { estado: "rechazado", m: d.v, banco: banco || "" } : { estado: "ignorado" };
  const b = todo.replace(/\s+/g, " ").match(BANAMEX);
  if (b && (banco === "banamex" || !banco)) {
    const v = Math.round(parseFloat(b[5].replace(/,/g, "")) * 100) / 100, dd = (x: string) => x.padStart(2, "0");
    if (!(v > 0)) return { estado: "ignorado" };
    let ff = b[6] ? `20${b[8].slice(-2)}-${dd(b[7])}-${dd(b[6])}` : f, hh = h;
    if (b[6] && (isNaN(Date.parse(ff)) || Math.abs(Date.parse(ff) - Date.parse(f)) > 400 * 864e5)) ff = f;
    else if (b[9]) hh = `${dd(String(b[11] ? (+b[9] % 12) + (/p/i.test(b[11]) ? 12 : 0) : +b[9]))}:${b[10]}`;
    const cajero = /cajero|\batm\b|disposici/i.test(b[2]) || b[1].toLowerCase() === "retiro", ficha = fichaDe("banamex", b[3]);
    const mov: Mov = { id, f: ff, h: hh, m: v, tipo: cajero ? "retiro" : "compra", c: cajero ? "RETIRO EN CAJERO" : limpia(b[2]), tj: b[4], fmt: "N", extra: { banco: "banamex" } };
    mov.cat_auto = categorizarRegla(mov.c, mov.tipo);
    mov.clave = claveDe(mov);
    return { estado: "mov", mov: conHuella(mov, todo), fuente: "N", ficha };
  }
  const conTarjeta = TJ.test(todo);
  if ((PROMO.test(todo) && !conTarjeta) || PAGO_TARJETA.test(todo) || !GASTO.test(todo)) return { estado: "ignorado" };
  // Transferencias y depósitos ya llegan por correo; aquí sólo interesan compras y retiros.
  if (TRANSF.test(todo) && !/compra|retir/i.test(todo)) return { estado: "ignorado" };
  const plano = todo.replace(/\s*\n\s*/g, ". ").replace(/\.\.\s/g, ". ");
  const g = leerGeneral(plano, titulo, `${f} ${h}`);
  if (!g) return { estado: "sin_entender" };
  const retiro = /retir/i.test(todo) && !/compra/i.test(todo);
  const extra: Record<string, string> = {};
  // «CON TARJETA DE CRÉDITO **1234, EL» no es un comercio.
  const esLugar = (c = "") => (/^(?:con |de |a |tu |la )*tarjeta\b|\*{2}\s*\d{3,4}/i.test(c.trim()) ? "" : c);
  const lugar = retiro ? "RETIRO EN CAJERO" : limpia(esLugar(plano.match(EN)?.[1]) || (g.c === "COMERCIO SIN NOMBRE" ? "" : esLugar(g.c)));
  const duda = (g.extra.revisar || "").split(",").filter((x) => x && x !== "fecha" && x !== "tipo" && x !== "comercio");
  if (!lugar) duda.push("comercio");
  if (duda.length) Object.assign(extra, { revisar: duda.join(","), montos: g.extra.montos || g.m.toFixed(2), texto: plano.slice(0, 400) });
  if (banco) extra.banco = banco;
  if (d.moneda) extra.moneda = d.moneda;
  // Nu usa otra terminación en cada tarjeta virtual, pero es la misma cuenta: va a «Nu», no a una tarjeta nueva.
  if (banco === "nu") extra.cartera = /d[eé]bito/i.test(plano) ? "Nu Débito" : "Nu";
  const mov: Mov = { id, f, h, m: g.m, tipo: retiro ? "retiro" : "compra", c: lugar || "COMERCIO SIN NOMBRE", tj: banco === "nu" ? undefined : g.tj || undefined, fmt: "N", extra };
  mov.cat_auto = categorizarRegla(mov.c, mov.tipo);
  mov.clave = claveDe(mov);
  // Si el aviso nombra la tarjeta, se da de alta sola con su nombre.
  const nom = plano.match(/tarjeta (?:de (?:cr[eé]dito|d[eé]bito) )?([a-záéíóúñ ]{3,30}?)\s*(?:terminaci[oó]n|terminada en|\*|•|\d{4})/i)?.[1] || "";
  const ficha = banco && /^\d{3,4}$/.test(mov.tj || "") ? fichaDe(banco, `${/d[eé]bito/i.test(plano) ? "DEBITO " : ""}${nom.replace(/\b(con|en|tu|su|terminaci[oó]n)\b.*/i, "")}`) : undefined;
  // La hora es la de llegada, no la del cobro: aquí sólo sirve el folio.
  return { estado: "mov", mov: { ...mov, extra: { ...huella(todo), ...extra } }, fuente: "N", ficha };
}
