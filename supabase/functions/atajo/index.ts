// El atajo del iPhone, ya con el enlace de cada quien puesto.
// GET ?k=…      lo descarga · POST {k} pregunta si hay uno listo (y lo aparta) · con x-cron repone los que falten.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import { CORS, json } from "../_comun/finanzas.ts";
import { PLANTILLAS, VERSION } from "../_comun/plantillas_atajo.ts";

const URL_BASE = Deno.env.get("SUPABASE_URL")!;
const sb = createClient(URL_BASE, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const RESERVA: Record<string, number> = { nuevo: 15, clasico: 4 };
const NOMBRE: Record<string, string> = { nuevo: "Mis Finanzas", clasico: "Mis Finanzas clasico" };

/* Sólo Apple puede firmar atajos; esto usa el servicio gratuito de Shortcuty. Recibe un enlace que todavía no es de nadie. */
async function firmar(tipo: string): Promise<boolean> {
  const clave = (crypto.randomUUID() + crypto.randomUUID()).replace(/-/g, "");
  const r = await fetch("https://sign.shortcuty.app/api/v1/sign?response=json", { method: "POST", signal: AbortSignal.timeout(60000),
    headers: { "Content-Type": "application/octet-stream", "X-Filename": "Atajo.shortcut", "User-Agent": "shortcut-builder/1.0" },
    body: PLANTILLAS[tipo].replace("__ENLACE__", `${URL_BASE}/functions/v1/avisos?k=${clave}`) });
  if (!r.ok) { console.error("firma", r.status); await r.body?.cancel(); return false; }
  const archivo = String((await r.json())?.file?.content_base64 || "");
  if (!atob(archivo.slice(0, 8)).startsWith("AEA1")) { console.error("firma rara"); return false; }
  const { error } = await sb.from("atajos_listos").insert({ clave, tipo, version: VERSION, archivo });
  if (error) console.error(error.message);
  return !error;
}
async function reponer() {
  await sb.from("atajos_listos").delete().is("user_id", null).neq("version", VERSION);
  for (const tipo of ["nuevo", "clasico"]) {
    const { count } = await sb.from("atajos_listos").select("clave", { count: "exact", head: true }).is("user_id", null).eq("tipo", tipo).eq("version", VERSION);
    for (let i = count || 0, n = 0; i < RESERVA[tipo] && n < 3; i++, n++) try { await firmar(tipo); } catch (e) { console.error("firma", String((e as Error).message || e)); }
  }
}
const tomar = async (k: string, tipo: string): Promise<string | null> => {
  if (!/^[a-f0-9]{64}$/.test(k)) return null;
  const { data, error } = await sb.rpc("tomar_atajo", { k, xtipo: tipo, xversion: VERSION });
  if (error) throw new Error(error.message);
  return data || null;
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const cron = req.headers.get("x-cron");
    if (cron) {
      if (cron !== Deno.env.get("CRON_SECRET")) return json({ error: "no" }, 401);
      // deno-lint-ignore no-explicit-any
      (globalThis as any).EdgeRuntime.waitUntil(reponer());
      return json({ ok: true });
    }
    const u = new URL(req.url), c = req.method === "POST" ? await req.json().catch(() => ({})) : {};
    const k = String(c.k || u.searchParams.get("k") || ""), tipo = (c.tipo || u.searchParams.get("tipo")) === "clasico" ? "clasico" : "nuevo";
    const a = await tomar(k, tipo);
    if (req.method === "POST") return json({ listo: !!a });
    if (!a) return new Response("No hay un atajo listo. Regresa a Mis Finanzas e intenta otra vez.", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
    await sb.rpc("atajo_bajado", { k });
    return new Response(Uint8Array.from(atob(a), (x) => x.charCodeAt(0)), { headers: {
      "Content-Type": "application/octet-stream", "Content-Disposition": `attachment; filename="${NOMBRE[tipo]}.shortcut"`, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
  } catch (e) {
    console.error(String((e as Error).message || e));
    return json({ error: "No se pudo preparar el atajo." }, 500);
  }
});
