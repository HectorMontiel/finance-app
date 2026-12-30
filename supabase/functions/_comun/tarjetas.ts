// Qué tarjeta es: banco, producto y terminación que dice un aviso.
export interface Ficha { banco: string; tipo: string; n: string; ad?: boolean }

/** Bancos además de los tres principales. Sólo se buscan donde va el nombre de la tarjeta, nunca en el comercio. */
const OTROS: [RegExp, string][] = [[/\bnu\b|nubank/, "nu"], [/hsbc/, "hsbc"], [/banorte/, "banorte"], [/scotia/, "scotiabank"], [/american express|\bamex\b/, "amex"], [/inbursa/, "inbursa"], [/hey ?banco|\bhey\b/, "hey"],
  [/\bstori\b/, "stori"], [/\bklar\b/, "klar"], [/\bplata card|tarjeta plata\b/, "plata"], [/rappi/, "rappi"], [/mercado ?pago/, "mercadopago"], [/invex|volaris/, "invex"], [/\bual[aá]\b/, "uala"], [/afirme/, "afirme"], [/banregio/, "banregio"], [/didi/, "didi"], [/liverpool/, "liverpool"], [/falabella|\bsoriana\b/, "falabella"],
  [/banco azteca/, "azteca"], [/bancoppel/, "bancoppel"], [/banbajio|bajionet|banco del bajio/, "banbajio"], [/multiva/, "multiva"], [/\bmifel\b/, "mifel"], [/banjercito/, "banjercito"], [/banco del bienestar/, "bienestar"], [/openbank/, "openbank"], [/revolut/, "revolut"], [/spin by oxxo/, "spin"], [/sabadell/, "sabadell"], [/ve por mas/, "vepormas"], [/bancrea/, "bancrea"], [/actinver|\bdinn\b/, "actinver"], [/kapital bank/, "kapital"], [/\bbineo\b/, "bineo"], [/\bvexi\b/, "vexi"], [/\bklu\b/, "klu"], [/\bnelo\b/, "nelo"], [/\balbo\b/, "albo"], [/fondeadora/, "fondeadora"], [/\bbroxel\b/, "broxel"], [/suburbia/, "suburbia"], [/palacio de hierro/, "palacio"], [/\bsears\b/, "sears"], [/consubanco/, "consubanco"], [/compartamos/, "compartamos"]];
export const otroBancoDe = (s: string) => OTROS.find(([r]) => r.test(s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()))?.[1];

/** «JOY BANAMEX ADICIONAL» → { n: "Joy", tipo: "credito", ad: true } */
export function fichaDe(banco: string, producto: string): Ficha {
  const p = producto.toUpperCase(), ad = /ADICIONAL/.test(p), debito = /D[EÉ]BITO|MI ?CUENTA|N[OÓ]MINA|AHORRO|PRIORITY|CHEQUE/.test(p);
  const n = p.replace(/\b(CITIBANAMEX|BANAMEX|BBVA|BANCOMER|SANTANDER|ADICIONAL|TITULAR|DIGITAL|F[IÍ]SICA|TARJETA|TDC|TDD|CR[EÉ]DITO|D[EÉ]BITO|TERMINACI[OÓ]N|DE|LA|TU)\b/g, " ").replace(/[^A-ZÁÉÍÓÚÑÜ0-9 ]/g, " ").replace(/\s+/g, " ").trim().slice(0, 28);
  return { banco, tipo: debito ? "debito" : "credito", n: n ? n.toLowerCase().replace(/(^| )(\S)/g, (_, a, b) => a + b.toUpperCase()) : debito ? "Débito" : "Crédito", ...(ad ? { ad } : {}) };
}
export const claveProd = (banco: string, n: string) => `${banco}|${n.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()}`;
