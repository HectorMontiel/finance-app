// Lee los correos nuevos de Santander, Banamex y BBVA de cada usuario, los guarda y clasifica.
// - Con la sesión del usuario: procesa una tanda suya y dice cuántos faltan (la app repite hasta 0).
// - Con la cabecera x-cron: recorre a todos los usuarios con Gmail conectado (lo nuevo de cada uno).
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import { CORS, type Mov, ORDEN, aTexto, categorizarRegla, claveDe, consultasGmail, descifrarTexto, esDuplicado, esGasolina, json, parsear, sinEntender } from "../_comun/finanzas.ts";
import { CONSULTAS_OTROS, leerOtro, otroBanco, sinPagosDeTarjeta, tarjetasDe } from "../_comun/bancos.ts";

const URL_SB = Deno.env.get("SUPABASE_URL")!;
const sb = createClient(URL_SB, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

/* ── Google ─────────────────────────────────────────────────────────────── */
async function accesoGmail(uid: string): Promise<string | null> {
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

async function gmail(at: string, ruta: string, intento = 0): Promise<any> {
  const r = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/" + ruta, { headers: { Authorization: "Bearer " + at } });
  if (r.ok) return r.json();
  const cuerpo = await r.json().catch(() => ({}));
  const motivo = cuerpo?.error?.errors?.[0]?.reason || cuerpo?.error?.status || "";
  // Gmail avisa «vas muy rápido» con 429 o con 403 rateLimitExceeded/userRateLimitExceeded: se espera y se reintenta.
  const ritmo = r.status === 429 || r.status >= 500 || (r.status === 403 && /rate|quota|limit/i.test(motivo));
  if (ritmo && intento < 5) { await espera(2000 * 2 ** intento); return gmail(at, ruta, intento + 1); }
  throw new Error(r.status === 403 && !ritmo ? "Gmail no dio permiso: vuelve a entrar y marca el permiso de Gmail" : `Gmail ${r.status}${motivo ? " " + motivo : ""}`);
}

async function listarIds(at: string, q: string): Promise<string[]> {
  const ids: string[] = [];
  let token = "";
  do {
    const j = await gmail(at, `messages?maxResults=500&q=${encodeURIComponent(q)}${token ? "&pageToken=" + token : ""}`);
    for (const m of j.messages || []) ids.push(m.id);
    token = j.nextPageToken || "";
  } while (token);
  return ids;
}

function decodificar(d: string): string {
  const b = atob(d.replace(/-/g, "+").replace(/_/g, "/"));
  return new TextDecoder().decode(Uint8Array.from(b, (c) => c.charCodeAt(0)));
}
function cuerpo(payload: any): string {
  const partes: [string, string][] = [];
  const andar = (p: any) => {
    if (p?.mimeType?.startsWith("text/") && p.body?.data) partes.push([p.mimeType, decodificar(p.body.data)]);
    for (const q of p?.parts || []) andar(q);
  };
  andar(payload);
  const textos = partes.map(([, x]) => aTexto(x));
  return textos.sort((a, b) => b.length - a.length)[0] || "";
}

interface Correo { id: string; asunto: string; de: string; texto: string; llegada: string }
async function traer(at: string, ids: string[]): Promise<Correo[]> {
  const out: Correo[] = [];
  const cola = [...ids];
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (cola.length) {
      const id = cola.shift()!;
      try {
        const m = await gmail(at, `messages/${id}?format=full`);
        const cab = (n: string) => (m.payload?.headers || []).find((h: any) => h.name.toLowerCase() === n)?.value || "";
        // Hora de México (UTC−6, sin horario de verano)
        const llegada = new Date(Number(m.internalDate) - 6 * 36e5).toISOString().slice(0, 16).replace("T", " ");
        out.push({ id, asunto: cab("subject"), de: cab("from"), texto: cuerpo(m.payload), llegada });
      } catch { /* se reintenta en la siguiente pasada */ }
    }
  }));
  return out;
}

/* ── Diccionario automático ─────────────────────────────────────────────── */
// Cada comercio se clasifica UNA vez y queda para todos. La IA recibe tandas de hasta 80
// comercios por llamada; si falla, la clave queda con la regla y se reintenta de noche.
const SUBS: Record<string, string[]> = {
  super: ["supermercado", "conveniencia", "mayoreo", "mercado o tienda local", "panadería o carnicería"],
  comida: ["restaurante", "bar o antro", "café", "comida rápida", "taquería o antojitos", "a domicilio", "postres"],
  transporte: ["gasolina", "apps de viaje", "estacionamiento", "casetas", "transporte público", "mantenimiento de auto"],
  suscripciones: ["streaming", "música", "software o IA", "gimnasio", "otra suscripción"],
  entretenimiento: ["cine", "eventos y conciertos", "videojuegos", "actividades y paseos"],
  apuestas: ["apuestas deportivas", "casino"],
  salud: ["farmacia", "médico", "dentista", "laboratorio", "óptica"],
  servicios: ["luz, agua o gas", "teléfono e internet", "renta y hogar", "seguros", "escuela", "gobierno", "cuidado personal", "lavandería"],
  compras: ["ropa y calzado", "electrónica", "hogar y ferretería", "tienda en línea", "departamental", "regalos y flores", "mascotas", "belleza"],
  viajes: ["hospedaje", "vuelos", "agencia o tour"],
  otros: ["persona", "no identificado"],
};
const ESENCIAL_POR_DEFECTO: Record<string, boolean> = { super: true, transporte: true, salud: true, servicios: true, comida: false, suscripciones: false, entretenimiento: false, apuestas: false, compras: false, viajes: false, otros: false };

interface Clasif { cat: string; sub?: string; esencial?: boolean; nombre?: string; confianza?: number }

async function clasificarConIA(lote: { clave: string; ejemplo: string; pista: string }[]): Promise<Record<string, Clasif> | null> {
  const llave = Deno.env.get("GEMINI_API_KEY");
  if (!llave || !lote.length) return null;
  const guia = Object.entries(SUBS).map(([c, s]) => `${c}: ${s.join(" | ")}`).join("\n");
  const lista = lote.map((p, i) => `${i}. ${p.ejemplo}${p.pista !== "otros" ? ` (pista: ${p.pista})` : ""}`).join("\n");
  const prompt = `Clasificas gastos de tarjetas bancarias en México (Santander). Cada línea es un comercio tal cual aparece en el aviso del banco; puede venir truncado o con prefijos de pasarelas de pago (MERCADOPAGO*, CLIP MX*, NETPAY*, CONEKTA*, BPK*, SQ*, LKL*). La «pista» es una regla automática que puede estar mal.

Categorías y subcategorías permitidas (usa exactamente estos textos):
${guia}

Para cada comercio responde:
- cat: una categoría de la lista.
- sub: una subcategoría de esa categoría.
- esencial: true si es un gasto necesario (súper, gasolina, farmacia, servicios, renta, escuela), false si es un gusto o algo evitable (restaurantes, bares, antojos, apuestas, entretenimiento, ropa, gadgets).
- nombre: nombre limpio y corto del comercio como lo diría una persona (ej. "OXXO", "Starbucks", "Taquería El Pastor"); sin prefijos de pasarela ni números de sucursal.
- confianza: 0 a 1, qué tan seguro estás.
Si parece nombre de una persona (pago por Mercado Pago a alguien) y no hay más pistas: cat "otros", sub "persona".

Responde SOLO un arreglo JSON de objetos {"i","cat","sub","esencial","nombre","confianza"}.

${lista}`;
  try {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-lite-latest:generateContent?key=${llave}`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { temperature: 0, responseMimeType: "application/json" } }),
    });
    if (!r.ok) return null;
    const j = await r.json();
    const arr = JSON.parse(j.candidates?.[0]?.content?.parts?.[0]?.text || "[]");
    const out: Record<string, Clasif> = {};
    for (const x of Array.isArray(arr) ? arr : []) {
      const p = lote[x.i];
      if (!p || !SUBS[x.cat]) continue;
      out[p.clave] = {
        cat: x.cat,
        sub: SUBS[x.cat].includes(x.sub) ? x.sub : undefined,
        esencial: typeof x.esencial === "boolean" ? x.esencial : ESENCIAL_POR_DEFECTO[x.cat],
        nombre: typeof x.nombre === "string" ? x.nombre.slice(0, 40) : undefined,
        confianza: typeof x.confianza === "number" ? Math.max(0, Math.min(1, x.confianza)) : undefined,
      };
    }
    return out;
  } catch { return null; }
}

/* Gemini se comparte con SharPicks: tope diario de llamadas para Mis Finanzas (IA_TOPE_DIA, 6 por defecto). */
const TOPE_DIA = Number(Deno.env.get("IA_TOPE_DIA") || 6);
async function reservarLlamada(comercios: number): Promise<boolean> {
  const dia = new Date().toISOString().slice(0, 10);
  const { data } = await sb.from("ia_uso").select("llamadas,comercios").eq("dia", dia).maybeSingle();
  if ((data?.llamadas || 0) >= TOPE_DIA) return false;
  await sb.from("ia_uso").upsert({ dia, llamadas: (data?.llamadas || 0) + 1, comercios: (data?.comercios || 0) + comercios });
  return true;
}

/** Sin IA: el comercio entra al diccionario con la regla y la IA lo ve en la pasada nocturna. */
async function guardarComoRegla(pendientes: { clave: string; ejemplo: string; pista: string }[]) {
  if (!pendientes.length) return;
  await sb.from("diccionario").upsert(pendientes.map((p) => ({ clave: p.clave, cat: p.pista, sub: esGasolina(p.ejemplo) ? "gasolina" : null, fuente: "regla", ia: esGasolina(p.ejemplo), ejemplo: p.ejemplo, esencial: ESENCIAL_POR_DEFECTO[p.pista] ?? null })), { onConflict: "clave", ignoreDuplicates: true });
}

/** Manda a la IA, en tandas de 80, lo que aún no ha visto, sin pasar el tope del día. Devuelve cuántas clasificó. */
async function pasarPorIA(pendientes: { clave: string; ejemplo: string; pista: string }[], maxLlamadas: number): Promise<number> {
  let hechas = 0;
  for (let i = 0, llamadas = 0; i < pendientes.length; i += 80, llamadas++) {
    const lote = pendientes.slice(i, i + 80);
    if (llamadas >= maxLlamadas || !(await reservarLlamada(lote.length))) { await guardarComoRegla(pendientes.slice(i)); break; }
    let r = await clasificarConIA(lote);
    if (!r && (await reservarLlamada(0))) { await espera(12000); r = await clasificarConIA(lote); } // límite por minuto
    const filas = lote.map((p) => {
      let c = r?.[p.clave];
      if (c && esGasolina(p.ejemplo)) c = { ...c, cat: "transporte", sub: "gasolina", esencial: true, confianza: 1 }; // la regla manda
      return c
        ? { clave: p.clave, cat: c.cat, sub: c.sub ?? null, esencial: c.esencial ?? null, nombre: c.nombre ?? null, confianza: c.confianza ?? null, fuente: "ia", ia: true, ejemplo: p.ejemplo }
        : { clave: p.clave, cat: p.pista, fuente: "regla", ia: false, ejemplo: p.ejemplo, esencial: ESENCIAL_POR_DEFECTO[p.pista] ?? null };
    });
    const { data: previos } = await sb.from("diccionario").select("clave,intentos").in("clave", lote.map((p) => p.clave));
    const intentos = Object.fromEntries((previos || []).map((x) => [x.clave, x.intentos]));
    await sb.from("diccionario").upsert(filas.map((f) => (f.ia ? f : { ...f, intentos: (intentos[f.clave] || 0) + 1 })), { onConflict: "clave" });
    hechas += filas.filter((f) => f.ia).length;
    if (!r) { await guardarComoRegla(pendientes.slice(i + 80)); break; }
  }
  return hechas;
}

/** Pasada nocturna (una vez al día): lo que quedó con regla. Máx. 3 llamadas y 3 intentos por comercio. */
async function repasoNocturno() {
  const { data } = await sb.from("diccionario").select("clave,ejemplo,cat").eq("ia", false).lt("intentos", 3).limit(240);
  if (!data?.length) return 0;
  return pasarPorIA(data.map((d) => ({ clave: d.clave, ejemplo: d.ejemplo || d.clave.slice(2), pista: d.cat })), 3);
}

/* ── Un usuario ─────────────────────────────────────────────────────────── */
/** Los «no» (correo de dinero que no se entendió) no cuentan como vistos: se reintentan. */
async function todosLosVistos(uid: string): Promise<Set<string>> {
  const s = new Set<string>();
  for (let desde = 0; ; desde += 1000) {
    const { data } = await sb.from("correos").select("msg_id").eq("user_id", uid).neq("estado", "no").order("msg_id").range(desde, desde + 999);
    for (const d of data || []) s.add(d.msg_id);
    if (!data || data.length < 1000) break;
  }
  return s;
}

/**
 * Guarda los movimientos de correos. Desde que la persona conectó su iPhone, cada uno pasa por
 * guardar_movimiento, que lo une con el pago que ya avisó el teléfono en vez de repetirlo.
 */
async function guardarMovs(uid: string, movs: Mov[]): Promise<number> {
  if (!movs.length) return 0;
  const { data: e } = await sb.from("enlaces").select("creado").eq("user_id", uid).maybeSingle();
  const desde = e ? new Date(Date.parse(e.creado) - 48 * 36e5).toISOString().slice(0, 10) : "9999";
  const filas = movs.filter((m) => m.f < desde).map((m) => ({ user_id: uid, id: m.id, f: m.f, h: m.h || null, m: m.m, tipo: m.tipo, c: m.c, tj: m.tj || null, clave: m.clave!, cat_auto: m.cat_auto || null, fmt: m.fmt || null, extra: m.extra || null }));
  if (filas.length) {
    const { error } = await sb.from("movimientos").upsert(filas, { onConflict: "user_id,id", ignoreDuplicates: true });
    if (error) throw new Error(error.message);
  }
  let n = filas.length;
  for (const m of movs.filter((x) => x.f >= desde).sort((a, b) => (a.f + (a.h || "")).localeCompare(b.f + (b.h || "")))) {
    const { data, error } = await sb.rpc("guardar_movimiento", { uid, x: m, fuente: "C" });
    if (error) throw new Error(error.message);
    if (data?.estado === "nuevo") n++;
  }
  return n;
}

/** Banamex y BBVA. Si algo falla aquí, Santander ya quedó guardado. */
async function otrosBancos(uid: string, at: string, vistos: Set<string>): Promise<number> {
  const ids: string[] = [];
  for (const q of CONSULTAS_OTROS) ids.push(...await listarIds(at, q));
  const correos = await traer(at, ids.filter((i) => !vistos.has(i)).slice(0, 120));
  if (!correos.length) return 0;
  const leidos = correos.map((c) => { const b = otroBanco(c.de); return b ? leerOtro(b, c.texto, c.id, c.asunto, c.llegada) : { movs: [] }; });
  const tarjetas = Object.assign({}, ...correos.map((c) => { const b = otroBanco(c.de); return b ? tarjetasDe(b, c.texto) : {}; }));
  if (Object.keys(tarjetas).length) {
    const { data: p } = await sb.from("perfiles").select("tarjetas_banco").eq("user_id", uid).maybeSingle();
    await sb.from("perfiles").update({ tarjetas_banco: { ...(p?.tarjetas_banco || {}), ...tarjetas } }).eq("user_id", uid);
  }
  const movs = sinPagosDeTarjeta(leidos);
  const n = await guardarMovs(uid, movs);
  for (const p of leidos.map((x) => x.pagoTarjeta)) { // el retiro llegó en una pasada y el pago de la tarjeta en otra
    if (!p) continue;
    const dia = (d: number) => new Date(Date.parse(p.f) + d * 864e5).toISOString().slice(0, 10);
    await sb.from("movimientos").delete().eq("user_id", uid).eq("fmt", "O").eq("c", "RETIRO BANAMEX").eq("m", p.m).gte("f", dia(-1)).lte("f", dia(1));
  }
  const con = new Set(movs.map((m) => m.id));
  await sb.from("correos").upsert(correos.map((c) => ({ user_id: uid, msg_id: c.id, estado: con.has(c.id) ? "ok" : "ignorado" })), { onConflict: "user_id,msg_id" });
  return n;
}

async function sincronizarUsuario(uid: string, lote: number) {
  const at = await accesoGmail(uid);
  if (!at) return { error: "reconectar", pendientes: 0, nuevos: 0 };
  // Hasta terminar el historial completo se lista todo; después, sólo los días recientes.
  const { data: perfil } = await sb.from("perfiles").select("historial_completo").eq("user_id", uid).maybeSingle();
  let dias: number | null = null;
  if (perfil?.historial_completo) {
    const { data: ult } = await sb.from("movimientos").select("f").eq("user_id", uid).order("f", { ascending: false }).limit(1);
    dias = ult?.length ? Math.max(10, Math.ceil((Date.now() - Date.parse(ult[0].f)) / 864e5) + 4) : 30;
  }
  const ids: string[] = [];
  for (const q of consultasGmail(dias)) ids.push(...await listarIds(at, q));
  // Los que no se entendieron se vuelven a intentar siempre, aunque ya sean viejos.
  const { data: noLeidos } = await sb.from("correos").select("msg_id").eq("user_id", uid).eq("estado", "no").limit(40);
  const vistos = await todosLosVistos(uid);
  const nuevos = [...new Set([...ids, ...(noLeidos || []).map((x) => x.msg_id as string)])].filter((i) => !vistos.has(i));
  const tanda = nuevos.slice(0, lote);
  const correos = await traer(at, tanda);

  const movs: Mov[] = [];
  const estados: { user_id: string; msg_id: string; estado: string }[] = [];
  // Algunos correos dan sólo 3 dígitos de la cuenta («750»): se completan con tus cuentas conocidas.
  const { data: ctas } = await sb.from("movimientos").select("tj").eq("user_id", uid).in("tipo", ["transferencia", "deposito"]).order("f", { ascending: false }).limit(500);
  const cuentas = [...new Set((ctas || []).map((x) => x.tj as string).filter((x) => x?.length === 4))];
  for (const c of correos) {
    const m = parsear(c.texto, c.id, c.asunto, c.llegada, c.de);
    if (!m) {
      estados.push({ user_id: uid, msg_id: c.id, estado: sinEntender(c.de, c.asunto, c.texto) ? "no" : "ignorado" });
      continue;
    }
    if (m.tj?.length === 3) m.tj = cuentas.find((x) => x.endsWith(m.tj!)) || m.tj;
    m.clave = claveDe(m);
    movs.push(m);
  }
  // Duplicados contra lo ya guardado de esos días y dentro de la tanda
  const fechas = [...new Set(movs.map((m) => m.f))];
  const previos: Mov[] = [];
  for (let i = 0; i < fechas.length; i += 50) {
    const { data } = await sb.from("movimientos").select("id,f,h,m,tj,fmt,tipo,c,extra").eq("user_id", uid).in("f", fechas.slice(i, i + 50)).limit(1000);
    // Lo que sólo ha dicho el teléfono (W, V, N) se une después, en guardar_movimiento.
    for (const d of data || []) if (!["W", "V", "N", "O"].includes(d.fmt)) previos.push({ ...d, m: Number(d.m) } as Mov);
  }
  movs.sort((a, b) => (ORDEN[a.fmt || "A"] ?? 9) - (ORDEN[b.fmt || "A"] ?? 9));
  const guardar: Mov[] = [];
  const tapados = new Set<string>();
  for (const m of movs) {
    const p = previos.find((q) => esDuplicado(m, q) && !tapados.has(q.id + m.fmt));
    if (p) {
      tapados.add(p.id + m.fmt);
      if (m.extra?.cb && !p.extra?.cb) { // el cashback sólo viene en uno de los dos avisos
        p.extra = { ...(p.extra || {}), cb: m.extra.cb };
        await sb.from("movimientos").update({ extra: p.extra }).eq("user_id", uid).eq("id", p.id);
      }
      estados.push({ user_id: uid, msg_id: m.id, estado: "dup" }); continue; }
    previos.push(m);
    guardar.push(m);
    estados.push({ user_id: uid, msg_id: m.id, estado: "ok" });
  }

  let nuevosMovs = await guardarMovs(uid, guardar);
  if (estados.length) await sb.from("correos").upsert(estados, { onConflict: "user_id,msg_id" });

  const pendientes = Math.max(0, nuevos.length - correos.length);
  if (!pendientes) {
    try { nuevosMovs += await otrosBancos(uid, at, vistos); } catch (e) { console.error("otros bancos", String(e)); }
    await sb.rpc("revisar_sin_confirmar", { uid });
  }
  // Avisos de dinero que siguen sin entenderse: la app los enseña con su enlace a Gmail.
  const { data: faltan } = await sb.from("correos").select("msg_id").eq("user_id", uid).eq("estado", "no").limit(40);
  const sinLeer = faltan?.length || 0;
  const cambios: Record<string, unknown> = { ultima_sync: new Date().toISOString(), sync_pendientes: pendientes, sync_estado: sinLeer ? `sin_leer:${sinLeer}:${faltan!.slice(0, 10).map((x) => x.msg_id).join(",")}` : "ok", gmail_conectado: true };
  if (dias === null && pendientes === 0) cambios.historial_completo = true;
  await sb.from("perfiles").update(cambios).eq("user_id", uid);
  return { nuevos: nuevosMovs, pendientes, revisados: correos.length, total_correos: ids.length };
}

/**
 * Comercios del usuario que aún no están en el diccionario (que es compartido: lo que ya vio
 * la IA para alguien sirve para todos y no cuesta nada).
 * - Primera carga de un usuario: la IA los ve ya, en tandas de 80 (la app repite hasta terminar).
 * - Después: entran con la regla al momento y la IA los ve en la pasada nocturna.
 */
async function clasificarUsuario(uid: string) {
  const movs: { clave: string; c: string }[] = [];
  for (let desde = 0; ; desde += 1000) {
    const { data } = await sb.from("movimientos").select("clave,c").eq("user_id", uid).eq("tipo", "compra").range(desde, desde + 999);
    movs.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  const unicas = new Map<string, string>();
  for (const m of movs) if (!unicas.has(m.clave)) unicas.set(m.clave, m.c);
  const claves = [...unicas.keys()];
  const ya = new Set<string>();
  for (let i = 0; i < claves.length; i += 200) {
    const { data } = await sb.from("diccionario").select("clave").in("clave", claves.slice(i, i + 200));
    for (const d of data || []) ya.add(d.clave);
  }
  const nuevas = claves.filter((k) => !ya.has(k)).map((k) => ({ clave: k, ejemplo: unicas.get(k)!, pista: categorizarRegla(unicas.get(k)!) }));
  const { data: perfil } = await sb.from("perfiles").select("ia_inicial").eq("user_id", uid).maybeSingle();
  if (perfil?.ia_inicial) {
    await guardarComoRegla(nuevas);
    return { clasificados: 0, de_noche: nuevas.length, restantes: 0 };
  }
  const hechas = nuevas.length ? await pasarPorIA(nuevas.slice(0, 160), 2) : 0;
  const restantes = Math.max(0, nuevas.length - 160);
  if (!restantes || !hechas) await sb.from("perfiles").update({ ia_inicial: true }).eq("user_id", uid);
  return { clasificados: hechas, restantes: hechas ? restantes : 0, de_noche: hechas ? 0 : nuevas.length };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    if (req.headers.get("x-cron") && req.headers.get("x-cron") === Deno.env.get("CRON_SECRET")) {
      const cuerpo = await req.json().catch(() => ({}));
      if (cuerpo.accion === "repaso") return json({ repaso: await repasoNocturno() });
      const t0 = Date.now();
      const { data: us } = await sb.from("perfiles").select("user_id").eq("gmail_conectado", true).order("ultima_sync", { ascending: true, nullsFirst: true });
      const hechos: unknown[] = [], cola = [...(us || [])];
      // De cuatro en cuatro y empezando por quien lleva más tiempo sin leerse: si no caben todos, siguen en la próxima.
      await Promise.all(Array.from({ length: 4 }, async () => {
        while (cola.length && Date.now() - t0 < 100_000) {
          const u = cola.shift()!;
          try {
            const r = await sincronizarUsuario(u.user_id, 60);
            if (!r.error && r.nuevos) await clasificarUsuario(u.user_id); // sin IA: queda para la noche
            hechos.push(r);
          } catch (e) { hechos.push({ error: String(e) }); }
        }
      }));
      // Una vez por noche (3 a. m. de México): lo que la IA no pudo ver.
      const repaso = new Date().getUTCHours() === 9 ? await repasoNocturno() : 0;
      return json({ usuarios: hechos.length, repaso });
    }
    const jwt = (req.headers.get("Authorization") || "").replace("Bearer ", "");
    const { data: u } = await sb.auth.getUser(jwt);
    if (!u?.user) return json({ error: "Inicia sesión" }, 401);
    const { accion } = await req.json().catch(() => ({}));
    if (accion === "clasificar") return json(await clasificarUsuario(u.user.id));
    return json(await sincronizarUsuario(u.user.id, 80));
  } catch (e) {
    return json({ error: String((e as Error).message || e) }, 500);
  }
});
