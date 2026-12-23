// Bancos, tarjetas de tiendas y financieras de México, y desde qué dominio escriben. Es la única lista: de aquí salen tarjetas, créditos y estados de cuenta.
// Bancos: lista de la CNBV a agosto de 2026 (sin los que sólo atienden empresas). Cada dominio se comprobó con su registro de correo.
export const EMISORES: Record<string, string[]> = {
  bbva: ["bbva.mx", "bbva.com"], santander: ["santander.com.mx"], banamex: ["banamex.com", "citibanamex.com"], banorte: ["banorte.com", "banorte.com.mx"], hsbc: ["hsbc.com.mx"], scotiabank: ["scotiabank.com.mx"], inbursa: ["inbursa.com", "inbursa.com.mx"],
  amex: ["americanexpress.com", "aexp.com"], invex: ["invex.com", "invextarjetas.com.mx"], afirme: ["afirme.com"], banregio: ["banregio.com"], hey: ["heybanco.com", "hey.inc"], banbajio: ["bb.com.mx"], azteca: ["bancoazteca.com.mx", "bancoazteca.com", "bancoazteca.mx", "baz.app"], bancoppel: ["bancoppel.com", "bancoppel.com.mx"],
  mifel: ["mifel.com.mx"], multiva: ["multiva.com.mx"], banjercito: ["banjercito.com.mx"], bienestar: ["bancodelbienestar.gob.mx"], base: ["bancobase.com"], sabadell: ["bancosabadell.mx", "sabadell.com.mx"], vepormas: ["vepormas.com", "vepormas.com.mx"], bancrea: ["bancrea.com"], bansi: ["bansi.com.mx"],
  actinver: ["actinver.com", "actinver.com.mx", "dinn.com.mx"], monex: ["monex.com.mx"], intercam: ["intercam.com.mx"], kapital: ["kapital.com", "kapital.mx"], bankaool: ["bankaool.com"], bim: ["bim.mx"], covalto: ["covalto.com"], compartamos: ["compartamos.com", "compartamos.com.mx"], consubanco: ["consubanco.com"],
  donde: ["bancodonde.com", "dondebanco.com"], banfeliz: ["banfeliz.com", "bancoforjadores.com"], pagatodo: ["bancopagatodo.com", "pagatodo.com"], bineo: ["bineo.com"], openbank: ["openbank.mx", "openbank.com"], revolut: ["revolut.com"],
  nu: ["nu.com.mx"], plata: ["platacard.mx", "bancoplata.mx"], mercadopago: ["mercadopago.com.mx", "mercadopago.com"], rappi: ["rappicard.mx", "rappicard.com.mx"], stori: ["storicard.com"], klar: ["klar.mx"], uala: ["uala.mx"], vexi: ["vexi.mx"], didi: ["didiglobal.com"], spin: ["spinbyoxxo.com.mx"], klu: ["klu.mx"], nelo: ["nelo.co", "nelo.mx"],
  albo: ["albo.mx"], cuenca: ["cuenca.com"], fondeadora: ["fondeadora.com"], finsus: ["finsus.mx"], broxel: ["broxel.com"], bitso: ["bitso.com"], crediclub: ["crediclub.com"], cpm: ["cpm.coop"], fincomun: ["fincomun.com.mx"],
  liverpool: ["liverpool.com.mx"], suburbia: ["suburbia.com.mx"], palacio: ["ph.com.mx", "elpalaciodehierro.com"], falabella: ["falabella.com.mx"], coppel: ["coppel.com"], sears: ["sears.com.mx"], sanborns: ["sanborns.com.mx"],
};
/** Sólo prestan: no son tarjeta. */
export const FINANCIERAS: Record<string, string[]> = {
  infonavit: ["infonavit.org.mx"], fovissste: ["fovissste.gob.mx"], nissan: ["nrfm.com.mx"], gm: ["gmfinancial.com"], toyota: ["toyotafinancial.com.mx"], vw: ["vwfs.com"], ford: ["ford.com"], cetelem: ["cetelem.com.mx"], kueski: ["kueski.com"],
};
/** También venden: su correo de «compra» es un pedido, no un aviso de la tarjeta. */
export const TIENDAS = ["liverpool", "suburbia", "palacio", "falabella", "coppel", "sears", "sanborns", "didi", "mercadopago"];
/** «Nombre <correo@banco.com>» → banco. Mira la dirección, nunca el nombre que muestra. */
export function quienManda(de: string, L: Record<string, string[]>): string {
  const d = (de.match(/<([^<>]+)>\s*$/)?.[1] || de).trim().toLowerCase().split("@").pop() || "";
  return Object.keys(L).find((k) => L[k].some((x) => d === x || d.endsWith("." + x))) || "";
}
