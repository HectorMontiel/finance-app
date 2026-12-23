// Reglas para aceptar un correo como prueba de identidad. Sin red: se prueban solas.

const PERSONAL = "9188040d-6c67-4c5b-b112-36a304b66dad"; // cuentas personales de Microsoft
/** Sólo dominios que administra Microsoft: ahí nadie puede declarar el correo de otra persona. */
export function correoDeMicrosoft(p: { tid?: string; email?: string; preferred_username?: string }): string {
  if (p.tid !== PERSONAL) return "";
  for (const c of [p.email, p.preferred_username]) { const m = String(c || "").trim().toLowerCase(); if (/^[^\s@]+@(outlook|hotmail|live|msn)\.[a-z]{2,3}(\.[a-z]{2})?$/.test(m)) return m; }
  return "";
}
/** a•••z@gmail.com: lo justo para que su dueño lo reconozca. */
export const taparCorreo = (c: string) => c.replace(/^(.)(.*)(.)@/, (_, a, m, z) => `${a}${"•".repeat(Math.min(5, Math.max(2, m.length)))}${z}@`).replace(/^(.)@/, "$1•••@");
