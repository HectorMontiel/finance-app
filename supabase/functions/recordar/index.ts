// Recordatorios: cada mañana avisa lo que se cobra al día siguiente a quien lo pidió. También manda el aviso de prueba.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import { CORS, json } from "../_comun/finanzas.ts";
import { deHoy, enviar } from "../_comun/push.ts";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const LL = { d: Deno.env.get("AVISOS_PRIVADA") || "", pub: Deno.env.get("AVISOS_PUBLICA") || "", contacto: "https://hectormontiel.github.io/finance-app/" };
type Buzon = { endpoint: string; p256dh: string; auth: string; user_id: string };

async function mandar(b: Buzon, dato: unknown): Promise<boolean> {
  try {
    const s = await enviar(b, dato, LL);
    if (s === 404 || s === 410) await sb.from("buzones").delete().eq("endpoint", b.endpoint); // ese aparato ya no recibe
    if (s >= 400) console.error("aviso", s);
    return s < 300;
  } catch (e) { console.error("aviso", String((e as Error).message || e)); return false; }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const cron = req.headers.get("x-cron");
    if (cron) {
      if (cron !== Deno.env.get("CRON_SECRET")) return json({ error: "no" }, 401);
      const hoy = new Date().toLocaleDateString("en-CA", { timeZone: "America/Mexico_City" });
      let enviados = 0;
      for (let i = 0; ; i += 500) {
        const { data: L, error } = await sb.from("buzones").select("endpoint,p256dh,auth,user_id").or(`visto.is.null,visto.lt.${hoy}`).order("endpoint").limit(500);
        if (error) throw new Error(error.message);
        if (!L?.length) break;
        // Se marcan antes de mandar: si algo falla a medias, nadie recibe el mismo aviso dos veces.
        await sb.from("buzones").update({ visto: hoy }).in("endpoint", L.map((b) => b.endpoint));
        const { data: A } = await sb.from("agendas").select("user_id,items").in("user_id", [...new Set(L.map((b) => b.user_id))]);
        const que = new Map((A || []).map((a) => [a.user_id, deHoy(a.items, hoy)]));
        for (let j = 0; j < L.length; j += 20)
          enviados += (await Promise.all(L.slice(j, j + 20).flatMap((b) => (que.get(b.user_id) || []).map((d, n) => mandar(b as Buzon, { ...d, tag: `${hoy}-${n}` }))))).filter(Boolean).length;
        if (i > 20000) break;
      }
      return json({ ok: true, enviados });
    }
    const { data: u } = await sb.auth.getUser((req.headers.get("Authorization") || "").replace("Bearer ", ""));
    if (!u?.user) return json({ error: "Inicia sesión" }, 401);
    const { data: L } = await sb.from("buzones").select("endpoint,p256dh,auth,user_id").eq("user_id", u.user.id).order("creado", { ascending: false }).limit(1);
    if (!L?.length) return json({ error: "Este aparato aún no está registrado" }, 400);
    return (await mandar(L[0] as Buzon, { t: "Así te voy a avisar", c: "Un día antes de cada cobro, a las 9 de la mañana.", tag: "prueba" })) ? json({ ok: true }) : json({ error: "No salió el aviso" }, 502);
  } catch (e) { console.error(String((e as Error).message || e)); return json({ error: "No se pudo" }, 500); }
});
