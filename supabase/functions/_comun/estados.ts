// Quién manda estados de cuenta en PDF por correo y cuáles de esos correos lo son.
export const BANCOS_PDF: Record<string, string[]> = {
  bbva: ["bbva.mx", "bbva.com"], banamex: ["banamex.com"], santander: ["santander.com.mx"], spin: ["spinbyoxxo.com.mx"], plata: ["platacard.mx"], nu: ["nu.com.mx"], hsbc: ["hsbc.com.mx"],
  banorte: ["banorte.com"], scotiabank: ["scotiabank.com.mx"], amex: ["americanexpress.com", "aexp.com"], inbursa: ["inbursa.com"], hey: ["heybanco.com"], stori: ["storicard.com"], klar: ["klar.mx"],
  rappi: ["rappicard.mx"], mercadopago: ["mercadopago.com.mx", "mercadopago.com"], invex: ["invex.com", "invextarjetas.com.mx"], uala: ["uala.mx"], afirme: ["afirme.com"], banregio: ["banregio.com"], liverpool: ["liverpool.com.mx"],
  banbajio: ["bb.com.mx"], bancoppel: ["bancoppel.com"], azteca: ["bancoazteca.com.mx"], mifel: ["mifel.com.mx"], multiva: ["multiva.com.mx"], banjercito: ["banjercito.com.mx"], openbank: ["openbank.mx"], revolut: ["revolut.com"], falabella: ["falabella.com.mx"], didi: ["didiglobal.com"],
  infonavit: ["infonavit.org.mx"], nissan: ["nrfm.com.mx"], gm: ["gmfinancial.com"], toyota: ["toyotafinancial.com.mx"], vw: ["vwfs.com"], cetelem: ["cetelem.com.mx"],
};
/** «Nombre <correo@banco.com>» → banco. Mira la dirección, nunca el nombre. */
export function bancoDe(de: string): string {
  const d = (de.match(/<([^<>]+)>\s*$/)?.[1] || de).trim().toLowerCase().split("@").pop() || "";
  return Object.keys(BANCOS_PDF).find((k) => BANCOS_PDF[k].some((x) => d === x || d.endsWith("." + x))) || "";
}
const NO = /afore|retiro 9|contrato|car[aá]tula|t[eé]rminos|p[oó]liza|seguro|constancia|aviso de privacidad|comprobante|factura|cfdi|promoci|folleto|bienvenid/i;
export const esEstado = (asunto: string, nombre: string) => !NO.test(asunto + " " + nombre);
