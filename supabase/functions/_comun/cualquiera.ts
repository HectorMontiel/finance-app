// Compras, retiros, depósitos y transferencias de cualquier banco de México que avise por correo, sin depender de su diseño.
// Entiende los dos modos de escribirlo: con rótulos («Operación: COMPRA EN … Importe: …») y en frase («Realizaste una compra por $… en …»).
import { llano } from "./creditos.ts";
import { fechaHora, montos } from "./general.ts";

export interface Suelto { tipo: string; m: number; c: string; f: string; h: string; num: string; clase: "credito" | "debito" | ""; pagoTj?: boolean; dest?: string; duda: string[] }

const NO = /rechaz|declinad|no (?:se )?pudo|fallid|no fue (?:posible|autoriz|exitos)|no autorizad[oa]|cancelacion|cancelad[oa]|bloque|extemporanea|modificacion|cambio de (?:nip|limite|contrasena)|codigo de (?:seguridad|verificacion)|preaprobad|preautoriz|programad[oa]|te invitamos|promocion|sorteo|participa/;
const FIN = "(?= (?:fecha|hora|importe|monto|cantidad|total|cuenta|tarjeta|folio|referencia|autorizacion|no\\. |numero|clave|banco|canal|concepto|comision|terminacion|con (?:tu|su|la|cargo|terminacion|fecha)|por (?:un|la)|a las|desde|usando|mediante|rfc|e-?mail|entidad|clabe|ciudad|estado|tipo|si no)\\b| el (?:dia )?\\d| por \\$|,|\\. |\\.$| ?\\$| -->|$)";
const HECHO = /(?:se )?(?:ha )?(?:realiz|registr|efectu|autoriz|aprob|hic|proces|aplic|carg|cobr|recib|deposit|transfir|transfer|retir|pag|compr|us|envi)(?:o|ado|ada|aste|iste|imos|amos)\b|datos de la operacion|exitos[ao]|notificacion de|aviso de|alerta de/;
const TIPOS: [RegExp, string][] = [
  [/retiro (?:de efectivo|en|por|sin|con|atm|cajero)|disposicion (?:de|en) efectivo|retiraste/, "retiro"],
  [/spei recibid|(?:transferencia|spei|orden de pago|traspaso)(?: \w+){0,3} (?:recibid|a (?:tu|su) favor)|(?:pago|deposito|abono|dispersion) (?:de )?(?:tu |su )?nomina|abono (?:spei|a (?:tu|su) cuenta|en (?:tu|su) cuenta|por|de)|recibiste|te (?:deposit|transfir|enviar)|deposito (?:a|en|recibid|por|de|bancario|exitos)|transferencia recibida|instruccion de deposito/, "deposito"],
  [/transferencia|transferiste|enviaste|spei enviad/, "transferencia"],
  [/compra|consumo|pagaste|domiciliacion|pago de servicio|cargo recurrente|pago (?:con|en|por)/, "compra"],
];
const PAGO_TJ = /(?:pago|abono) (?:de|a|en|para|recibido en|aplicado a) (?:tu |su |la )?(?:tarjeta de credito|tdc|tarjeta)\b|recibimos (?:tu|su) pago|gracias por (?:tu|su) pago/;
/** Mandar dinero con otro nombre: Banorte le dice «COMPRA ORDEN DE PAGO SPEI». No es una compra. */
const ENVIO = /orden de pago|\bspei\b|transferencia|traspaso/, ENTRA = /recib|abono|deposito|a (?:tu|su) favor|entrante/, ENVIO_CAB = /(?:compra|cargo|pago|retiro|consumo) (?:de |por |via |con |una? )*(?:orden de pago|spei|transferencia|traspaso)/;
const MIAS = /cuentas? propias?|entre (?:tus|sus|mis) cuentas|mismo titular/, DEVOL = /devolucion|reembolso/;
const limpio = (s: string) => s.replace(/<[^>]*>?|\*+\d*/g, " ").replace(/\s+/g, " ").replace(/^[\s.,:;«»"'-]+|[\s.,:;«»"'-]+$/g, "").toUpperCase().slice(0, 60);
const saca = (t: string, r: string) => limpio(t.match(new RegExp(r))?.[1] || "");

export function leerCualquiera(asunto: string, texto: string, llegada: string): Suelto | null {
  const a = llano(asunto).trim(), t = llano(texto).replace(/[\u200b-\u200f\ufeff\u00ad]/g, "").replace(/ +/g, " ").slice(0, 3000), cab = `${a} . ${t.slice(0, 900)}`;
  const op = t.match(new RegExp(`(?:tipo de )?(?:operacion|movimiento|transaccion|concepto de operacion) ?: ?(.{3,70}?)${FIN}`))?.[1] || "";
  const dev = DEVOL.test(`${a} . ${op}`), inicio = `${a} . ${t.slice(0, 450)}`;
  if (NO.test(inicio) || (!dev && DEVOL.test(inicio)) || !HECHO.test(cab)) return null;
  // Qué tarjeta o cuenta es: la primera que se nombra es la tuya.
  const x = t.match(/(?:terminaci?on|terminada en|termina en|final(?:iza en)?|(?:cuenta|tarjeta|tdc|tdd|plastico)(?: (?:de )?(?:credito|debito|digital|cheques|nomina|banorte|hsbc|inbursa|scotiabank|titular|no\.?|numero))*) ?:? ?(?:numero|no\.?)? ?[*•x.\s#-]*(\d{3,5})(?!\d|[/:.,]\d)|[*•x]{2,}[ -]?(\d{3,5})(?!\d)/), num = (x?.[1] || x?.[2] || "").slice(-4);
  // Una tarjeta nueva o recién activada: se agrega aunque no haya compra.
  if (num && /activacion de (?:tu )?tarjeta|(?:tu|su) (?:nueva )?tarjeta [^.$]{0,60}(?:activad|activa\b|lista para)/.test(cab)) return { tipo: "", m: 0, c: "", f: llegada.slice(0, 10), h: "", num: num, clase: /debito|cuenta/.test(cab) ? "debito" : /credito/.test(cab) ? "credito" : "", pagoTj: true, duda: [] };
  const donde = (s: string) => TIPOS.map(([r, k]) => ({ k, i: s.search(r) })).filter((x) => x.i >= 0).sort((p, q) => p.i - q.i)[0]?.k || "";
  const visto = donde(op) || donde(cab) || (/\bcargo\b/.test(cab) ? "compra" : ""), envio = op ? ENVIO.test(op) : visto === "compra" && ENVIO_CAB.test(cab);
  const tipo = dev ? "deposito" : envio && visto !== "retiro" ? (ENTRA.test(op) || (!op && visto === "deposito") ? "deposito" : "transferencia") : visto; if (!tipo) return null;
  // Sin terminación no se sabe de quién es: un banco también cobra por otros (pagos en línea de gobierno, escuelas…) con tarjetas ajenas.
  if (!num || /forma de pago ?: ?tarjeta|girado instrucciones/.test(t)) return null;
  const [, posibles, claros] = montos(t.replace(/\bmn\b/g, "m.n.")), duda: string[] = [];
  if (!posibles.length) return null;
  const m = claros.length === 1 ? claros[0] : claros.length ? Math.max(...claros) : posibles.length === 1 ? posibles[0] : posibles[0];
  if ((claros.length !== 1 && posibles.length > 1) || /(?:usd|us\$|dolares|\bdls\b)/.test(t.slice(0, 900)) && !/\bmxn\b|m\.n\.|\bmn\b|pesos/.test(t.slice(0, 900))) duda.push("monto");
  let [f, h] = fechaHora(t, llegada); const s = t.match(/\d{1,2}[/-](?:[a-z]{3}|\d{2}) (\d{2}):(\d{2})/); // «10/feb 08:14:03», sin año
  if (!h && s && +s[1] < 24) h = `${s[1]}:${s[2]}`; if (!h && f === llegada.slice(0, 10)) h = llegada.slice(11, 16);
  const cr = cab.search(/tarjeta de credito|\btdc\b|credito terminaci/), de = cab.search(/tarjeta de debito|\btdd\b|(?:tu|su) cuenta\b|cuenta (?:de )?(?:cheques|nomina|digital|debito|origen|asociada|enlace)|de nomina/), clase = cr >= 0 && (de < 0 || cr < de) ? "credito" : de >= 0 || (tipo !== "compra" && !dev) ? "debito" : "";
  const base = { tipo, m, f, h, num: num, clase: clase as Suelto["clase"], duda };
  if (PAGO_TJ.test(`${op} . ${a}`) || (!op && PAGO_TJ.test(t.slice(0, 300)) && !/compra/.test(cab))) return { ...base, c: "", pagoTj: true };
  let c = "";
  // A dónde fue, si lo dice: con eso la app sabe si es una tarjeta tuya.
  const dest = tipo === "transferencia" ? t.match(/(?:clabe|cuenta|plastico|tarjeta|celular)(?: \w+){0,3} (?:destino|beneficiari[ao]|del beneficiario) ?:?[ -]*[*•x\d -]*?(\d{4})(?!\d)/)?.[1] || "" : "";
  const bco = tipo === "transferencia" ? saca(t, `(?:banco|institucion)(?: de)? (?:destino|receptora?|del beneficiario) ?: ?(.{2,30}?)${FIN}`) : "";
  if (dev) { const q = saca(t, `(?:nombre del comercio|comercio|establecimiento) ?: ?(.{2,50}?)${FIN}`) || saca(t, `(?:devolucion|reembolso)[^$]{0,40}?(?:\\$ ?[\\d,.]+ ?(?:mxn|m\\.?n\\.?|pesos)?)? (?:de|en) (?!tu |su |la |el |un |una |\\$|\\d)(.{2,50}?)${FIN}`); c = `DEVOLUCION ${q}`.trim(); }
  else if (tipo === "transferencia" && MIAS.test(op || cab)) c = "ENTRE MIS CUENTAS";
  else if (tipo === "retiro") c = "RETIRO EN CAJERO";
  else if (tipo === "deposito") c = saca(t, `(?:nombre del (?:remitente|ordenante)|remitente|ordenante) ?: ?(.{2,50}?)${FIN}`) || saca(t, `(?:enviado por|de parte de|recibiste [^$]{0,30}\\$ ?[\\d,.]+ ?(?:mxn|m\\.?n\\.?|pesos)? de) (?!tu |su )(.{2,50}?)${FIN}`) || "DEPÓSITO";
  else if (tipo === "transferencia") c = saca(t, `(?:nombre del (?:beneficiario|destinatario)|beneficiario|destinatario) ?: ?(.{2,50}?)${FIN}`) || saca(t, `(?:(?:transferiste|enviaste|transferencia)[^:]{0,50}? a|a favor de) (?!tu |su |la |una |otr|cuenta|terceros)(.{2,50}?)${FIN}`) || (bco ? `${bco}${dest ? ` ·${dest}` : ""}` : dest ? `CUENTA ·${dest}` : "TRANSFERENCIA");
  else {
    c = /pago de servicios?$|pago (?:por )?concentracion/.test(op.trim()) ? "PAGO DE SERVICIOS" : saca(op, "(?:compra|pago|consumo|cargo|domiciliacion) (?:en|de|a) (.{2,60})$") || saca(t, `(?:nombre del comercio|comercio|establecimiento|tienda|negocio|lugar de compra|lugar|descripcion) ?: ?(.{2,60}?)${FIN}`)
      || saca(t, `(?:compra|consumo|cargo|pago|pagaste|compraste)[^:$]{0,60}?(?: (?:por|de) (?:un monto de |la cantidad de |un importe de )?\\$? ?[\\d,.]+ ?(?:mxn|m\\.?n\\.?|pesos)?)?(?: con [^$]{4,60}?)? (?:en|a) (?![*•x\\d]{3,}\\b|\\*|tu |su |la |el |linea|efectivo|meses|\\d+ meses)(.{2,60}?)${FIN}`)
      || saca(t, `\\$ ?[\\d,.]+ ?(?:mxn|m\\.?n\\.?|pesos)?[^$]{0,60}? en (?!tu |su |la |el |linea|\\d)(.{2,60}?)${FIN}`) || saca(t, `(?:el comercio|el establecimiento|la tienda) (.{2,60}?)${FIN}`);
    if (/concentracion/.test(op)) duda.push("tipo");
    if (!c || /^\d+$/.test(c)) { c = "COMERCIO SIN NOMBRE"; duda.push("comercio"); }
  }
  return { ...base, c, ...(dest ? { dest } : {}) };
}
