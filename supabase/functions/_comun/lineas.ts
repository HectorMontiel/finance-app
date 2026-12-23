// La línea de crédito que dice tu banco. Sólo cuenta la que ya tienes: «te ofrecemos», «preaprobado» o «hasta $» son ofertas.
import { llano, prestaDe } from "./creditos.ts";

export interface Linea { banco: string; num: string; m: number; f: string }
const OFERTA = /pre-?aprobad|preautorizad|te ofrecemos|solo queda confirm|cuando lo aceptes|acept(?:a|alo|ala|elo|ela)\b(?! (?:que|los))|aproximada|podrias|podras tener|explora(?:r)? |solicita(?:la|lo)?\b|invita|no es posible|por ahora no|rechazad|declinad|por encima del limite|limite de transacc|limite por transacc|hasta (?:por )?\$|simula/;
const QUE = "(?:limite|linea)(?: de credito)?(?: (?:autorizad[oa]|aprobad[oa]|otorgad[oa]|total|actual|definitiv[oa]|asignad[oa]))?", TJ = "(?: de tu tarjeta(?: de credito)?(?: [a-z ]{0,30}?)?(?:(?:con )?(?:terminacion|terminada en) [*•x ]*\\d{3,4})?)?", M = "(?:mxn |mn )?\\$ ?([\\d,]+(?:\\.\\d{2})?)(?![\\d,])";
const DICE = [new RegExp(`nuev[oa] ${QUE}${TJ}(?: ahora)?(?: es| sera| quedo)?(?: de| en)?:? ?${M}`), new RegExp(`limite de credito(?: (?:autorizado|aprobado|total|actual))?${TJ}(?: es| quedo)?(?: de| en)?:? ?${M}`), new RegExp(`${QUE}${TJ}(?: (?:es|aumento|subio|cambio|paso|quedo|disminuyo|bajo)(?: de \\$ ?[\\d,.]+)?)(?: de| a| en)?:? ?${M}`), new RegExp(`(?:linea|limite) de credito (?:autorizad[oa]|aprobad[oa]|otorgad[oa]|total|definitiva):? (?:de |por )?${M}`)];
export function leerLinea(de: string, asunto: string, texto: string, llegada: string): Linea | null {
  const banco = prestaDe(de); if (!banco || /@(?:[\w-]+\.)*(?:marketing|envios|promo\w*)\./i.test(de)) return null;
  const a = llano(asunto), t = llano(texto).slice(0, 3000), todo = `${a} · ${t}`;
  if (!/tarjeta/.test(todo) || !/limite|linea/.test(todo) || OFERTA.test(todo)) return null;
  const x = DICE.map((r) => todo.match(r)).find(Boolean), m = x ? parseFloat(x[1].replace(/,/g, "")) : 0;
  if (!(m >= 500 && m <= 5e6)) return null;
  return { banco, num: todo.match(/(?:terminacion|terminada en|termina en):? [*•x ]*(\d{3,4})\b/)?.[1] || "", m, f: llegada.slice(0, 10) };
}
/** Una por tarjeta: la más reciente que dijo el banco. */
export function juntarLineas(antes: Linea[], nuevas: Linea[]): Linea[] {
  const L = new Map<string, Linea>();
  for (const x of [...(antes || []), ...nuevas].sort((p, q) => p.f.localeCompare(q.f))) L.set(`${x.banco}:${x.num}`, x);
  return [...L.values()];
}
