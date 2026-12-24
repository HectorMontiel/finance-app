// Qué contraseña lleva el PDF según el propio correo del banco. No busca la contraseña: busca la frase que la explica.
export interface Pista { t: string; txt: string }
const TIPOS: [string, RegExp][] = [
  ["rfc", /\brfc\b|registro federal/i],
  ["curp", /\bcurp\b/i],
  ["nac", /fecha de (tu )?nacimiento|naciste/i],
  ["cliente", /n[uú]mero de cliente|c[oó]digo de cliente/i],
  ["tarjeta", /[uú]ltimos \w+ (d[ií]gitos|n[uú]meros)/i],
  ["cp", /c[oó]digo postal/i],
  ["propia", /(contrase[ñn]a|clave)[^.]{0,40}que (t[uú] )?(ya )?(creaste|elegiste|generaste|definiste|registraste|estableciste|conoces|configuraste)/i],
];
const CLAVE = /contrase[ñn]a|\bclave\b|llave de acceso|password/i, ABRIR = /proteg|abrir|abre\b|abrirl|archivo|adjunt|\bpdf\b|clave de acceso|visualiz|consultar(lo)?|descarg|ingresa|escribe|captura|digita/i;
const AVISO = /nunca|jam[aá]s|no (la |las |los )?compart|no solicit|confidencial|recupera|restablec|olvidaste tu contrase|banca (en l[ií]nea|por internet)/i;

export function pistaDe(texto: string): Pista | null {
  const T = (texto || "").replace(/https?:\/\/\S+/g, " ").replace(/[*|]+/g, " ").replace(/\s+/g, " ");
  let mejor: Pista | null = null, pts = 0;
  for (const cruda of T.split(/(?<=[.!?])\s+|\s(?=\d\s?[.)]\s)|\s[•·]\s/)) {
    const f = cruda.trim(); if (f.length < 12 || !CLAVE.test(f) || !ABRIR.test(f) || AVISO.test(f)) continue;
    const L = TIPOS.filter(([, r]) => r.test(f)).map(([k]) => k), solo = L.filter((k) => k !== "propia");
    let t = solo.length > 1 ? "otra" : solo[0] || L[0] || "";
    if (t === "rfc" && /sin (la |tu |incluir (la )?)?homoclave|primer[oa]s (10|diez)|(10|diez) primer[oa]s|(10|diez) (caracteres|posiciones|d[ií]gitos)/i.test(f)) t = "rfc10";
    const p = (t ? 3 : 0) + (/proteg|clave de acceso|para abrir|abrirlo|contrase[ñn]a (es|ser[aá])/i.test(f) ? 2 : 0) + (/estado de cuenta|archivo|pdf/i.test(f) ? 1 : 0);
    if (p > pts && p >= 3) { pts = p; mejor = { t, txt: recorta(f.replace(/^\d\s?[.)]\s*/, "")) }; }
  }
  return mejor;
}
/** La frase completa si cabe; si no, el pedazo donde habla de la contraseña. */
function recorta(f: string) {
  if (f.length <= 190) return f;
  const i = Math.max(0, f.search(CLAVE) - 90), a = i ? f.indexOf(" ", i) + 1 : 0, b = f.slice(a, a + 190), c = a + 190 < f.length ? b.slice(0, b.lastIndexOf(" ")) + "…" : b;
  return (a ? "…" : "") + c;
}
