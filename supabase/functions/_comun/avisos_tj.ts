// Tarjetas y cuentas de cualquier banco por los avisos que manda, aunque no avise cada compra (Nu, Plata, Rappi, Mercado Pago…).
// De cada aviso sale qué tarjeta es, cuándo corta, hasta cuándo se paga, cuánto se debe y si ya se pagó.
import { llano, prestaDe } from "./creditos.ts";
import { categorizarRegla, claveDe, type Mov } from "./finanzas.ts";
import { EMISORES, TIENDAS } from "./dominios.ts";
import { leerCualquiera } from "./cualquiera.ts";
import { leerLinea } from "./lineas.ts";

export interface FichaTj { banco: string; tipo: string; n: string; num?: string; visto?: string; al?: string; corte?: number; dias?: number; vence?: string; pagar?: number; pagado?: { f: string; m: number }; pagos?: { f: string; m: number }[]; ad?: boolean }
export interface AvisoTj extends Omit<FichaTj, "n"> { visto: string; mov?: Mov; quiza?: boolean; ajena?: boolean }

// Santander, Banamex y BBVA avisan cada movimiento: sus tarjetas salen de ahí.
const CON_LECTOR = ["santander", "banamex", "bbva"], DOMS = Object.entries(EMISORES).filter(([k]) => !CON_LECTOR.includes(k)).flatMap(([, d]) => d);
export const DOMINIOS_TJ = DOMS;
const DE_TODOS = `{${DOMS.map((d) => `from:${d}`).join(" ")}}`;
/** Por asunto, y además todo lo que Gmail no puso en Promociones: cada banco titula distinto. */
export const CONSULTAS_TJ = [`${DE_TODOS} subject:{"estado de cuenta" corte "tu tarjeta" "tu pago" "la deuda" transferencia "pago aprobado" compra cargo consumo retiro deposito depósito abono spei operacion operación movimiento}`, `${DE_TODOS} -category:promotions -category:social`];
const SOLO_CREDITO = ["amex", "rappi", "stori", "invex", "liverpool", "suburbia", "palacio", "sears", "sanborns", "falabella", "vexi", "nelo", "plata"], SOLO_CUENTA = ["spin", "albo", "cuenca", "fondeadora", "finsus", "bienestar", "broxel"];

const MES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"], DM = "(\\d{1,2}) (?:de )?(ene|feb|mar|abr|may|jun|jul|ago|sep|oct|nov|dic)[a-z]*\\.?(?: (?:de(?:l)? )?(20\\d\\d))?", $M = "\\$ ?([\\d,]+(?:\\.\\d{1,2})?)";
const num = (s: string) => Math.round(parseFloat(s.replace(/,/g, "")) * 100) / 100, dias = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
/** Día y mes sin año: el más cercano a cuando llegó el correo. */
function fechaCerca(d: string, m: string, a: string | undefined, ref: string): string {
  const y = +ref.slice(0, 4), f = (k: number) => `${k}-${String(MES.indexOf(m) + 1).padStart(2, "0")}-${d.padStart(2, "0")}`;
  return (a ? [f(+a)] : [f(y - 1), f(y), f(y + 1)]).filter((x) => !isNaN(Date.parse(x))).sort((p, q) => Math.abs(dias(ref, p)) - Math.abs(dias(ref, q)))[0] || "";
}

/** ¿Es tu nombre? Si se conoce tu apellido, también debe coincidir: hay más de un Luis. */
export function esYo(quien: string, yo: string): boolean {
  const p = (s: string) => llano(s).split(/[^a-z]+/).filter((x) => x.length > 2), Q = p(quien), Y = p(yo); if (!Y.length || !Q.length) return false;
  if (Y.length < 2) return Q.includes(Y[0]);
  const pila = Y.slice(0, Y.length > 3 ? 2 : 1); return pila.some((x) => Q.includes(x)) && (Q.length < 2 || Y.slice(pila.length).some((x) => Q.includes(x)));
}

/** `yo` es tu nombre: lo que te mandas a ti mismo se guarda marcado (extra.yo) y la app no lo suma. */
export function leerAvisoTj(de: string, asunto: string, texto: string, llegada: string, id = "", yo = ""): AvisoTj | null {
  const banco = prestaDe(de); if (!banco || CON_LECTOR.includes(banco) || /@(?:[\w-]+\.)*(?:marketing|promo\w*|hello|mkt|comunicaci\w+|legal)\.|<?(?:mkt|promo\w*|comunicaciones|newsletter)@/i.test(de)) return null;
  const a = llano(asunto), t = llano(texto).slice(0, 4000), hoy = llegada.slice(0, 10), hora = llegada.slice(11, 16);
  if (/rechaz|declin|afore|solicita|activa tu|promo|gana |invita|agregaste|sorteo|cupon/.test(a)) return null;
  const nums = [...t.matchAll(/(?:terminacion|terminada en|termina en|\*{2,}|•{2,}|x{4,})[ :]*[*•x ]*(\d{4})\b/g)].map((x) => x[1]);
  const base = { banco, visto: hoy }, mov = (x: Partial<Mov>): Mov => { const m = { id, f: hoy, h: hora, fmt: "O", extra: { banco }, ...x } as Mov; return { ...m, clave: claveDe(m), cat_auto: m.tipo === "deposito" ? "ingreso" : m.tipo === "transferencia" ? "transferencias" : categorizarRegla(m.c, m.tipo) }; };

  // Estado de cuenta o corte
  if (/estado de cuenta|hizo corte|ya puedes pagar tu tarjeta/.test(a)) {
    const debito = SOLO_CUENTA.includes(banco) || (/debito|cuenta nu|ahorro|inversion|cuenta digital/.test(a) && !/credito/.test(a)), credito = !debito && (SOLO_CREDITO.includes(banco) || /tarjeta de credito|\btdc\b/.test(`${a} ${t.slice(0, 1500)}`) || /pago minimo|fecha limite de pago/.test(t));
    if (!debito && !credito) return null;
    const suelto = t.match(/estado de cuenta (\d{4}) \$/)?.[1], n = nums[0] || suelto; // RappiCard: rótulos primero, valores después
    if (debito) return { ...base, tipo: "debito", ...(n ? { num: n } : {}) };
    const v = t.match(new RegExp(`(?:fecha limite(?: de pago)?|vence|paga(?:r)? antes)[^$]{0,60}?\\b${DM}`)) || t.match(new RegExp(`fecha limite de pago[\\s\\S]{0,160}?\\b${DM}`)), vence = v ? fechaCerca(v[1], v[2], v[3], hoy) : "", bien = vence && dias(hoy, vence) >= 0 && dias(hoy, vence) <= 45;
    const p = t.match(new RegExp(`del ${DM} al ${DM}`)), fin = p ? fechaCerca(p[4], p[5], p[6], hoy) : "", dia = fin && dias(fin, hoy) >= 0 && dias(fin, hoy) <= 12 ? fin : hoy;
    const nada = /nada que pagar|no tienes (?:que pagar|ningun pago)|saldo a pagar es menor/.test(`${a} ${t}`), par = t.match(new RegExp(`pago minimo pago para no generar intereses[^$]*${$M} ${$M}`)), m = par ? par[2] : (t.match(new RegExp(`(?:para no generar intereses|saldo al corte|total a pagar|vence el ${DM})[^$\\d]{0,40}${$M}`)) || []).slice(-1)[0];
    return { ...base, tipo: "credito", ...(n ? { num: n } : {}), al: hoy, corte: Math.min(28, +dia.slice(8)), ...(bien ? { vence, dias: Math.min(60, Math.max(1, dias(dia, vence))) } : {}), ...(nada ? { pagar: 0 } : m ? { pagar: num(m) } : {}) };
  }
  // Tu pago a la tarjeta
  if (/(?:recibimos|registramos|aplicamos) (?:el pago|tu pago)|^pagaste .{0,25}(?:deuda|tarjeta)/.test(a) && /tarjeta de credito/.test(`${a} ${t}`)) {
    const m = t.match(new RegExp(`(?:pago|pagaste)[^$]{0,90}${$M}`)), v = m ? num(m[1]) : 0;
    return { ...base, tipo: "credito", ...(nums[0] ? { num: nums[0] } : {}), ...(v > 0 ? { pagado: { f: hoy, m: v } } : {}) };
  }
  // Nu: lo que entra y sale de tu cuenta
  if (banco === "nu" && /recibiste una transferencia|transferencia fue exitosa/.test(a)) {
    const sale = /exitosa/.test(a), m = t.match(new RegExp(`monto:? ?${$M}`)), quien = (sale ? t.match(/\bnombre: ?(.{2,50}?) entidad:/) : t.match(/hola,? [^:]{2,40}: ?(.{2,60}?) hizo una transferencia/))?.[1] || "", v = m ? num(m[1]) : 0, mio = !!yo && esYo(quien, yo);
    return { ...base, tipo: "debito", ...(v > 0 && quien && id ? { mov: mov({ m: v, tipo: sale ? "transferencia" : "deposito", c: quien.toUpperCase().slice(0, 60), extra: { banco, ...(mio ? { yo: "1" } : {}) } }) } : {}) };
  }
  // Mercado Pago avisa cada compra; sólo cuenta la que fue con SU tarjeta (las de otro banco ya las avisa ese banco)
  if (banco === "mercadopago" && /^pago aprobado/.test(a)) {
    const x = t.match(/tarjeta mercado pago credito \*+ ?(\d{4})/), m = t.match(new RegExp(`pagaste ${$M}`)), c = asunto.replace(/^\s*pago aprobado(?: en)?\s*/i, "").trim().toUpperCase().slice(0, 60);
    return x ? { ...base, tipo: "credito", num: x[1], ...(m && c && id ? { mov: mov({ m: num(m[1]), tipo: "compra", c }) } : {}) } : null;
  }
  // «Tu tarjeta con terminación 1234 ya está activa» o cambio de límite
  if (/tu tarjeta/.test(a) && nums[0] && (leerLinea(de, asunto, texto, llegada) || /activa(?:da)?\b|lista para usar|en camino/.test(a))) return { ...base, tipo: SOLO_CUENTA.includes(banco) || /tarjeta de debito/.test(t) ? "debito" : "credito", num: nums[0] };
  // Los demás bancos: cada compra, retiro, depósito o transferencia
  if (banco === "nu" || TIENDAS.includes(banco)) return null;
  const x = leerCualquiera(asunto, texto, llegada); if (!x) return null;
  const tipo = SOLO_CREDITO.includes(banco) ? "credito" : SOLO_CUENTA.includes(banco) ? "debito" : x.clase || "credito", quiza = tipo !== "debito" && !SOLO_CREDITO.includes(banco) && !x.clase, mio = !!yo && x.tipo !== "compra" && x.tipo !== "retiro" && esYo(x.c, yo);
  return { ...base, ajena: true, tipo, ...(quiza ? { quiza } : {}), ...(x.num ? { num: x.num } : {}), ...(x.pagoTj || !id ? {} : { mov: mov({ f: x.f, h: x.h, m: x.m, tipo: x.tipo, c: x.c, extra: { banco, ...(mio ? { yo: "1" } : {}), ...(x.dest ? { dest: x.dest } : {}), ...(x.duda.length ? { revisar: x.duda.join(","), texto: t.slice(0, 420) } : {}) } }) }) };
}

/** Fuera los avisos de un banco sobre una tarjeta que ya es de otro. `otros`: terminaciones que ya avisa Santander, BBVA o Banamex. */
export const sinAjenas = (fichas: Record<string, FichaTj>, avisos: AvisoTj[], otros: string[] = []) => avisos.filter((x) => !x.ajena || !x.num || !(otros.includes(x.num) || Object.keys(fichas).some((k) => (k === x.num || fichas[k].num === x.num) && fichas[k].banco !== x.banco)));

/** A qué tarjeta tuya va. Si aún no sé su terminación, su clave es el banco («NU») y la terminación se le suma al saberla. */
export function ponerAvisos(fichas: Record<string, FichaTj>, avisos: AvisoTj[]): Record<string, FichaTj> {
  const F: Record<string, FichaTj> = { ...fichas };
  for (const x of [...avisos].sort((p, q) => p.visto.localeCompare(q.visto) || (p.mov?.h || "").localeCompare(q.mov?.h || ""))) {
    const { mov, quiza, ajena, ...d } = x, igual = x.num && Object.keys(F).find((k) => F[k].banco === x.banco && (k === x.num || F[k].num === x.num));
    if (igual) { if (quiza) d.tipo = F[igual].tipo; else F[igual] = { ...F[igual], tipo: d.tipo, ...(/^(Crédito|Débito)$/.test(F[igual].n) ? { n: d.tipo === "credito" ? "Crédito" : "Débito" } : {}) }; }
    const suyas = Object.keys(F).filter((k) => F[k].banco === x.banco && F[k].tipo === d.tipo && !F[k].ad), sin = `${x.banco.toUpperCase()}${d.tipo === "credito" ? "" : "DEB"}`;
    const k = igual ? igual : x.num ? suyas.find((s) => s === x.num || F[s].num === x.num) || suyas.find((s) => !/^\d+$/.test(s) && !F[s].num) || x.num : suyas.length ? suyas.sort((p, q) => (F[q].visto || "").localeCompare(F[p].visto || ""))[0] : sin;
    const ya = F[k], nuevo = !ya?.visto || x.visto >= ya.visto;
    if (!ya && Object.keys(F).length >= 30) continue;
    F[k] = { n: d.tipo === "credito" ? "Crédito" : "Débito", ...(nuevo ? { ...ya, ...d } : { ...d, ...ya }) } as FichaTj;
    if (F[k].num === k) delete F[k].num;
    // Todos los pagos que confirmó, no sólo el último: así se sabe qué envíos fueron para pagarla.
    if (x.pagado) { const p = x.pagado; F[k].pagos = [...(ya?.pagos || []).filter((q) => q.f !== p.f || q.m !== p.m), p].sort((q, r) => q.f.localeCompare(r.f)).slice(-80); }
    // Un estado de cuenta nuevo sin fecha o sin monto no hereda los del mes pasado.
    if (nuevo && x.corte) { if (!x.vence) delete F[k].vence; if (x.pagar == null) delete F[k].pagar; }
    if (mov) mov.tj = k;
  }
  return F;
}
