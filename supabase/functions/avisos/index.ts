// Recibe los pagos que mandan el atajo del iPhone y la app de Android. El enlace personal sólo permite agregar pagos.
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
    const { data: dueno } = await sb.rpc("dueno_enlace", { k: clave }); // el de la app o el que ya venía en su atajo
    if (!dueno) return json({ ok: false, mensaje: "Este enlace ya no sirve: copia el nuevo desde la app." }, 401);
    const uid = dueno as string, de = u.searchParams.get("de") || "";
    const { count } = await sb.from("avisos").select("id", { count: "exact", head: true }).eq("user_id", uid).gt("creado", new Date(Date.now() - 864e5).toISOString());
    if ((count || 0) >= 400) return json({ ok: false, mensaje: "Demasiados avisos hoy." }, 429);

    const crudo = (await req.text()).slice(0, 6000);
    let cuerpo: Record<string, unknown>;
    try { const j = JSON.parse(crudo || "{}"); cuerpo = j && typeof j === "object" && !Array.isArray(j) ? j : { texto: String(j) }; } catch {
      // MacroDroid manda texto simple: el primer renglón dice la app («app=BBVA»).
      const a = crudo.match(/^app=(.*)\n/); cuerpo = a ? { app: a[1].trim(), texto: crudo.slice(a[0].length) } : { texto: crudo };
    }
    // Tocó «Ya están encendidos»: el atajo no puede verlo, así que se le cree y no se le vuelve a pedir.
    if (cuerpo.encendido === "si") {
      await sb.from("avisos").insert({ user_id: uid, via: "atajo", resultado: "encendido", mov_id: null, texto: null });
      return json({ ok: true, resultado: "listo" });
    }
    // El atajo usa un solo enlace: la vía se reconoce por lo que trae.
    const lleno = (k: string) => String(cuerpo[k] ?? "").trim() !== "";
    const vacio = !Object.keys(cuerpo).some(lleno);
    // El atajo único siempre trae «texto»: si llega vacío es la prueba de instalación, y ya sirve para todo.
    // Android: la app dice de qué banco es y cuándo llegó el aviso (pudo esperar sin internet).
    const app = String(cuerpo.app ?? ""), cartera = /walletnfcrel|android\.gms|samsung\.android\.spay/.test(app), cuando = Number(cuerpo.cuando);
    const llego = cuando > Date.now() - 14 * 864e5 && cuando < Date.now() + 6e5 ? new Date(cuando) : new Date();
    delete cuerpo.app; delete cuerpo.cuando; delete cuerpo.id;
    const banco = String(cuerpo.banco ?? "") || (app.includes(".") ? "" : app);
    const via = VIAS.includes(de) ? de : "texto" in cuerpo && vacio ? "atajo" : cartera ? "cartera" : (lleno("texto") || (lleno("entrada") && !lleno("comercio"))) && !lleno("monto") ? (/^(wallet|cartera)$/i.test(banco) ? "wallet_app" : "") || bancoDe(banco) || bancoDe(String(cuerpo.texto)) || "banco" : "apple_pay";
    const r = leerTelefono(cuerpo, via, llego, "a" + crypto.randomUUID().replace(/-/g, ""));

    let resultado: string = r.estado, mov_id: string | null = null, texto: string | null = null;
    if (r.estado === "mov") {
      const { data, error } = await sb.rpc("guardar_movimiento", { uid, x: r.mov, fuente: r.fuente });
      if (error) throw new Error(error.message);
      resultado = data.estado; mov_id = data.id;
      if (r.ficha && r.mov.tj) await altaTarjeta(sb, uid, r.mov.tj, r.ficha);
      if ((resultado === "nuevo" || data.nombre) && r.mov.tipo === "compra" && !r.mov.extra?.revisar) // la IA lo ve en la pasada nocturna
        await sb.from("diccionario").upsert({ clave: r.mov.clave, cat: r.mov.cat_auto, fuente: "regla", ejemplo: r.mov.c }, { onConflict: "clave", ignoreDuplicates: true });
    } else if (r.estado === "rechazado") {
      const { data } = await sb.rpc("quitar_rechazado", { uid, monto: r.m, xbanco: r.banco });
      mov_id = data || null;
    } else if (r.estado === "sin_entender") texto = crudo.slice(0, 400);
    // Prueba a mano: ¿ya entró una compra, o ya dijo que está encendido, desde que lo bajó? Al reinstalar iOS lo apaga otra vez.
    if (via === "atajo" && resultado === "prueba") {
      const { data: b } = await sb.from("atajos_listos").select("bajado").eq("user_id", uid).not("bajado", "is", null).order("bajado", { ascending: false }).limit(1);
      const { data: ya } = await sb.from("avisos").select("id").eq("user_id", uid).neq("resultado", "prueba").gt("creado", b?.[0]?.bajado || "2000-01-01").limit(1);
      if (ya?.length) resultado = "listo";
    }
    await sb.from("avisos").insert({ user_id: uid, via: via === "wallet_app" ? "wallet" : via, resultado, mov_id, texto });
    await sb.from("enlaces").update({ ultimo: new Date().toISOString() }).eq("user_id", uid);
    return json({ ok: true, resultado });
  } catch (e) {
    console.error(String((e as Error).message || e));
    return json({ ok: false, mensaje: "No se pudo guardar." }, 500);
  }
});
