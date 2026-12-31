/** Une los dos archivos de la Comisión Nacional de Energía: dónde está cada estación y a cuánto vende. */
export type Estacion = { id: number; n: string; lat: number; lon: number; r: number | null; p: number | null; d: number | null };
const TIPO: Record<string, "r" | "p" | "d"> = { regular: "r", premium: "p", diesel: "d" };
const limpio = (s: string) => s.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/\s+/g, " ").trim().slice(0, 90);
/** Hay precios mal capturados (0.01, 1.00): lo que no puede ser un precio de México se ignora. */
const posible = (v: number) => (v >= 15 && v <= 45 ? Math.round(v * 100) / 100 : null);
export function leerEstaciones(lugares: string, precios: string): Estacion[] {
  const P = new Map<string, { r: number | null; p: number | null; d: number | null }>();
  for (const [, id, b] of precios.matchAll(/<place place_id="(\d+)">([\s\S]*?)<\/place>/g)) {
    const x = P.get(id) || { r: null, p: null, d: null };
    for (const [, t, v] of b.matchAll(/type="(\w+)">\s*([\d.]+)\s*</g)) if (TIPO[t]) x[TIPO[t]] = posible(+v);
    P.set(id, x);
  }
  const out: Estacion[] = [];
  for (const [, id, b] of lugares.matchAll(/<place place_id="(\d+)">([\s\S]*?)<\/place>/g)) {
    const x = P.get(id), v = (t: string) => (b.match(new RegExp(`<${t}>([\\s\\S]*?)</${t}>`)) || [])[1] || "";
    const lon = +v("x"), lat = +v("y");
    if (!x || (x.r == null && x.p == null && x.d == null) || !(lat > 14 && lat < 33.5 && lon > -118.6 && lon < -86)) continue;
    P.delete(id); out.push({ id: +id, n: limpio(v("name")), lat, lon, ...x });
  }
  return out;
}
