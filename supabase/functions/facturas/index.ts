// Facturas: abre la página pública del SAT que trae el QR de tu constancia y comprueba tus CFDI en el SAT.
// Nunca pide ni recibe la contraseña del SAT ni la e.firma.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import { CORS, json } from "../_comun/finanzas.ts";
import { comprobar, datosRobot, urlRobot } from "../_comun/facturas.ts";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
/** Sólo la página del validador de QR del SAT, con sus tres datos. */
function paginaSat(t: string): string {
  try {
    const u = new URL(t), d3 = u.searchParams.get("D3") || "";
    if (u.hostname.toLowerCase() !== "siat.sat.gob.mx" || !/^\d{1,3}$/.test(u.searchParams.get("D1") || "") || !/^\d{1,3}$/.test(u.searchParams.get("D2") || "") || !/^\d{5,15}_[A-ZÑ&\d]{12,13}$/i.test(d3)) return "";
    return "https://siat.sat.gob.mx/app/qr/faces/pages/mobile/validadorqr.jsf?" + new URLSearchParams({ D1: u.searchParams.get("D1")!, D2: u.searchParams.get("D2")!, D3: d3 });
  } catch { return ""; }
}
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const { data: s } = await sb.auth.getUser((req.headers.get("Authorization") || "").replace("Bearer ", ""));
    if (!s?.user) return json({ error: "Inicia sesión" }, 401);
    const b = await req.json().catch(() => ({})), uid = s.user.id;
    if (b.accion === "qr") {
      const u = paginaSat(String(b.url || "")); if (!u) return json({ error: "Ese QR no es de una constancia ni de una cédula del SAT." }, 400);
      const { data: n } = await sb.rpc("contar_entrada", { kk: "qr" + uid }); if ((n || 0) > 20) return json({ error: "Demasiados intentos por hoy." }, 429);
      const r = await fetch(u, { headers: { "User-Agent": "Mozilla/5.0", "Accept-Language": "es-MX" }, signal: AbortSignal.timeout(20000) }).catch(() => null);
      if (!r?.ok) return json({ error: "La página del SAT no respondió. Intenta más tarde o sube el PDF." }, 502);
      const t = (await r.text()).slice(0, 300_000).replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ").replace(/<\/(td|tr|li|p|div|span|h\d)>|<br\s*\/?>/gi, (x) => (/td|span/i.test(x) ? " " : "\n")).replace(/<[^>]+>/g, " ").replace(/&nbsp;|&#160;/g, " ").replace(/&([aeiou])acute;/gi, "$1").replace(/&ntilde;/g, "ñ").replace(/&Ntilde;/g, "Ñ").replace(/&amp;/g, "&").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/[ \t]+/g, " ").replace(/\s*\n\s*/g, "\n").trim();
      if (/no se le ha emitido/i.test(t)) return json({ error: "El SAT no encontró esa cédula. Descarga una constancia nueva." }, 404);
      return json({ texto: t.slice(0, 8000) });
    }
    // La persona pide que el robot haga ésta. Sólo una suya, con la dirección donde se factura, y que no esté ya en marcha.
    if (b.accion === "robot") {
      const id = String(b.id || ""), uso = String(b.uso || ""), reg = String(b.reg || ""), url = urlRobot(b.url);
      if (!/^[0-9a-f-]{36}$/i.test(id) || !/^[A-Z]{1,2}\d\d$/.test(uso) || !/^\d{3}$/.test(reg)) return json({ error: "No entendí" }, 400);
      const [{ data: f }, { data: p }, { data: r }] = await Promise.all([sb.from("facturas").select("id,estado,tienda,f,total,datos").eq("id", id).eq("user_id", uid).maybeSingle(), sb.from("perfiles").select("fiscal:ajustes->fiscal").eq("user_id", uid).maybeSingle(), sb.from("facturas_robot").select("estado").eq("id", id).maybeSingle()]);
      if (!f || f.estado !== "por" || !url) return json({ error: "Esa factura no se puede pedir sola." }, 400);
      if (!datosRobot(f, p?.fiscal, uso, reg)) return json({ error: "Faltan datos del ticket o los tuyos." }, 400);
      if (r && ["cola", "haciendo", "mano"].includes(r.estado)) return json({ ok: true });
      if (["revisar", "lista"].includes(r?.estado || "") && b.otra !== true) return json({ error: "Esa pudo haber salido. Revisa tu correo antes de pedirla otra vez." }, 409);
      const { data: n } = await sb.rpc("contar_entrada", { kk: "rb" + uid }); if ((n || 0) > 40) return json({ error: "Son demasiadas por hoy. Sigue mañana." }, 429);
      const { error } = await sb.from("facturas_robot").upsert({ id, user_id: uid, tienda: f.tienda || null, url, uso, reg, estado: "cola", motivo: null, detalle: null, creado: new Date().toISOString(), tomado: null, fin: null }); if (error) throw new Error(error.message);
      return json({ ok: true });
    }
    if (b.accion === "sat") return json({ revisadas: await comprobar(sb, uid, 15) });
    return json({ error: "No entendí" }, 400);
  } catch (e) { console.error(String((e as Error).message || e)); return json({ error: "No se pudo. Intenta otra vez en un momento." }, 500); }
});
