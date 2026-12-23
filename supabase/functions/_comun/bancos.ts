// Avisos por correo de Banamex y BBVA (Santander tiene su propio lector en finanzas.ts).
import { leerGeneral } from "./general.ts";
import { categorizarRegla, claveDe, type Mov } from "./finanzas.ts";

/** Son pocos correos: se listan siempre completos y se saltan los ya leídos. */
export const CONSULTAS_OTROS = ["from:notificaciones@banamex.com", "from:clientes@bbva.mx"];
export const otroBanco = (de: string) => (/\bnotificaciones@banamex\.com(?![\w.-])/i.test(de) ? "banamex" : /@(?:[a-z0-9-]+\.)*bbva\.mx(?![\w.-])/i.test(de) ? "bbva" : null);

const MES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const num = (s: string) => Math.round(parseFloat(s.replace(/,/g, "")) * 100) / 100;
const listo = (m: Mov): Mov => ({ ...m, clave: claveDe(m), cat_auto: m.cat_auto || categorizarRegla(m.c, m.tipo) });

/** Tarjetas que menciona el correo, aunque no traiga un gasto: así se sabe cuál es cada una sin preguntar. */
export function tarjetasDe(banco: string, t: string): Record<string, { banco: string; tipo: string; n: string }> {
  const out: Record<string, { banco: string; tipo: string; n: string }> = {};
  const pon = (tj: string | undefined, tipo: string, n: string) => { if (tj) out[tj] = { banco, tipo, n }; };
  if (banco === "banamex") {
    if (!/activaci[oó]n de tarjeta digital/i.test(t)) pon(t.match(/JOY BANAMEX(?: terminaci[oó]n)?\s*\*+\s?(\d{3,4})\s+Detalle/i)?.[1], "credito", "Joy");
    // «MICUENTA ***994» a secas es la cuenta, no la tarjeta
    pon(t.match(/MICUENTA[A-Z ]*\*+\s?(\d{3,4})\s+Tarjeta|Tarjeta M\.N\.\s*\*+\s?(\d{3,4})/i)?.slice(1).find(Boolean), "debito", "Débito");
  } else {
    pon(t.match(/TARJETA AZUL BB(?:VA)? terminaci[oó]n (\d{4})/i)?.[1], "credito", "Azul");
    pon(t.match(/retiro de efectivo de tu tarjeta de cr[eé]dito[\s\S]*?Cuenta de retiro:\s*\*+(\d{4})/i)?.[1], "credito", "Azul");
  }
  return out;
}

export interface Otro { movs: Mov[]; pagoTarjeta?: { m: number; f: string }; traspaso?: boolean }
const NADA: Otro = { movs: [] };

export function leerOtro(banco: string, t: string, id: string, asunto: string, llegada: string): Otro {
  return banco === "banamex" ? banamex(t, id, asunto, llegada) : bbva(t, id, asunto, llegada);
}

function general(banco: string, t: string, id: string, asunto: string, llegada: string): Otro {
  if (!/compra|cargo|consumo/i.test(asunto) || /rechaz|declin|no (?:se )?(?:pudo|fue)|cancel/i.test(asunto + t.slice(0, 600))) return NADA;
  const g = leerGeneral(t, asunto, llegada);
  if (!g || g.tipo !== "compra") return NADA;
  return { movs: [listo({ id, f: g.f, h: g.h, m: g.m, tipo: "compra", c: g.c, tj: g.tj, fmt: "O", extra: { ...g.extra, banco } })] };
}

function banamex(t: string, id: string, asunto: string, llegada: string): Otro {
  const m = t.match(/Monto\s*\$\s*([\d,]+\.\d{2})/i), fh = t.match(/Fecha y hora\s+(\d{1,2})\s+([a-záé]+)\.?\s+(\d{4})\s*\/\s*(\d{2}:\d{2})/i);
  const mes = fh ? MES.indexOf(fh[2].slice(0, 3).toLowerCase()) + 1 : 0;
  if (!m || !fh || !mes) return general("banamex", t, id, asunto, llegada);
  const v = num(m[1]), f = `${fh[3]}-${String(mes).padStart(2, "0")}-${fh[1].padStart(2, "0")}`;
  if (!(v > 0)) return NADA; // comprobación de tarjeta en $0.00
  if (/dep[oó]sito/i.test(asunto)) return /fecha l[ií]mite de pago/i.test(t) ? { movs: [], pagoTarjeta: { m: v, f } } : NADA;
  if (!/retiro|compra|cargo|consumo/i.test(asunto)) return NADA;
  const est = t.match(/Estatus\s+(\S+)/i);
  if (est && !/exitos|aprobad|aplicad/i.test(est[1])) return NADA;
  const lugar = t.match(/Establecimiento\s+(.+?)\s+Fecha y hora/i), tj = t.match(/\*{2,}\s?(\d{3,4})/)?.[1];
  const base = { id, f, h: fh[4], m: v, tj, fmt: "O" };
  if (lugar) return { movs: [listo({ ...base, tipo: "compra", c: lugar[1].toUpperCase().slice(0, 60), extra: { banco: "banamex" } })] };
  return { traspaso: true, movs: [listo({ ...base, tipo: "retiro", c: "RETIRO BANAMEX", extra: { banco: "banamex", revisar: "tipo", montos: v.toFixed(2), texto: "Banamex avisó un retiro o pago sin decir dónde." } })] };
}

function bbva(t: string, id: string, asunto: string, llegada: string): Otro {
  if (/retiro de efectivo/i.test(asunto)) {
    const m = t.match(/Importe:\s*\$\s*([\d,]+\.\d{2})/i), f = t.match(/Fecha de operaci[oó]n:\s*(\d{4}-\d{2}-\d{2})/i), h = t.match(/Hora de operaci[oó]n:\s*(\d{2}:\d{2})/i);
    if (!m || !f) return NADA;
    const base = { f: f[1], h: h?.[1], tj: t.match(/Cuenta de retiro:\s*\*+(\d{3,4})/i)?.[1], fmt: "O", extra: { banco: "bbva" } };
    const movs = [listo({ ...base, id, m: num(m[1]), tipo: "retiro", c: "RETIRO EN CAJERO BBVA" })];
    const com = num(t.match(/Comisi[oó]n:\s*\$\s*([\d,]+\.\d{2})/i)?.[1] || "0");
    if (com > 0) movs.push(listo({ ...base, id: id + "c", m: com, tipo: "compra", c: "COMISION POR RETIRO BBVA", cat_auto: "servicios" }));
    return { movs };
  }
  return general("bbva", t, id, asunto, llegada);
}

/** «Retiro/Compra» de la cuenta que en realidad fue el pago de tu tarjeta Banamex: no es un gasto. */
export function sinPagosDeTarjeta(xs: Otro[]): Mov[] {
  const pagos = xs.map((x) => x.pagoTarjeta).filter(Boolean) as { m: number; f: string }[];
  return xs.flatMap((x) => (x.traspaso && pagos.some((p) => p.m === x.movs[0].m && Math.abs(Date.parse(p.f) - Date.parse(x.movs[0].f)) <= 864e5) ? [] : x.movs));
}
