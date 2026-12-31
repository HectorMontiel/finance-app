// Tarjeta nueva en un aviso: queda en el perfil y se manda a investigar sus beneficios. Nadie tiene que hacer nada.
import type { SupabaseClient } from "npm:@supabase/supabase-js@2.45.4";
import type { Ficha } from "./tarjetas.ts";

export async function altaTarjeta(sb: SupabaseClient, uid: string, tj: string, f: Ficha) {
  const { data: p } = await sb.from("perfiles").select("tarjetas_banco").eq("user_id", uid).maybeSingle();
  const todas = (p?.tarjetas_banco || {}) as Record<string, Ficha>, ya = todas[tj];
  const generica = (n?: string) => !n || n === "Crédito" || n === "Débito";
  if (ya && (!generica(ya.n) || generica(f.n))) return;
  if (Object.keys(todas).length >= 30) return;
  await sb.from("perfiles").update({ tarjetas_banco: { ...todas, [tj]: { ...ya, ...f } } }).eq("user_id", uid);
  if (generica(f.n)) return;
  investigar([{ banco: f.banco, n: f.n }]);
}

/** Busca los beneficios de productos recién conocidos, sin hacer esperar a nadie. */
export function investigar(prods: { banco: string; n: string }[]) {
  if (!prods.length) return;
  const ir = fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/beneficios`, { method: "POST", headers: { "Content-Type": "application/json", "x-cron": Deno.env.get("CRON_SECRET") || "" }, body: JSON.stringify({ prods }) }).then((r) => r.body?.cancel()).catch(() => {});
  // deno-lint-ignore no-explicit-any
  (globalThis as any).EdgeRuntime?.waitUntil?.(ir);
}
