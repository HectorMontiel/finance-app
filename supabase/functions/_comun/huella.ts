// La huella de un cobro: lo que lo distingue de otro igual. Dos avisos con la misma huella son el mismo cobro;
// dos cobros iguales con huella distinta son dos. Autorización y rastreo los trae el banco; si no, el segundo exacto.
export function huella(t: string, h?: string): Record<string, string> {
  const p = String(t || "").replace(/[*|]/g, " ").replace(/\s+/g, " "), o: Record<string, string> = {};
  const aut = p.match(/\b(?:auto\.|(?:n(?:[uú]mero|[uú]m\.?|o\.)? (?:de )?)?autorizaci[oó]n(?: no\.?)?|c[oó]digo de autorizaci[oó]n)\s*[:#]?\s*([a-z0-9]{4,12})\b/i)?.[1];
  if (aut && /\d{3}/.test(aut)) o.aut = aut.toUpperCase();
  const ras = p.match(/\b(?:clave de rastreo|folio(?: (?:de (?:la )?)?(?:operaci[oó]n|transacci[oó]n|movimiento|interbancario|[uú]nico))?)\s*(?:no\.?)?\s*[:#]?\s*([a-z0-9-]{6,40})\b/i)?.[1];
  if (ras && /\d{4}/.test(ras)) o.ras = ras.toUpperCase();
  if (h) for (const x of p.matchAll(/\b(\d{1,2}):(\d{2}):(\d{2})\b/g)) if (x[2] === h.slice(3, 5) && +x[1] % 12 === +h.slice(0, 2) % 12) { o.seg = x[3]; break; }
  return o;
}
export const conHuella = <T extends { h?: string; extra?: Record<string, string> }>(m: T, t: string): T => {
  const o = huella(t, m.h);
  return Object.keys(o).length ? { ...m, extra: { ...o, ...(m.extra || {}) } } : m;
};
