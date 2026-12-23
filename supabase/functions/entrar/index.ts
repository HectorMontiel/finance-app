// Entrar con Google: cambia el código de Google por tokens, crea o encuentra al usuario,
// guarda cifrado el permiso de Gmail y devuelve un token de un solo uso para abrir la sesión.
// También: cuenta sin correo (llave del teléfono), código por correo y vincular Google a una cuenta abierta.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import { CORS, cifrarTexto, json } from "../_comun/finanzas.ts";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const CLIENTE = Deno.env.get("GOOGLE_CLIENT_ID")!;
const PERMITIDOS = ["https://hectormontiel.github.io/finance-app/", "http://localhost:8650/"];

function payloadJWT(t: string) {
  const p = t.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
  return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(p + "=".repeat((4 - (p.length % 4)) % 4)), (c) => c.charCodeAt(0))));
}

async function buscarUsuario(email: string): Promise<string | null> {
  const { data } = await sb.from("perfiles").select("user_id").eq("email", email).maybeSingle();
  if (data) return data.user_id;
  for (let page = 1; page < 50; page++) {
    const { data: l } = await sb.auth.admin.listUsers({ page, perPage: 200 });
    const u = l?.users?.find((x) => (x.email || "").toLowerCase() === email);
    if (u) return u.id;
    if (!l || l.users.length < 200) break;
  }
  return null;
}

const SIN_CORREO = "@cuenta.invalid"; // cuentas que sólo usan la llave del teléfono
const sesion = async (req: Request) => (await sb.auth.getUser((req.headers.get("Authorization") || "").replace("Bearer ", ""))).data?.user || null;
const muchas = async () => {
  const { count } = await sb.from("perfiles").select("user_id", { count: "exact", head: true }).gt("creado", new Date(Date.now() - 36e5).toISOString());
  return (count || 0) >= 60;
};
async function crear(email: string, nombre = ""): Promise<string> {
  const c = await sb.auth.admin.createUser({ email, email_confirm: true, user_metadata: { nombre } });
  if (c.error) throw new Error(c.error.message);
  const { error } = await sb.from("perfiles").upsert({ user_id: c.data.user!.id, email, nombre }, { onConflict: "user_id" });
  if (error) throw new Error(error.message);
  return c.data.user!.id;
}
async function guardarGmail(uid: string, tk: { refresh_token?: string; scope?: string }) {
  if (!tk.refresh_token || !String(tk.scope || "").includes("gmail.readonly")) return;
  await sb.from("tokens").upsert({ user_id: uid, refresh_cifrado: await cifrarTexto(tk.refresh_token), actualizado: new Date().toISOString() });
  await sb.from("perfiles").update({ gmail_conectado: true, sync_estado: "listo" }).eq("user_id", uid);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const { code, redirect_uri, pareo, accion, vincular, nombre, correo } = await req.json();
    const pareoValido = typeof pareo === "string" && /^[a-f0-9]{32}$/.test(pareo);

    // La app instalada pregunta si ya está su pase (Google se abrió en otra ventana del iPhone)
    if (accion === "recoger") {
      if (!pareoValido) return json({ error: "Solicitud no válida" }, 400);
      await sb.from("pareos").delete().lt("creado", new Date(Date.now() - 10 * 60_000).toISOString());
      const { data } = await sb.from("pareos").select("token_hash,uid").eq("id", pareo).maybeSingle();
      if (!data || !data.token_hash) return json({ pendiente: true });
      await sb.from("pareos").delete().eq("id", pareo);
      if (data.uid) return json(data.token_hash === "listo" ? { vinculado: true } : { error: data.token_hash }, data.token_hash === "listo" ? 200 : 409);
      return json({ token_hash: data.token_hash });
    }
    if (accion === "formas") return json({ correo: Deno.env.get("CORREO_LISTO") === "1" });
    // Con la cuenta abierta: el regreso de Google, aunque caiga en otra ventana, será para esta cuenta.
    if (accion === "preparar") {
      const u = await sesion(req);
      if (!u || !pareoValido) return json({ error: "Inicia sesión" }, 401);
      const { error } = await sb.from("pareos").insert({ id: pareo, token_hash: "", uid: u.id });
      return error ? json({ error: "Intenta otra vez" }, 409) : json({ ok: true });
    }
    // Cuenta nueva sin correo: la app le pone enseguida la llave del teléfono.
    if (accion === "nueva") {
      if (await muchas()) return json({ error: "Hay muchas cuentas nuevas en este momento. Intenta en un rato." }, 429);
      const email = crypto.randomUUID().replace(/-/g, "") + SIN_CORREO;
      await crear(email, String(nombre || "").trim().slice(0, 40));
      const link = await sb.auth.admin.generateLink({ type: "magiclink", email });
      if (link.error) return json({ error: link.error.message }, 500);
      return json({ token_hash: link.data.properties.hashed_token });
    }
    if (accion === "codigo") {
      if (Deno.env.get("CORREO_LISTO") !== "1") return json({ error: "El código por correo todavía no está disponible" }, 503);
      const email = String(correo || "").trim().toLowerCase();
      if (email.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.endsWith(SIN_CORREO)) return json({ error: "Revisa tu correo" }, 400);
      if (!(await buscarUsuario(email))) {
        if (await muchas()) return json({ error: "Intenta en un rato." }, 429);
        await crear(email);
      }
      const { error } = await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: false } });
      if (error) return json({ error: error.status === 429 ? "Espera un minuto para pedir otro código" : "No se pudo mandar el código" }, error.status || 500);
      return json({ ok: true });
    }
    if (!code || !PERMITIDOS.includes(redirect_uri)) return json({ error: "Solicitud no válida" }, 400);
    const secreto = Deno.env.get("GOOGLE_CLIENT_SECRET");
    if (!secreto) return json({ error: "Falta configurar GOOGLE_CLIENT_SECRET en Supabase" }, 500);

    const r = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      body: new URLSearchParams({ code, client_id: CLIENTE, client_secret: secreto, redirect_uri, grant_type: "authorization_code" }),
    });
    const tk = await r.json();
    if (!r.ok || !tk.id_token) return json({ error: tk.error_description || tk.error || "Google no aceptó el inicio de sesión" }, 400);

    const p = payloadJWT(tk.id_token);
    if (p.aud !== CLIENTE || !p.email || p.email_verified === false) return json({ error: "Cuenta de Google no válida" }, 400);
    const email = String(p.email).toLowerCase();

    const dueno = await buscarUsuario(email);

    // Vincular: la sesión (o el pase que ella preparó) dice a qué cuenta; nunca abre otra.
    if (vincular) {
      let uid: string | undefined;
      if (pareoValido) uid = (await sb.from("pareos").select("uid").eq("id", pareo).eq("token_hash", "").maybeSingle()).data?.uid;
      else uid = (await sesion(req))?.id;
      if (!uid) return json({ error: "Vuelve a la app e intenta otra vez" }, 401);
      const choca = dueno && dueno !== uid ? "Ese Google ya tiene su propia cuenta aquí. Cierra sesión y entra con él." : "";
      if (!choca) {
        const { data: u } = await sb.auth.admin.getUserById(uid);
        if (u?.user?.email?.endsWith(SIN_CORREO)) {
          const c = await sb.auth.admin.updateUserById(uid, { email, email_confirm: true });
          if (c.error) return json({ error: c.error.message }, 500);
          await sb.from("perfiles").update({ email }).eq("user_id", uid);
        }
        await guardarGmail(uid, tk);
      }
      if (pareoValido) await sb.from("pareos").update({ token_hash: choca || "listo" }).eq("id", pareo);
      return choca ? json({ error: choca }, 409) : json({ vinculado: true });
    }

    const uid = dueno || (await crear(email, p.name || ""));
    await sb.from("perfiles").upsert({ user_id: uid, email, nombre: p.given_name || p.name || "" }, { onConflict: "user_id", ignoreDuplicates: false });
    await guardarGmail(uid, tk);
    const { data: tok } = await sb.from("tokens").select("user_id").eq("user_id", uid).maybeSingle();

    const link = await sb.auth.admin.generateLink({ type: "magiclink", email });
    if (link.error) return json({ error: link.error.message }, 500);
    // Si el regreso de Google cayó en otra ventana, se guarda el pase para que la app lo recoja.
    if (pareoValido) {
      const { error } = await sb.from("pareos").insert({ id: pareo, token_hash: link.data.properties.hashed_token });
      if (error) return json({ error: "Intenta otra vez" }, 409);
      return json({ pareo: true, gmail: !!tok });
    }
    return json({ token_hash: link.data.properties.hashed_token, gmail: !!tok });
  } catch (e) {
    return json({ error: String((e as Error).message || e) }, 500);
  }
});
