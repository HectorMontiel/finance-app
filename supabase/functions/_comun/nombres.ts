// Cómo se llama cada tarjeta, dicho por su propio banco: «tu tarjeta de crédito Santander Fiesta Rewards Oro, terminación 1234».
// Sólo se aceptan productos conocidos y sólo si van junto a la terminación; así un comercio o una promoción nunca le ponen nombre.
export interface Nombre { tj: string; n?: string; tipo?: "credito" | "debito"; dig?: boolean; /** 2 = junto a su terminación, 1 = en el encabezado del aviso */ nf?: number }

const P: [string, string][] = [
  ["like ?u", "LikeU"], ["fiesta rewards", "Fiesta Rewards"], ["unique rewards", "Unique Rewards"], ["aero ?m[eé]xico", "Aeroméxico"], ["american express", "American Express"], ["samsung", "Samsung"], ["zero", "Zero"], ["free", "Free"], ["light", "Light"], ["access", "Access"], ["world elite", "World Elite"], ["elite rewards", "Elite Rewards"],
  ["joy", "Joy"], ["costco", "Costco"], ["simplicity", "Simplicity"], ["rewards", "Rewards"], ["premier", "Premier"], ["prestige", "Prestige"], ["explora", "Explora"], ["descubre", "Descubre"], ["conquista", "Conquista"], ["la verde", "La Verde"], ["teletón", "Teletón"], ["b ?smart", "B-Smart"], ["office depot", "Office Depot"], ["best buy", "Best Buy"], ["the home depot|home depot", "Home Depot"], ["oxxo premia", "OXXO Premia"],
  ["azul", "Azul"], ["vive", "Vive"], ["crea", "Crea"], ["educaci[oó]n", "Educación"], ["rayados", "Rayados"], ["afinidad unam|unam", "UNAM"], ["mi primera tarjeta", "Mi Primera Tarjeta"],
  ["2 ?now", "2Now"], ["viva plus", "Viva Plus"], ["viva", "Viva"], ["air", "Air"], ["advance", "Advance"], ["por ti", "Por Ti"], ["una", "Una"], ["mujer", "Mujer"], ["marriott(?: bonvoy)?", "Marriott Bonvoy"], ["united(?: universe)?", "United"], ["volaris(?: invex)?", "Volaris"], ["ikea", "IKEA"], ["sam'?s club", "Sam's Club"], ["bodega aurrer[aá]", "Bodega Aurrera"], ["walmart", "Walmart"], ["scotia ?travel", "Scotia Travel"], ["tasa baja", "Tasa Baja"], ["ideal", "Ideal"], ["enlace", "Enlace"],
  ["s[uú]per n[oó]mina", "Súper Nómina"], ["n[oó]mina", "Nómina"],
];
const NIVEL = "cl[aá]sica|cl[aá]sico|oro|gold|platino|platinum|infinite|signature|black|world elite|world|elite";
// «Una», «Air», «Free»… también son palabras normales: sólo cuentan pegadas al nombre del banco o de la tarjeta.
const FLOJAS = /^(?:Una|Air|Free|Light|Crea|Vive|Viva|Ideal|Enlace|Mujer|Zero|Por Ti|Explora|Access|Rewards|Joy|Azul|Advance|Premier|Conquista|Descubre|Walmart|Costco|Samsung|IKEA|Home Depot|Best Buy|Office Depot|Bodega Aurrera|Sam's Club|UNAM)$/;
const BANCO = "santander|banamex|citibanamex|bbva|bancomer|hsbc|banorte|scotiabank|scotia|inbursa|invex|afirme|banregio|hey|american express|amex";
const cap = (s: string) => s.toLowerCase().replace(/(^| )(\S)/g, (_, a, b) => a + b.toUpperCase());

/** El producto dentro de un trozo que ya se sabe que habla de la tarjeta. */
export function productoEn(trozo: string): string | undefined {
  const s = trozo.replace(/\s+/g, " ").trim(), niv = s.match(new RegExp(`\\b(${NIVEL})\\b`, "i"))?.[1];
  for (const [rx, n] of P) {
    const m = s.match(new RegExp(`(?:^|[^\\p{L}\\p{N}])(${rx})(?![\\p{L}\\p{N}])`, "iu")); if (!m) continue;
    if (FLOJAS.test(n) && !new RegExp(`(?:tarjeta|tdc|cr[eé]dito|d[eé]bito|digital|${BANCO}|\\btu) ?$`, "i").test(s.slice(0, m.index! + m[0].length - m[1].length)) && !new RegExp(`^ (?:${BANCO})\\b`, "i").test(s.slice(m.index! + m[0].length))) continue;
    return niv && !n.toLowerCase().includes(niv.toLowerCase()) ? `${n} ${cap(niv)}` : n;
  }
  return niv ? cap(niv) : undefined;
}

export function nombresEn(texto: string, tjAviso?: string): Nombre[] {
  const t = String(texto || "").replace(/[*|•]/g, " ").replace(/\s+/g, " ").slice(0, 9000), out: Record<string, Nombre> = {};
  const pon = (x: Nombre) => { const y = out[x.tj]; out[x.tj] = !y ? x : { ...y, ...((x.nf || 0) > (y.nf || 0) ? { n: x.n, nf: x.nf } : {}), tipo: y.tipo || x.tipo, ...(y.dig === false || x.dig === false ? { dig: false } : y.dig || x.dig ? { dig: true } : {}) }; };
  for (const m of t.matchAll(/(?:terminaci[oó]n|terminada en|que termina en|termina en)(?: n[uú]mero)?\s*:?\s*x*(\d{4})(?!\d)/gi)) {
    const antes = t.slice(Math.max(0, m.index! - 110), m.index!), k = antes.toLowerCase().lastIndexOf("tarjeta"), trozo = k >= 0 ? antes.slice(k) : antes.slice(-45);
    if (k < 0 && !new RegExp(`\\b(?:${BANCO}|tdc|tdd)\\b`, "i").test(trozo)) continue; // «cuenta terminación 1234» no es una tarjeta
    if (/[.!?] [A-ZÁÉÍÓÚ¡¿]/.test(trozo)) continue;
    const n = productoEn(trozo), dig = /\bdigital\b/i.test(trozo), tipo = /d[eé]bito/i.test(trozo) || /n[oó]mina/i.test(n || "") ? "debito" : /cr[eé]dito|\btdc\b/i.test(trozo) ? "credito" : undefined;
    pon({ tj: m[1], ...(n ? { n, nf: 2 } : {}), ...(tipo ? { tipo } : {}), ...(dig ? { dig } : n ? { dig: false } : {}) });
  }
  // «Date más gusto con tu cuenta Nómina… tu tarjeta 1234»
  const c = t.match(/con tu cuenta ([\p{L} ]{3,24}?)\. .{0,120}?\btu tarjeta (\d{4})(?!\d)/iu), cn = c && productoEn(`tarjeta ${c[1]}`);
  if (c && cn) pon({ tj: c[2], n: cn, nf: 1, tipo: "debito" });
  // «Sigue acumulando cashback usando tu tarjeta LikeU.» El aviso es de una sola tarjeta.
  const u = tjAviso && t.match(/\busando tu tarjeta (?:de )?([\p{L}\d ]{3,30}?)\./iu), un = u && productoEn(`tarjeta ${u[1]}`);
  if (tjAviso && un) pon({ tj: tjAviso, n: un, nf: 1, ...(/n[oó]mina/i.test(un) ? { tipo: "debito" as const } : {}) });
  return Object.values(out);
}

const generica = (n?: string) => !n || n === "Crédito" || n === "Débito";
// deno-lint-ignore no-explicit-any
type Fichas = Record<string, any>;
/** Suma lo aprendido. Lo dicho junto a la terminación le gana a lo del encabezado; nunca se borra un nombre por uno más vago. */
export function ponerNombres(F: Fichas, banco: string, xs: Nombre[]): { fichas: Fichas; nuevas: string[] } {
  const fichas = { ...F }, nuevas: string[] = [];
  for (const x of xs) {
    const k = fichas[x.tj] ? x.tj : Object.keys(fichas).find((q) => fichas[q].num === x.tj && fichas[q].banco === banco) || x.tj, y = fichas[k];
    if (y && y.banco !== banco) continue;
    if (!y && Object.keys(fichas).length >= 40) continue;
    const z = { ...(y || { banco, tipo: x.tipo || "credito", n: x.tipo === "debito" ? "Débito" : "Crédito" }) };
    if (x.tipo && !/^(Joy|Azul)$/.test(z.n)) { if (generica(z.n)) z.n = x.tipo === "debito" ? "Débito" : "Crédito"; z.tipo = x.tipo; }
    if (x.n && (generica(z.n) || (x.nf || 0) >= (z.nf || 1))) { if (z.n !== x.n) nuevas.push(k); z.n = x.n; z.nf = x.nf; }
    if (x.dig === false) z.dig = false; else if (x.dig && z.dig !== false) z.dig = true;
    fichas[k] = z;
  }
  return { fichas, nuevas };
}
