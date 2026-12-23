// Créditos que no son tarjeta (auto, casa, personal, nómina…): lo que dice el correo de cada banco o financiera.
// Sólo se cree un pago ya hecho, con su monto y su fecha; la publicidad de «tienes un crédito preaprobado» no cuenta.
export const PRESTAN: Record<string, string[]> = {
  bbva: ["bbva.mx", "bbva.com"], santander: ["santander.com.mx"], banamex: ["banamex.com"], banorte: ["banorte.com"], hsbc: ["hsbc.com.mx"], scotiabank: ["scotiabank.com.mx"], inbursa: ["inbursa.com"], afirme: ["afirme.com"], banregio: ["banregio.com"], hey: ["heybanco.com"], banbajio: ["bb.com.mx"], bancoppel: ["bancoppel.com"], azteca: ["bancoazteca.com.mx"], mifel: ["mifel.com.mx"], nu: ["nu.com.mx"], mercadopago: ["mercadopago.com.mx", "mercadopago.com"], stori: ["storicard.com"], klar: ["klar.mx"], rappi: ["rappicard.mx"], amex: ["americanexpress.com"], liverpool: ["liverpool.com.mx"], uala: ["uala.mx"], plata: ["platacard.mx"], invex: ["invex.com"],
  infonavit: ["infonavit.org.mx"], fovissste: ["fovissste.gob.mx"], nissan: ["nrfm.com.mx"], gm: ["gmfinancial.com"], toyota: ["toyotafinancial.com.mx"], vw: ["vwfs.com"], ford: ["ford.com"], cetelem: ["cetelem.com.mx"], kueski: ["kueski.com"],
};
/** Sólo la dirección, nunca el nombre que muestra. */
export function prestaDe(de: string): string {
  const d = (de.match(/<([^<>]+)>\s*$/)?.[1] || de).trim().toLowerCase().split("@").pop() || "";
  return Object.keys(PRESTAN).find((k) => PRESTAN[k].some((x) => d === x || d.endsWith("." + x))) || "";
}
export const CONSULTA_CREDITOS = `{${Object.values(PRESTAN).flat().map((d) => `from:${d}`).join(" ")}} subject:{credito crédito prestamo préstamo hipoteca hipotecario mensualidad contratacion contratación limite límite linea línea}`;

export interface AvisoCredito { banco: string; tipo: string; num: string; pago?: { f: string; h: string; m: number }; van?: number; de?: number; f?: string; total?: number }
const MES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
export const llano = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ");
const TIPOS: [RegExp, string][] = [
  [/(?:credito|prestamo)(?: de| del| al)? ?(?:tu )?(?:auto|automotriz|coche|vehiculo)\b|tipo de credito:? ?auto/, "automotriz"], [/hipotec|credito (?:de |a la )?(?:casa|vivienda)|tipo de credito:? ?(?:hipo|vivienda)/, "hipotecario"],
  [/(?:credito|prestamo|adelanto) (?:de |sobre )?nomina|tipo de credito:? ?nomina/, "nomina"], [/(?:credito|prestamo) (?:educativo|estudiantil)/, "educativo"], [/(?:credito|prestamo) (?:personal|simple|al consumo|en efectivo)|pago (?:de |del |a )(?:tu )?prestamo|tipo de credito:? ?(?:personal|consumo)/, "personal"],
];
const DE_CASA: Record<string, string> = { infonavit: "hipotecario", fovissste: "hipotecario", nissan: "automotriz", gm: "automotriz", toyota: "automotriz", vw: "automotriz", ford: "automotriz", cetelem: "automotriz", kueski: "personal" };
function fechaDe(t: string, llegada: string): string {
  const a = t.match(/fecha[^\d]{0,30}(\d{1,2}) (?:de )?([a-z]{3,10})\.?(?: de| del)? (\d{4})/), n = t.match(/fecha[^\d]{0,30}(\d{1,2})[/-](\d{1,2})[/-](\d{4})/), i = t.match(/fecha[^\d]{0,30}(\d{4})-(\d{2})-(\d{2})/), p = (x: string | number) => String(x).padStart(2, "0");
  const f = a && MES.indexOf(a[2].slice(0, 3)) >= 0 ? `${a[3]}-${p(MES.indexOf(a[2].slice(0, 3)) + 1)}-${p(a[1])}` : i ? `${i[1]}-${i[2]}-${i[3]}` : n ? `${n[3]}-${p(n[2])}-${p(n[1])}` : "", l = llegada.slice(0, 10);
  return f && !isNaN(Date.parse(f)) && f <= new Date(Date.parse(l) + 2 * 864e5).toISOString().slice(0, 10) && f >= new Date(Date.parse(l) - 45 * 864e5).toISOString().slice(0, 10) ? f : l;
}
export function leerCredito(de: string, asunto: string, texto: string, llegada: string): AvisoCredito | null {
  const banco = prestaDe(de); if (!banco) return null;
  const a = llano(asunto), t = llano(texto).slice(0, 6000), todo = `${a} ${t.slice(0, 1500)}`;
  if (/tarjeta de credito/.test(a) || /rechaz|declin|no (?:se )?(?:pudo|fue|realiz)|cancel|devuelt/.test(a)) return null;
  const tipo = TIPOS.find(([re]) => re.test(a))?.[1] || TIPOS.find(([re]) => re.test(t))?.[1] || DE_CASA[banco] || ""; if (!tipo) return null;
  const num = (t.match(/(?:numero|no\.?|num\.?) de (?:credito|prestamo|contrato):? ?[*x• ]*(\d[\d -]{2,26}\d)/)?.[1] || "").replace(/\D/g, "").slice(-4);
  const x = t.match(/(?:recibo|pago|mensualidad|amortizacion|parcialidad)[^\d$]{0,16}(\d{1,3}) (?:de|\/) (\d{1,3})(?![\d.,/-]| de? ?[a-z]{3,10} )/), van = x && +x[1] <= +x[2] && +x[2] >= 2 && +x[2] <= 480 ? { van: +x[1], de: +x[2] } : {}, f = fechaDe(t, llegada);
  const hecho = /(?:pago|cargo|mensualidad)\b.{0,60}\b(?:exitos|aplicad|realizad|recibid|procesad)|(?:recibimos|registramos|aplicamos) (?:el |tu |un )?pago|pagaste|importe pagado|gracias por tu pago/.test(todo) && !/preaprobad|solicita|te prestamos|obten|contrata (?:ya|hoy|tu)/.test(a);
  // Lo que te prestaron, si el aviso lo dice.
  const p = t.match(/(?:monto|importe|linea) (?:total |original )?(?:del credito|del prestamo|de(?:l)? (?:tu )?(?:credito|prestamo)|otorgado|autorizad[oa]|dispuesto|prestado)(?: es)?(?: de)?:? ?(?:mxn )?\$ ?([\d,]+(?:\.\d{2})?)/), pr = p ? parseFloat(p[1].replace(/,/g, "")) : 0, total = pr >= 500 && pr <= 5e7 ? { total: pr } : {};
  const m = t.match(/(?:importe|monto|total|cantidad)(?: pagad[oa]| del pago| de(?:l)? cargo| de (?:tu |la )?mensualidad)?:? ?(?:mxn )?\$ ?([\d,]+\.\d{2})/) || t.match(/(?:pago|pagaste|mensualidad)[^$]{0,40}\$ ?([\d,]+\.\d{2})/), v = m ? Math.round(parseFloat(m[1].replace(/,/g, "")) * 100) / 100 : 0;
  if (hecho && v > 0) return { banco, tipo, num, f, ...van, ...total, pago: { f, h: t.match(/hora[^\d]{0,20}(\d{2}:\d{2})/)?.[1] || "", m: v } };
  if (/contratacion.{0,20}(?:fue )?exitosa/.test(todo) && /contratacion de (?:un |tu )?(?:credito|prestamo)/.test(t)) return { banco, tipo, num, f, ...total };
  return null;
}
export type Creditos = Record<string, { banco: string; tipo: string; num: string; m?: number; f?: string; van?: number; de?: number; desde?: string; total?: number; pagos: { f: string; h: string; m: number }[] }>;
/** Junta los avisos por crédito. El mismo pago avisado dos veces es uno. */
export function juntarCreditos(antes: Creditos, avisos: AvisoCredito[]): Creditos {
  const C: Creditos = JSON.parse(JSON.stringify(antes || {}));
  for (const a of [...avisos].sort((x, y) => (x.f || "").localeCompare(y.f || ""))) {
    const k = Object.keys(C).find((q) => C[q].banco === a.banco && C[q].tipo === a.tipo && (!a.num || !C[q].num || C[q].num === a.num)) || `${a.banco}:${a.tipo}:${a.num || "x"}`;
    const c = (C[k] = C[k] || { banco: a.banco, tipo: a.tipo, num: a.num, pagos: [] }); c.num = c.num || a.num; if (a.total) c.total = a.total;
    if (!a.pago) { c.desde = c.desde || a.f; continue; }
    if (!c.pagos.some((p) => p.m === a.pago!.m && Math.abs(Date.parse(p.f) - Date.parse(a.pago!.f)) <= 2 * 864e5)) c.pagos = [...c.pagos, a.pago].sort((x, y) => x.f.localeCompare(y.f)).slice(-120);
    if (!c.f || a.pago.f >= c.f) { c.f = a.pago.f; c.m = a.pago.m; if (a.van) { c.van = a.van; c.de = a.de; } }
  }
  return C;
}
/** Nombres de quien cobra un crédito: la regla manda sobre la IA. */
const COBRAN: [RegExp, string][] = [[/procredit|finanzia\b|nr ?finance|gm ?financial|toyota financ|volkswagen (?:leasing|bank|financ)|ford credit|cetelem|credi ?auto|autoestrene|credito auto/, "crédito de auto"], [/infonavit|fovissste|hipotec/, "crédito de casa"], [/kueski(?! ?pay)|crediclub|creditea|yotepresto|dineria|moneyman|vivus|baubap|(?:pago|abono)[a-z ]{0,6} prestamo|prestamo personal/, "préstamo personal"], [/consubanco|credifiel|fonacot|consupago|credi ?nomina|credito nomina/, "crédito de nómina"], [/finae\b|laudex/, "crédito educativo"], [/aplazo\b/, "crédito de tienda"]];
export function subCredito(c: string): string { const t = llano(c || ""); return /tarjeta|\btdc\b|seguro/.test(t) ? "" : COBRAN.find(([re]) => re.test(t))?.[1] || ""; }
