// Trae movimientos de un archivo del banco (ya leído en el teléfono) o de un aviso pegado.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import { categorizarRegla, claveDe, CORS, json, type Mov } from "../_comun/finanzas.ts";
import { fechaHora } from "../_comun/general.ts";
import { leerTelefono } from "../_comun/telefono.ts";
import { altaTarjeta } from "../_comun/alta.ts";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const PAGO_TC = /pago.{0,25}(tarjeta|\btdc?\b|cr[eé]dito)|su pago|pago.{0,12}gracias/i;
const enDicc = (ms: Mov[]) => {
  const filas = [...new Map(ms.filter((m) => m.tipo === "compra" && m.cat_auto !== "propias" && m.c !== "COMERCIO SIN NOMBRE").map((m) => [m.clave, { clave: m.clave, cat: m.cat_auto, fuente: "regla", ejemplo: m.c }])).values()];
  return filas.length ? sb.from("diccionario").upsert(filas, { onConflict: "clave", ignoreDuplicates: true }) : null;
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const { data: s } = await sb.auth.getUser((req.headers.get("Authorization") || "").replace("Bearer ", ""));
    if (!s?.user) return json({ error: "Inicia sesión" }, 401);
    const uid = s.user.id, b = await req.json();

    if (typeof b.deshacer === "string") {
      const { data, error } = await sb.rpc("deshacer_importacion", { uid, xlote: b.deshacer.slice(0, 20) });
      if (error) throw new Error(error.message);
      return json({ quitados: data });
    }

    if (typeof b.texto === "string") {
      const texto = b.texto.slice(0, 2000), ahora = new Date(), mx = new Date(ahora.getTime() - 6 * 36e5).toISOString();
      const r = leerTelefono({ texto }, "texto", ahora, "p" + crypto.randomUUID().replace(/-/g, ""));
      if (r.estado !== "mov") return json({ estado: r.estado });
      // Un aviso pegado puede ser de otro día: si trae su fecha, manda esa.
      const [f, h, hay] = fechaHora(texto.replace(/\s+/g, " "));
      const min = new Date(ahora.getTime() - 400 * 864e5).toISOString().slice(0, 10);
      if (hay && f <= mx.slice(0, 10) && f > min) { if (h || f !== r.mov.f) r.mov.h = h || undefined; r.mov.f = f; }
      const { data, error } = await sb.rpc("guardar_movimiento", { uid, x: r.mov, fuente: "N" });
      if (error) throw new Error(error.message);
      if (r.ficha && r.mov.tj) await altaTarjeta(sb, uid, r.mov.tj, r.ficha);
      if (data.estado === "nuevo") await enDicc([r.mov]);
      return json({ estado: data.estado, id: data.id, m: r.mov.m, c: r.mov.c, f: r.mov.f });
    }

    if (!Array.isArray(b.filas) || !b.filas.length || b.filas.length > 5000) return json({ error: "El archivo debe traer entre 1 y 5,000 movimientos" }, 400);
    const filas: Mov[] = [];
    for (const x of b.filas) {
      const m = Math.round(Number(x.m) * 100) / 100;
      if (!/^20\d\d-\d\d-\d\d$/.test(x.f) || isNaN(+new Date(x.f)) || !(m > 0 && m < 1e8) || !["compra", "retiro", "transferencia", "deposito"].includes(x.tipo)) continue;
      const mov: Mov = { id: "", f: x.f, h: /^\d\d:\d\d$/.test(x.h || "") ? x.h : undefined, m, tipo: x.tipo, c: String(x.c || "").replace(/\s+/g, " ").trim().toUpperCase().slice(0, 80) || "COMERCIO SIN NOMBRE", tj: /^(\d{3,4}|[A-Z]{2,14})$/.test(x.tj || "") ? x.tj : undefined, fmt: "X" } as Mov;
      // Pagar la tarjeta no es un gasto: las compras ya cuentan por su lado.
      mov.cat_auto = PAGO_TC.test(mov.c) ? "propias" : categorizarRegla(mov.c, mov.tipo);
      mov.clave = claveDe(mov);
      filas.push(mov);
    }
    if (!filas.length) return json({ error: "No encontré movimientos con fecha y monto" }, 400);
    const { data, error } = await sb.rpc("importar_movimientos", { uid, filas, lote: crypto.randomUUID().slice(0, 8) });
    if (error) throw new Error(error.message);
    if (data.nuevos) await enDicc(filas);
    // Tarjetas que sólo se conocían por su estado de cuenta: se sabe de qué banco son.
    for (const [tj, f] of Object.entries(b.fichas || {}).slice(0, 10) as [string, { banco?: string; tipo?: string }][]) {
      if (/^(\d{3,4}|[A-Z]{2,14})$/.test(tj) && /^[a-z]{2,12}$/.test(f?.banco || "")) await altaTarjeta(sb, uid, tj, { banco: f.banco!, tipo: f.tipo === "debito" ? "debito" : "credito", n: f.tipo === "debito" ? "Débito" : "Crédito" });
    }
    return json(data);
  } catch (e) {
    console.error(String((e as Error).message || e));
    return json({ error: "No se pudo guardar. Intenta otra vez." }, 500);
  }
});
