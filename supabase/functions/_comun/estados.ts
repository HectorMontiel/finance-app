import { EMISORES, FINANCIERAS, quienManda } from "./dominios.ts";
// Quién manda estados de cuenta en PDF por correo y cuáles de esos correos lo son.
export const BANCOS_PDF: Record<string, string[]> = { ...EMISORES, ...FINANCIERAS };
export const bancoDe = (de: string) => quienManda(de, BANCOS_PDF);
const NO = /afore|retiro 9|contrato|car[aá]tula|t[eé]rminos|p[oó]liza|seguro|constancia|aviso de privacidad|comprobante|factura|cfdi|promoci|folleto|bienvenid/i;
export const esEstado = (asunto: string, nombre: string) => !NO.test(asunto + " " + nombre);
