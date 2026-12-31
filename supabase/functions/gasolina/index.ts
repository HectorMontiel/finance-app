// Precio de la gasolina en cada estación del país. Los publica la Comisión Nacional de Energía con lo que
// reporta cada gasolinera. Se copian dos veces al día; el teléfono pide sólo las de su zona y calcula las distancias.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import { json } from "../_comun/finanzas.ts";
import { leerEstaciones } from "../_comun/gasolina.ts";

const FUENTE = "https://publicacionexterna.azurewebsites.net/publicaciones/";
const bajar = async (que: string) => {
  const r = await fetch(FUENTE + que, { signal: AbortSignal.timeout(60000) });
  if (!r.ok) throw new Error(`${que} ${r.status}`);
  return r.text();
};
Deno.serve(async (req) => {
  if (!Deno.env.get("CRON_SECRET") || req.headers.get("x-cron") !== Deno.env.get("CRON_SECRET")) return json({ error: "no" }, 401);
  try {
    const [lugares, precios] = await Promise.all([bajar("places"), bajar("prices")]);
    const L = leerEstaciones(lugares, precios);
    // Si la fuente viene a medias, se conserva lo anterior.
    if (L.length < 8000) throw new Error(`sólo ${L.length} estaciones`);
    const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
    const { data, error } = await sb.rpc("poner_gasolineras", { filas: L });
    if (error) throw new Error(error.message);
    return json({ ok: true, estaciones: data });
  } catch (e) { console.error("gasolina", (e as Error).message); return json({ error: "No se pudo actualizar" }, 502); }
});
