// Lector general: entiende un aviso de Santander SIN depender de su diseño (espejo de ingesta/general.py).
// Si algo no queda claro, el movimiento se guarda marcado para confirmar (extra.revisar).
import { ASUNTOS, PATRONES } from "./reglas.ts";

const rx = (k: string, g = "") => new RegExp(PATRONES[k], "iu" + g);
const NO = rx("G_NO"), PASO = rx("G_PASO"), OPERATIVO = rx("G_OPERATIVO"), BANCO = rx("G_BANCO"), TJ = rx("G_TJ");
const NO_DER = rx("G_NO_DER"), NO_IZQ = rx("G_NO_IZQ"), SI_IZQ = rx("G_SI_IZQ");
const num = (s: string) => Math.round(parseFloat(s.replace(/,/g, "")) * 100) / 100;

export interface Leido { f: string; h: string; m: number; tipo: string; c: string; tj: string; extra: Record<string, string> }

export const esDelBanco = (de: string) => BANCO.test(de);
export const asuntoConocido = (a: string) => ASUNTOS.some((x) => a.toLowerCase().includes(x.toLowerCase()));

/** [todos, los que pueden ser lo pagado, los que dicen «monto/importe/compra por»] */
export function montos(t: string): [number[], number[], number[]] {
  const todos: number[] = [], posibles: number[] = [], claros: number[] = [];
  for (const m of t.matchAll(rx("G_MONTO", "g"))) {
    const v = num(m.groups!.m);
    if (!(v > 0)) continue;
    if (!todos.includes(v)) todos.push(v);
    const fin = m.index! + m[0].length;
    const ini = fin - m.groups!.m.length;
    const izq = t.slice(Math.max(0, ini - 60), ini).replace(/[$\s]+$/, ""), der = t.slice(fin, fin + 45);
    if (NO_DER.test(der) || NO_IZQ.test(izq)) continue;
    if (!posibles.includes(v)) posibles.push(v);
    if (SI_IZQ.test(izq) && !claros.includes(v)) claros.push(v);
  }
  return [todos, posibles, claros];
}

const MES3: Record<string, number> = { ene: 1, feb: 2, mar: 3, abr: 4, may: 5, jun: 6, jul: 7, ago: 8, sep: 9, set: 9, oct: 10, nov: 11, dic: 12 };
function dia(d: string, m: string, a: string): string | null {
  const mes = /^\d+$/.test(m) ? +m : MES3[m.slice(0, 3).toLowerCase()];
  const y = +a + (a.length === 2 ? 2000 : 0);
  if (!mes || mes > 12) return null;
  const x = new Date(Date.UTC(y, mes - 1, +d));
  return x.getUTCMonth() === mes - 1 && x.getUTCDate() === +d ? x.toISOString().slice(0, 10) : null;
}

export function fechaHora(t: string, llegada = ""): [string, string, boolean] {
  let cand: [number, number, string][] = [];
  for (const [k, o] of [["G_FECHA", [1, 2, 3]], ["G_FECHA_ISO", [3, 2, 1]], ["G_FECHA_TXT", [1, 2, 3]]] as [string, number[]][]) {
    for (const m of t.matchAll(rx(k, "g"))) {
      const d = dia(m[o[0]], m[o[1]], m[o[2]]);
      if (d) cand.push([m.index!, m.index! + m[0].length, d]);
    }
  }
  cand.sort((a, b) => a[0] - b[0]);
  if (llegada) {
    const ref = Date.parse(llegada.slice(0, 10));
    cand = cand.filter((c) => { const n = Math.round((ref - Date.parse(c[2])) / 864e5); return n >= -1 && n <= 12; });
  }
  if (!cand.length) return [llegada.slice(0, 10), "", false];
  const ultima = cand[cand.length - 1][2];
  for (const [, fin, d] of cand) {
    const h = t.slice(fin, fin + 32).match(rx("G_HORA"));
    if (h && d === ultima && +h[1] < 24) {
      let hh = +h[1];
      if (h[3] && h[3][0].toLowerCase() === "p" && hh < 12) hh += 12;
      return [d, `${String(hh).padStart(2, "0")}:${h[2]}`, true];
    }
  }
  return [ultima, "", true];
}

/** ¿Es un aviso de operación del banco (y no publicidad ni alguien que se hace pasar por él)? */
export function esAviso(de: string, conocido: boolean, asunto: string, t: string): boolean {
  if (de && !BANCO.test(de)) return false;
  if (NO.test(asunto) || NO.test(t.slice(0, 900))) return false;
  if (conocido || OPERATIVO.test(de)) return true;
  return PASO.test(t.slice(0, 900)) && TJ.test(t.slice(0, 1500)) && montos(t.slice(0, 1500))[2].length > 0;
}
/** Aviso de dinero del que no se pudo sacar el monto: se avisa en la app. */
export const sinEntender = (de: string, asunto: string, t: string) => asuntoConocido(asunto) && esAviso(de, true, asunto, t);

export function leerGeneral(t: string, asunto = "", llegada = ""): Leido | null {
  const [todos, posibles, claros] = montos(t);
  if (!posibles.length) return null;
  const duda: string[] = [];
  let m: number;
  if (claros.length === 1) m = claros[0];
  else if (posibles.length === 1) m = posibles[0];
  else { m = Math.max(...(claros.length ? claros : posibles)); duda.push("monto"); }
  const paso = t.match(PASO);
  if (!paso) duda.push("tipo");
  const ini = paso ? paso.index! : 0;
  const trozo = asunto + " . " + t.slice(ini, ini + 260);
  const tipo = rx("G_COMPRA").test(trozo) ? "compra" : rx("G_ABONO").test(trozo) ? "deposito" : rx("G_RETIRO").test(trozo) ? "retiro" : rx("G_TRANSF").test(trozo) ? "transferencia" : "compra";
  const [f, h0, hay] = fechaHora(t, llegada);
  if (!f) return null;
  const h = !h0 && f === llegada.slice(0, 10) ? llegada.slice(11, 16) : h0;
  if (!hay && !asunto.toLowerCase().includes("unique points")) duda.push("fecha");

  const tjs = [...t.matchAll(rx("G_TJ", "g"))].map((x) => [x[1] || x[2], x.index! + x[0].length] as [string, number]);
  const tj = tjs.length ? tjs[0][0] : "";
  let c = "";
  if (tipo === "retiro") c = "RETIRO EN CAJERO";
  else if (tipo === "transferencia") {
    const dest = tjs.slice(1).find((x) => x[0] !== tj);
    const banco = dest && t.slice(dest[1], dest[1] + 45).match(rx("G_BANCO_DEST"));
    c = dest ? `${banco ? banco[1].trim().toUpperCase() : "CUENTA"} ·${dest[0]}` : "";
  } else if (tipo === "deposito") {
    const b = t.match(rx("G_BANCO_ORI")), o = t.match(rx("G_CTA_ORI"));
    c = (b ? b[1].trim().toUpperCase() : "DEPÓSITO") + (o ? ` ·${o[1]}` : "");
  } else {
    const k = t.match(rx("G_COM")) || t.match(rx("G_COM2"));
    if (k) c = k[1];
    else {
      for (const x of t.matchAll(rx("G_MONTO", "g"))) {
        if (num(x.groups!.m) !== m) continue;
        const fin = x.index! + x[0].length;
        const resto = t.slice(fin), d = resto.match(rx("G_FECHA"));
        const k3 = d && resto.slice(0, d.index!).match(rx("G_COM3"));
        if (k3) { c = k3[1]; break; }
      }
    }
  }
  c = c.replace(/\s+/g, " ").replace(/^[\s.,:;]+|[\s.,:;]+$/g, "").toUpperCase().replace(/^M\.N\.\s+/, "").slice(0, 60);
  if (!c) { c = tipo === "transferencia" ? "CUENTA" : "COMERCIO SIN NOMBRE"; duda.push("comercio"); }
  const extra: Record<string, string> = duda.length
    ? { revisar: duda.join(","), montos: todos.slice(0, 6).map((v) => v.toFixed(2)).join("|"), texto: t.slice(Math.max(0, ini - 40), ini + 420) }
    : {};
  return { f, h, m, tipo, c, tj: tj.slice(-4), extra };
}
