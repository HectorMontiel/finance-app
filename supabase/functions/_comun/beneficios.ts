// Comprueba, sin IA, que lo que la IA leyó de una página de verdad está en la página.
export const GIROS = ["todo", "restaurantes", "farmacias", "super", "gasolina", "telecom", "cine", "linea", "departamental", "viajes", "conveniencia", "entretenimiento", "salud"];
export interface Extraido { cashback: { giro: string; tasa: number }[]; tope: number | null; promos: { texto: string; giro: string | null; tasa: number | null; hasta: string | null }[]; ventajas: string[] }

const ENT: Record<string, string> = { nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', aacute: "á", eacute: "é", iacute: "í", oacute: "ó", uacute: "ú", ntilde: "ñ", Aacute: "Á", Eacute: "É", Iacute: "Í", Oacute: "Ó", Uacute: "Ú", Ntilde: "Ñ", iexcl: "¡", iquest: "¿", reg: "", copy: "", trade: "" };
export function aTextoPlano(h: string): string {
  return h.replace(/<(script|style|noscript|svg|template)\b[\s\S]*?<\/\1>/gi, " ").replace(/<!--[\s\S]*?-->/g, " ").replace(/<[^>]+>/g, " ")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Math.min(+n, 0x10ffff))).replace(/&#x([\da-f]+);/gi, (_, n) => String.fromCodePoint(Math.min(parseInt(n, 16), 0x10ffff))).replace(/&(\w+);/g, (a, n) => ENT[n] ?? a).replace(/\s+/g, " ").trim();
}
/** De una página larga, sólo lo que habla de beneficios (cabe en el límite gratuito de la IA). */
export function recortar(t: string, max = 9000): string {
  if (t.length <= max) return t;
  const trozos: [number, number][] = [[0, 600]];
  for (const m of t.matchAll(/cash ?back|reembols|bonific|devoluci|\d\s?%|\d\s?x\s?\d|meses sin|vigencia|promoci|descuento|anualidad|beneficio|puntos/gi)) {
    const a = Math.max(0, m.index! - 160), b = Math.min(t.length, m.index! + 220), u = trozos[trozos.length - 1];
    if (a <= u[1]) u[1] = Math.max(u[1], b); else trozos.push([a, b]);
  }
  return trozos.map(([a, b]) => t.slice(a, b)).join(" … ").slice(0, max);
}
const llano = (s: unknown) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9%$.]+/g, " ").replace(/\s*%/g, "%").replace(/\.(?!\d)/g, " ").replace(/\s+/g, " ").trim();
const DICE: Record<string, RegExp> = { todo: /tod[oa]s?|cualquier|cada compra|compras/, restaurantes: /restaur|comida|aliment/, farmacias: /farmac/, super: /super|despensa/, gasolina: /gasolin/, telecom: /telecom|internet|telefon|celular/, cine: /cine/, linea: /linea|online|internet|digital/, departamental: /departament|liverpool|palacio|sears/, viajes: /viaj|hotel|vuelo|aerol/, conveniencia: /conveniencia|oxxo|eleven/, entretenimiento: /entreten|streaming|concierto|boleto|espectac/, salud: /salud|medic|hospital/ };
const REGRESA = /cashback|cash back|reembols|bonific|devol|devuelv|regres|recompensa/;
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

// deno-lint-ignore no-explicit-any
export function comprobar(x: any, pagina: string, hoy: string): Extraido {
  const P = llano(pagina), lista = (v: unknown) => (Array.isArray(v) ? v : []);
  const esta = (f: unknown) => { const l = llano(f); return l.length >= 12 && P.includes(l) ? l : ""; };
  const num = (l: string, n: number) => new RegExp(`(^|[^\\d.])${String(n).replace(".", "\\.")}(\\.0+)?\\s?(%|por ciento)`).test(l);
  const out: Extraido = { cashback: [], tope: null, promos: [], ventajas: [] };
  for (const c of lista(x.cashback)) {
    const l = esta(c?.frase), t = Number(c?.tasa);
    const i = P.indexOf(l), cerca = P.slice(Math.max(0, i - 350), i + l.length + 150);
    // La frase nombra el giro (un porcentaje no se le cuelga a otro) y ahí mismo se habla de dinero de regreso.
    if (l && DICE[c.giro]?.test(l) && t > 0 && t <= 20 && num(l, t) && REGRESA.test(cerca)) out.cashback.push({ giro: c.giro, tasa: t });
  }
  const lt = esta(x.tope_mes?.frase), m = Number(x.tope_mes?.monto);
  if (lt && m >= 20 && m <= 50000 && lt.replace(/[ ,]/g, "").includes(String(m)) && /mes|mensual/.test(lt)) out.tope = m;
  for (const p of lista(x.promos)) {
    const l = esta(p?.frase), texto = String(p?.texto || "").replace(/[\u2010-\u2015]/g, "-").replace(/\s+/g, " ").trim().slice(0, 110);
    if (!l || texto.length < 8) continue;
    // Los números de la promoción también deben estar en la página.
    if ((llano(texto).match(/\d+(\.\d+)?/g) || []).some((n) => !new RegExp(`(^|\\D)${n.replace(".", "\\.")}(\\D|$)`).test(P))) continue;
    let hasta: string | null = /^20\d\d-\d\d-\d\d$/.test(p.hasta || "") ? p.hasta : null;
    if (hasta) {
      const [a, me, d] = hasta.split("-"), dd = String(+d), n = MESES[+me - 1];
      const dicha = new RegExp(`\\b0?${dd} (de )?(${n}|${n?.slice(0, 3)}) (de |del )?(${a}|${a.slice(2)})\\b|\\b0?${dd} 0?${+me} (${a}|${a.slice(2)})\\b`).test(P);
      if (!dicha) hasta = null;
      else if (hasta < hoy) continue; // ya venció
    } else if (/20[12]\d/.test(l) && !new RegExp(`${hoy.slice(0, 4)}|${+hoy.slice(0, 4) + 1}`).test(l)) continue; // de otro año
    const t = Number(p.tasa);
    out.promos.push({ texto, giro: /cin[eé]polis|cinemex/i.test(texto) ? "cine" : GIROS.includes(p.giro) ? p.giro : null, tasa: t > 0 && t <= 50 && num(l, t) && /cashback|cash back|reembols|bonific|devol/.test(l) ? t : null, hasta });
  }
  for (const v of lista(x.ventajas)) { const t = String(v?.texto || "").replace(/\s+/g, " ").trim().slice(0, 90); if (esta(v?.frase) && t.length > 5 && !(llano(t).match(/\d+/g) || []).some((n) => !P.includes(n))) out.ventajas.push(t); }
  out.promos = out.promos.slice(0, 5); out.ventajas = out.ventajas.slice(0, 4);
  return out;
}
