// Gmail de cada persona (permiso de sólo lectura).
import type { SupabaseClient } from "npm:@supabase/supabase-js@2.45.4";
import { aTexto, descifrarTexto } from "./finanzas.ts";

export const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));
export interface Correo { id: string; asunto: string; de: string; texto: string; llegada: string }
/** Hora de México (UTC−6, sin horario de verano) */
export const horaMx = (ms: number) => new Date(ms - 6 * 36e5).toISOString().slice(0, 16).replace("T", " ");

export async function accesoGmail(sb: SupabaseClient, uid: string): Promise<string | null> {
  const { data } = await sb.from("tokens").select("refresh_cifrado").eq("user_id", uid).maybeSingle();
  if (!data) return null;
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({
      refresh_token: await descifrarTexto(data.refresh_cifrado), grant_type: "refresh_token",
      client_id: Deno.env.get("GOOGLE_CLIENT_ID")!, client_secret: Deno.env.get("GOOGLE_CLIENT_SECRET")!,
    }),
  });
  const j = await r.json();
  if (!r.ok) {
    if (j.error === "invalid_grant") {
      await sb.from("tokens").delete().eq("user_id", uid);
      await sb.from("perfiles").update({ gmail_conectado: false, sync_estado: "reconectar" }).eq("user_id", uid);
    }
    return null;
  }
  return j.access_token;
}

export async function gmail(at: string, ruta: string, intento = 0): Promise<any> {
  const r = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/" + ruta, { headers: { Authorization: "Bearer " + at } });
  if (r.ok) return r.json();
  const cuerpo = await r.json().catch(() => ({}));
  const motivo = cuerpo?.error?.errors?.[0]?.reason || cuerpo?.error?.status || "";
  // Gmail avisa «vas muy rápido» con 429 o con 403 rateLimitExceeded/userRateLimitExceeded: se espera y se reintenta.
  const ritmo = r.status === 429 || r.status >= 500 || (r.status === 403 && /rate|quota|limit/i.test(motivo));
  if (ritmo && intento < 5) { await espera(2000 * 2 ** intento); return gmail(at, ruta, intento + 1); }
  throw new Error(r.status === 403 && !ritmo ? "Gmail no dio permiso: vuelve a entrar y marca el permiso de Gmail" : `Gmail ${r.status}${motivo ? " " + motivo : ""}`);
}

export async function listarIds(at: string, q: string): Promise<string[]> {
  const ids: string[] = [];
  let token = "";
  do {
    const j = await gmail(at, `messages?maxResults=500&q=${encodeURIComponent(q)}${token ? "&pageToken=" + token : ""}`);
    for (const m of j.messages || []) ids.push(m.id);
    token = j.nextPageToken || "";
  } while (token);
  return ids;
}

export function decodificar(d: string): string {
  const b = atob(d.replace(/-/g, "+").replace(/_/g, "/"));
  return new TextDecoder().decode(Uint8Array.from(b, (c) => c.charCodeAt(0)));
}
export function cuerpo(payload: any): string {
  const partes: [string, string][] = [];
  const andar = (p: any) => {
    if (p?.mimeType?.startsWith("text/") && p.body?.data) partes.push([p.mimeType, decodificar(p.body.data)]);
    for (const q of p?.parts || []) andar(q);
  };
  andar(payload);
  const textos = partes.map(([, x]) => aTexto(x));
  return textos.sort((a, b) => b.length - a.length)[0] || "";
}

/** El primer PDF que trae un correo. */
export async function pdfDe(at: string, id: string): Promise<Uint8Array | null> {
  const m = await gmail(at, `messages/${id}?format=full`), L: any[] = [], andar = (q: any) => { if (q?.body?.attachmentId && /\.pdf$/i.test(q.filename || "")) L.push(q); (q?.parts || []).forEach(andar); }; andar(m.payload);
  if (!L[0] || (L[0].body.size || 0) > 2e6) return null;
  const a = await gmail(at, `messages/${id}/attachments/${L[0].body.attachmentId}`); return Uint8Array.from(atob(a.data.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
}

export async function traer(at: string, ids: string[]): Promise<Correo[]> {
  const out: Correo[] = [];
  const cola = [...ids];
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (cola.length) {
      const id = cola.shift()!;
      try {
        const m = await gmail(at, `messages/${id}?format=full`);
        const cab = (n: string) => (m.payload?.headers || []).find((h: any) => h.name.toLowerCase() === n)?.value || "";
        out.push({ id, asunto: cab("subject"), de: cab("from"), texto: cuerpo(m.payload), llegada: horaMx(Number(m.internalDate)) });
      } catch { /* se reintenta en la siguiente pasada */ }
    }
  }));
  return out;
}
