// Conectar un correo que no es Gmail y encontrar los estados de cuenta en PDF que mandaron los bancos.
// La contraseña de aplicación se guarda cifrada y sólo se usa para leer. El PDF pasa al teléfono sin guardarse aquí.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import { cifrarTexto, CORS, json } from "../_comun/finanzas.ts";
import { accesoGmail, cuerpo, gmail, horaMx } from "../_comun/gmail.ts";
import { abrirBuzon, type FilaBuzon, Imap, MS_ALCANCE, type Pdf, servidorDe, servidorValido, tokenMicrosoft } from "../_comun/buzon.ts";
import { pistaDe } from "../_comun/pista.ts";
import { BANCOS_PDF, bancoDe, esEstado } from "../_comun/estados.ts";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const URL_APP = "https://hectormontiel.github.io/finance-app/";
const deUsuario = async (uid: string) => ((await sb.from("cuentas_correo").select("*").eq("user_id", uid).neq("estado", "reconectar")).data || []) as FilaBuzon[];
const aB64 = (u: Uint8Array) => { let s = ""; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
class Aviso extends Error {}

async function guardar(uid: string, x: { tipo: string; correo: string; servidor: string | null; secreto: string }) {
  const { data: ya } = await sb.from("cuentas_correo").select("id").eq("user_id", uid).eq("correo", x.correo).maybeSingle();
  const { count } = await sb.from("cuentas_correo").select("id", { count: "exact", head: true }).eq("user_id", uid);
  if (!ya && (count || 0) >= 5) throw new Aviso("Puedes conectar hasta 5 correos.");
  const { error } = await sb.from("cuentas_correo").upsert({ ...(ya ? { id: ya.id } : {}), user_id: uid, tipo: x.tipo, correo: x.correo, servidor: x.servidor, secreto_cifrado: await cifrarTexto(x.secreto), estado: "ok" }, { onConflict: "user_id,correo" });
  if (error) throw new Error(error.message);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const b = await req.json().catch(() => ({}));
    // Regreso de Microsoft: puede abrirse en una ventana sin sesión. El número al azar dice de quién es, sirve una vez y 10 minutos.
    if (b.accion === "microsoft") {
      if (!/^m[a-f0-9]{32}$/.test(b.estado || "")) throw new Aviso("Ese permiso ya venció. Intenta otra vez.");
      const { data: p } = await sb.from("pareos").delete().eq("id", b.estado).gt("creado", new Date(Date.now() - 10 * 60_000).toISOString()).select("uid,token_hash").maybeSingle();
      if (!p?.uid) throw new Aviso("Ese permiso ya venció. Intenta otra vez.");
      const tk = await tokenMicrosoft({ grant_type: "authorization_code", code: String(b.code || ""), redirect_uri: URL_APP, code_verifier: p.token_hash });
      if (!tk.refresh_token) throw new Aviso("Microsoft no dio permiso para leer tu correo.");
      const d = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob((tk.id_token || "..").split(".")[1].replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0))) || "{}"), correo = String(d.email || d.preferred_username || "Outlook").toLowerCase().slice(0, 200);
      await guardar(p.uid, { tipo: "microsoft", correo, servidor: null, secreto: tk.refresh_token });
      return json({ ok: true });
    }
    const { data: s } = await sb.auth.getUser((req.headers.get("Authorization") || "").replace("Bearer ", ""));
    if (!s?.user) return json({ error: "Inicia sesión" }, 401);
    const uid = s.user.id;

    if (b.accion === "conectar") {
      const correo = String(b.correo || "").trim().toLowerCase(), clave = String(b.clave || "").slice(0, 200);
      if (!/^[^\s@"\\]+@[^\s@"\\]+\.[a-z]{2,}$/.test(correo) || !clave) throw new Aviso("Escribe tu correo y la contraseña de aplicación.");
      if (/@(outlook|hotmail|live|msn)\./.test(correo)) throw new Aviso("Outlook y Hotmail no aceptan contraseñas de aplicación. Usa el botón de Outlook.");
      const servidor = servidorDe(correo) || String(b.servidor || "").trim().toLowerCase();
      if (!servidor) return json({ falta: "servidor" });
      if (!servidorValido(servidor)) throw new Aviso("Ese servidor no es válido. Suele ser algo como imap.tudominio.com.");
      const { data: n } = await sb.rpc("contar_buzon", { uid });
      if ((n || 0) > 12) throw new Aviso("Demasiados intentos por hoy. Prueba mañana.");
      // Apple y Yahoo dan la contraseña con espacios o guiones; los espacios no cuentan.
      const limpia = servidorDe(correo) ? clave.replace(/\s/g, "") : clave;
      let im: Imap;
      try { im = await Imap.abrir(servidor, correo, limpia); } catch (e) { throw new Aviso((e as { clave?: boolean }).clave ? (e as Error).message : "No pude llegar al servidor de ese correo. Revisa que esté bien escrito."); }
      im.cerrar(); await guardar(uid, { tipo: "imap", correo, servidor, secreto: limpia });
      return json({ ok: true, correo });
    }
    if (b.accion === "ms") {
      const id = Deno.env.get("MS_CLIENT_ID"); if (!id || !Deno.env.get("MS_CLIENT_SECRET")) return json({ url: "" });
      const hex = (n: number) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (x) => x.toString(16).padStart(2, "0")).join(""), estado = "m" + hex(16), verifica = hex(32);
      const reto = aB64(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifica)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
      const { error } = await sb.from("pareos").insert({ id: estado, token_hash: verifica, uid }); if (error) throw new Error(error.message);
      return json({ url: "https://login.microsoftonline.com/common/oauth2/v2.0/authorize?" + new URLSearchParams({ client_id: id, response_type: "code", redirect_uri: URL_APP, response_mode: "query", scope: MS_ALCANCE, state: estado, prompt: "select_account", code_challenge: reto, code_challenge_method: "S256" }) });
    }
    // Usar este correo también para entrar.
    if (b.accion === "entra") {
      const { data: f } = await sb.from("cuentas_correo").select("correo,tipo").eq("user_id", uid).eq("id", String(b.id || "")).maybeSingle(); if (!f) throw new Aviso("Ese correo ya no está conectado.");
      if (b.v && (f.tipo === "microsoft" ? !/@(outlook|hotmail|live|msn)\./.test(f.correo) : !servidorDe(f.correo))) throw new Aviso("Con ese correo todavía no se puede entrar directo.");
      if (b.v) { const { data: o } = await sb.from("perfiles").select("user_id").eq("email", f.correo).neq("user_id", uid).limit(1); if (o?.length) throw new Aviso("Ese correo ya abre otra cuenta aquí."); }
      const { error } = await sb.from("cuentas_correo").update({ entra: !!b.v }).eq("user_id", uid).eq("id", String(b.id)); if (error) throw error.code === "23505" ? new Aviso("Ese correo ya abre otra cuenta aquí.") : new Error(error.message);
      return json({ ok: true });
    }
    if (b.accion === "quitar") {
      const { error } = await sb.from("cuentas_correo").delete().eq("user_id", uid).eq("id", String(b.id || "")); if (error) throw new Error(error.message);
      return json({ ok: true });
    }

    if (b.accion === "estados") {
      const L: (Pdf & { banco: string })[] = [], de = Object.values(BANCOS_PDF).flat(); let abiertos = 0;
      const at = await accesoGmail(sb, uid);
      const { data: p } = await sb.from("perfiles").select("gmail_conectado").eq("user_id", uid).maybeSingle();
      const pon = (x: Pdf) => { const banco = bancoDe(x.de); if (banco && esEstado(x.asunto, x.nom)) L.push({ ...x, banco }); };
      if (at && p?.gmail_conectado) {
        abiertos++; const ids: string[] = []; let tk = "";
        do { const j = await gmail(at, `messages?maxResults=500&q=${encodeURIComponent(`has:attachment filename:pdf newer_than:10y from:(${de.join(" OR ")})`)}${tk ? "&pageToken=" + tk : ""}`); ids.push(...(j.messages || []).map((m: { id: string }) => m.id)); tk = j.nextPageToken || ""; } while (tk && ids.length < 600);
        const cola = ids.slice(0, 400);
        await Promise.all(Array.from({ length: 8 }, async () => { while (cola.length) { const id = cola.shift()!, m = await gmail(at, `messages/${id}?format=metadata&metadataHeaders=From&metadataHeaders=Subject`), h = (n: string) => m.payload?.headers?.find((y: { name: string }) => y.name.toLowerCase() === n)?.value || ""; pon({ id: "g:" + id, de: h("from"), asunto: h("subject"), f: horaMx(Number(m.internalDate)).slice(0, 10), nom: "", kb: Math.round((m.sizeEstimate || 0) / 1370) }); } }));
      }
      for (const f of await deUsuario(uid)) { let z; try { z = await abrirBuzon(sb, f); (await z.pdfs(de, 3650)).forEach(pon); abiertos++; } catch (e) { console.error("estados", f.tipo, String((e as Error).message)); } finally { z?.cerrar(); } }
      if (!abiertos) throw new Aviso("No pude entrar a tu correo. Vuelve a conectarlo.");
      return json({ lista: L.sort((a, c) => c.f.localeCompare(a.f)).map(({ id, banco, f }) => ({ id, banco, f })) });
    }
    if (b.accion === "bajar") {
      const id = String(b.id || ""); let x: { de: string; pdf: Uint8Array; texto: string } | null = null;
      if (/^g:[0-9a-f]+$/i.test(id)) {
        const at = await accesoGmail(sb, uid); if (!at) throw new Aviso("Google pidió volver a dar permiso a tu Gmail.");
        const m = await gmail(at, `messages/${id.slice(2)}?format=full`), L: any[] = []; const andar = (q: any) => { if (q?.body?.attachmentId && (/pdf/i.test(q.mimeType || "") || /\.pdf$/i.test(q.filename || ""))) L.push(q); (q?.parts || []).forEach(andar); }; andar(m.payload);
        if (L[0] && (L[0].body.size || 0) < 1e7) { const a = await gmail(at, `messages/${id.slice(2)}/attachments/${L[0].body.attachmentId}`); if (!bancoDe(m.payload.headers.find((h: any) => h.name.toLowerCase() === "from")?.value || "")) throw new Aviso("Ese correo no es de un banco."); return json({ b64: a.data.replace(/-/g, "+").replace(/_/g, "/"), pista: pistaDe(cuerpo(m.payload)) }); }
      } else {
        const f = (await deUsuario(uid)).find((y) => id.startsWith(y.id.slice(0, 8) + ":")); if (!f) throw new Aviso("Ese correo ya no está conectado.");
        const z = await abrirBuzon(sb, f); try { x = await z.bajar(id); } finally { z.cerrar(); }
      }
      if (!x || !bancoDe(x.de)) throw new Aviso("No encontré el PDF en ese correo.");
      return json({ b64: aB64(x.pdf), pista: pistaDe(x.texto) });
    }
    return json({ error: "No entendí" }, 400);
  } catch (e) {
    const m = String((e as Error).message || e), propio = e instanceof Aviso || (e as { clave?: boolean }).clave;
    if (!propio) console.error(m);
    return json({ error: propio ? m : "No se pudo. Intenta otra vez en un momento." }, propio ? 400 : 500);
  }
});
