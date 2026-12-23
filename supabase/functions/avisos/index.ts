// Recibe los pagos que manda el atajo del iPhone. El enlace personal sólo permite agregar pagos.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import { CORS, json } from "../_comun/finanzas.ts";
import { bancoDe, leerTelefono } from "../_comun/telefono.ts";
import { altaTarjeta } from "../_comun/alta.ts";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const VIAS = ["apple_pay", "wallet", "santander", "bbva", "banamex", "banco"];

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ ok: false, mensaje: "En el atajo elige el método POST." }, 405);
  try {
    const u = new URL(req.url), clave = u.searchParams.get("k") || "";
    if (!/^[a-f0-9]{64}$/.test(clave)) return json({ ok: false, mensaje: "El enlace está incompleto: cópialo otra vez desde la app." }, 401);
    const { data: e } = await sb.from("enlaces").select("user_id").eq("clave", clave).maybeSingle();
    if (!e) return json({ ok: false, mensaje: "Este enlace ya no sirve: copia el nuevo desde la app." }, 401);
    const uid = e.user_id as string, de = u.searchParams.get("de") || "";
    const { count } = await sb.from("avisos").select("id", { count: "exact", head: true }).eq("user_id", uid).gt("creado", new Date(Date.now() - 864e5).toISOString());
    if ((count || 0) >= 400) return json({ ok: false, mensaje: "Demasiados avisos hoy." }, 429);

    const crudo = (await req.text()).slice(0, 6000);
    let cuerpo: Record<string, unknown>;
    try { const j = JSON.parse(crudo || "{}"); cuerpo = j && typeof j === "object" && !Array.isArray(j) ? j : { texto: String(j) }; } catch { cuerpo = { texto: crudo }; }
    // El atajo usa un solo enlace: la vía se reconoce por lo que trae.
    const lleno = (k: string) => String(cuerpo[k] ?? "").trim() !== "";
    const vacio = !Object.keys(cuerpo).some(lleno);
    // El atajo único siempre trae «texto»: si llega vacío es la prueba de instalación, y ya sirve para todo.
    const via = VIAS.includes(de) ? de : "texto" in cuerpo && vacio ? "atajo" : lleno("texto") && !lleno("monto") ? bancoDe(String(cuerpo.texto)) || "banco" : "apple_pay";
    const r = leerTelefono(cuerpo, via, new Date(), "a" + crypto.randomUUID().replace(/-/g, ""));

    let resultado: string = r.estado, mov_id: string | null = null, texto: string | null = null;
    if (r.estado === "mov") {
      const { data, error } = await sb.rpc("guardar_movimiento", { uid, x: r.mov, fuente: r.fuente });
      if (error) throw new Error(error.message);
      resultado = data.estado; mov_id = data.id;
      if (r.ficha && r.mov.tj) await altaTarjeta(sb, uid, r.mov.tj, r.ficha);
      if (resultado === "nuevo" && r.mov.tipo === "compra" && !r.mov.extra?.revisar) // la IA lo ve en la pasada nocturna
        await sb.from("diccionario").upsert({ clave: r.mov.clave, cat: r.mov.cat_auto, fuente: "regla", ejemplo: r.mov.c }, { onConflict: "clave", ignoreDuplicates: true });
    } else if (r.estado === "rechazado") {
      const { data } = await sb.rpc("quitar_rechazado", { uid, monto: r.m, xbanco: r.banco });
      mov_id = data || null;
    } else if (r.estado === "sin_entender") texto = crudo.slice(0, 400);
    await sb.from("avisos").insert({ user_id: uid, via, resultado, mov_id, texto });
    await sb.from("enlaces").update({ ultimo: new Date().toISOString() }).eq("user_id", uid);
    return json({ ok: true, resultado });
  } catch (e) {
    console.error(String((e as Error).message || e));
    return json({ ok: false, mensaje: "No se pudo guardar." }, 500);
  }
});
