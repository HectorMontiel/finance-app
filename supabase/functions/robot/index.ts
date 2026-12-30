// La puerta del robot de facturas (robot/robot.py). Le entrega un pedido a la vez, con lo justo para llenar esa página, y recibe el resultado.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import { json } from "../_comun/finanzas.ts";
import { comprobar, datosRobot, guardarXml } from "../_comun/facturas.ts";
import { enviar } from "../_comun/push.ts";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const LL = { d: Deno.env.get("AVISOS_PRIVADA") || "", pub: Deno.env.get("AVISOS_PUBLICA") || "", contacto: "https://hectormontiel.github.io/finance-app/" };
const SECRETO = Deno.env.get("ROBOT_SECRETO") || "";
const huella = async (s: string) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
async function esRobot(req: Request) {
  if (SECRETO.length < 32) return false;
  const [a, b] = await Promise.all([huella(req.headers.get("x-robot") || ""), huella(SECRETO)]); let d = 0; a.forEach((x, i) => (d |= x ^ b[i])); return d === 0;
}
async function avisar(uid: string, t: string, c: string) {
  const { data: L } = await sb.from("buzones").select("endpoint,p256dh,auth").eq("user_id", uid).limit(5);
  await Promise.all((L || []).map((b) => enviar(b, { t, c, tag: "factura" }, LL).catch(() => 0)));
}
const cerrar = (id: string, x: Record<string, unknown>) => sb.from("facturas_robot").update({ ...x, fin: new Date().toISOString() }).eq("id", id).eq("estado", "haciendo").select("user_id,tienda").maybeSingle();

Deno.serve(async (req) => {
  try {
    if (!await esRobot(req)) return json({ error: "no" }, 401);
    const b = await req.json().catch(() => ({}));
    if (b.accion === "tomar") {
      const { data, error } = await sb.rpc("tomar_factura"); if (error) throw new Error(error.message);
      const t = data?.[0]; if (!t) return json({});
      const [{ data: f }, { data: p }] = await Promise.all([sb.from("facturas").select("estado,f,total,datos").eq("id", t.id).maybeSingle(), sb.from("perfiles").select("fiscal:ajustes->fiscal").eq("user_id", t.user_id).maybeSingle()]);
      const d = f?.estado === "por" ? datosRobot(f, p?.fiscal, t.uso, t.reg) : null;
      if (!d) { await cerrar(t.id, { estado: "ayuda", motivo: "falta" }); return json({}); }
      return json({ pedido: { id: t.id, tienda: t.tienda, datos: d } });
    }
    if (b.accion === "resultado") {
      const estado = ["lista", "ayuda", "revisar"].includes(b.estado) ? b.estado : "revisar", id = String(b.id || ""); if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ error: "no" }, 400);
      const { data: r } = await cerrar(id, { estado, motivo: String(b.motivo || "").slice(0, 30) || null, detalle: String(b.detalle || "").slice(0, 240) || null });
      if (!r) return json({ ok: true }); // ya se había recibido
      const { data: f } = await sb.from("facturas").select("comercio").eq("id", id).maybeSingle(), n = f?.comercio || "la tienda";
      if (estado === "lista") {
        // El ticket queda «pedido»; si vino el XML, la app los junta. Si no, llega por correo.
        await sb.from("facturas").update({ estado: "pedida", actualizado: new Date().toISOString() }).eq("id", id).eq("estado", "por");
        const xml = (Array.isArray(b.xml) ? b.xml : []).filter((x: unknown) => typeof x === "string").slice(0, 3);
        if (xml.length) {
          const { data: p } = await sb.from("perfiles").select("fiscal:ajustes->fiscal").eq("user_id", r.user_id).maybeSingle();
          // deno-lint-ignore no-explicit-any
          await guardarXml(sb, r.user_id, String((p?.fiscal as any)?.rfc || "").toUpperCase(), xml, "robot"); await comprobar(sb, r.user_id, 3).catch(() => 0);
        }
      }
      await avisar(r.user_id, estado === "lista" ? `Ya salió tu factura de ${n}` : estado === "revisar" ? `Revisa tu factura de ${n}` : `Falta un paso con ${n}`, estado === "lista" ? "La hice con los datos de tu ticket." : estado === "revisar" ? "La pedí, pero la página no confirmó. Mira si te llegó al correo." : "Ábrela en la app: te digo qué pasó.");
      return json({ ok: true });
    }
    return json({ error: "no" }, 400);
  } catch (e) { console.error(String((e as Error).message || e)); return json({ error: "No se pudo" }, 500); }
});
