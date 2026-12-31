// Lee los correos nuevos de Santander, Banamex y BBVA de cada usuario, los guarda y clasifica.
// - Con la sesión del usuario: procesa una tanda suya y dice cuántos faltan (la app repite hasta 0).
// - Con la cabecera x-cron: recorre a todos los usuarios con Gmail conectado (lo nuevo de cada uno).
import { conHuella } from "../_comun/huella.ts";
import { type Nombre, nombresEn, ponerNombres } from "../_comun/nombres.ts";
import { EMISORES } from "../_comun/dominios.ts";
import { investigar } from "../_comun/alta.ts";
import { comprobar, deBytes, guardarXml, idsXmlGmail, xmlDeGmail } from "../_comun/facturas.ts";
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import { CORS, type Mov, ORDEN, categorizarRegla, claveDe, consultasGmail, esDuplicado, esGasolina, json, parsear, sinEntender } from "../_comun/finanzas.ts";
import { accesoGmail, type Correo, espera, listarIds, pdfDe, traer } from "../_comun/gmail.ts";
import { abrirBuzon, type Buzon, type FilaBuzon } from "../_comun/buzon.ts";
import { CONSULTAS_OTROS, leerOtro, otroBanco, sinPagosDeTarjeta, tarjetasDe } from "../_comun/bancos.ts";
import { CONSULTA_CREDITOS, type AvisoCredito, juntarCreditos, leerCredito, PRESTAN, prestaDe, subCredito } from "../_comun/creditos.ts";
import { type AvisoTj, CONSULTAS_TJ, DOMINIOS_TJ, leerAvisoTj, ponerAvisos, sinAjenas } from "../_comun/avisos_tj.ts";
import { esIncremento, juntarLineas, leerIncremento, leerLinea, type Linea, textoPdf } from "../_comun/lineas.ts";

const URL_SB = Deno.env.get("SUPABASE_URL")!;
const sb = createClient(URL_SB, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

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
  servicios: ["luz, agua o gas", "teléfono e internet", "renta y hogar", "seguros", "escuela", "gobierno", "cuidado personal", "lavandería", "comisiones e intereses"],
  creditos: ["crédito de auto", "crédito de casa", "préstamo personal", "crédito de nómina", "crédito de tienda", "crédito educativo", "crédito"],
  compras: ["ropa y calzado", "electrónica", "hogar y ferretería", "tienda en línea", "departamental", "regalos y flores", "mascotas", "belleza"],
  viajes: ["hospedaje", "vuelos", "agencia o tour"],
  otros: ["persona", "no identificado"],
};
const ESENCIAL_POR_DEFECTO: Record<string, boolean> = { super: true, transporte: true, salud: true, servicios: true, creditos: true, comida: false, suscripciones: false, entretenimiento: false, apuestas: false, compras: false, viajes: false, otros: false };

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

/** Lo que cobra el propio banco: no hace falta preguntarle a la IA. */
const DEL_BANCO = /^AJUSTE DE (?:INTERES|IMPUESTO)|\bINTERES(?:ES)? (?:E IVA|ORDINARI|MORATORI|DEL? PER)|^COMISI[OÓ]N(?! (?:FED|EST|DE AGUA|MUN))|\bANUALIDAD\b|^IVA (?:DE )?(?:INTERES|COMISI)/i;
/** Sin IA: el comercio entra al diccionario con la regla y la IA lo ve en la pasada nocturna. */
async function guardarComoRegla(pendientes: { clave: string; ejemplo: string; pista: string }[]) {
  if (!pendientes.length) return;
  await sb.from("diccionario").upsert(pendientes.map((p) => ({ clave: p.clave, cat: p.pista, ...(subCredito(p.ejemplo) ? { cat: "creditos" } : {}), sub: esGasolina(p.ejemplo) ? "gasolina" : subCredito(p.ejemplo) || (DEL_BANCO.test(p.ejemplo) ? "comisiones e intereses" : null), fuente: "regla", ia: esGasolina(p.ejemplo) || !!subCredito(p.ejemplo) || DEL_BANCO.test(p.ejemplo), ejemplo: p.ejemplo, esencial: subCredito(p.ejemplo) ? true : ESENCIAL_POR_DEFECTO[p.pista] ?? null })), { onConflict: "clave", ignoreDuplicates: true });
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
      if (c && DEL_BANCO.test(p.ejemplo)) c = { ...c, cat: "servicios", sub: "comisiones e intereses", esencial: true, confianza: 1 };
      if (c && subCredito(p.ejemplo)) c = { ...c, cat: "creditos", sub: subCredito(p.ejemplo), esencial: true, confianza: 1 };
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
async function otrosBancos(uid: string, F: Fuente, vistos: Set<string>): Promise<number> {
  const ids = await F.otros();
  const correos = await F.traer(ids.filter((i) => !vistos.has(i)).slice(0, 120));
  if (!correos.length) return 0;
  const leidos = correos.map((c) => { const b = otroBanco(c.de); if (!b) return { movs: [] }; const o = leerOtro(b, c.texto, c.id, c.asunto, c.llegada); return { ...o, movs: o.movs.map((m) => conHuella(m, c.texto)) }; });
  const tarjetas = Object.assign({}, ...correos.map((c) => { const b = otroBanco(c.de); return b ? tarjetasDe(b, c.texto) : {}; }));
  if (Object.keys(tarjetas).length) {
    const { data: p } = await sb.from("perfiles").select("tarjetas_banco").eq("user_id", uid).maybeSingle();
    await sb.from("perfiles").update({ tarjetas_banco: { ...(p?.tarjetas_banco || {}), ...Object.fromEntries(Object.entries(tarjetas).map(([k, v]) => { const y = p?.tarjetas_banco?.[k]; return [k, { ...(y || {}), ...(v as object), ...(y?.nf ? { n: y.n } : {}) }]; })) } }).eq("user_id", uid);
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

/** Lo que estos correos dicen de cómo se llama cada tarjeta. */
async function aprenderNombres(uid: string, correos: Correo[], tjDe: (c: Correo) => string | undefined = () => undefined, revisadas: string[] = []) {
  const por: Record<string, Nombre[]> = {};
  for (const c of [...correos].sort((a, b) => a.llegada.localeCompare(b.llegada))) { const b = prestaDe(c.de) || (/@(?:[\w-]+\.)*santander\.com\.mx(?![\w.-])/i.test(c.de) ? "santander" : null); if (b) (por[b] ||= []).push(...nombresEn(c.texto, tjDe(c))); }
  if (!Object.values(por).some((x) => x.length) && !revisadas.length) return;
  const { data: p } = await sb.from("perfiles").select("tarjetas_banco").eq("user_id", uid).maybeSingle();
  // deno-lint-ignore no-explicit-any
  let F: Record<string, any> = p?.tarjetas_banco || {}; const antes = JSON.stringify(F), nuevas: string[] = [], hoy = new Date().toISOString().slice(0, 10);
  for (const [b, xs] of Object.entries(por)) { const o = ponerNombres(F, b, xs); F = o.fichas; nuevas.push(...o.nuevas); }
  for (const k of revisadas) { const q = F[k] ? k : Object.keys(F).find((x) => F[x].num === k); if (q) F[q] = { ...F[q], nb: hoy }; }
  if (JSON.stringify(F) === antes) return;
  const { error } = await sb.from("perfiles").update({ tarjetas_banco: F }).eq("user_id", uid); if (error) throw new Error(error.message);
  investigar([...new Set(nuevas)].map((k) => ({ banco: F[k].banco, n: F[k].n })).filter((x) => !/^(Crédito|Débito|Nómina)$/.test(x.n)));
}

/** Tarjeta que aún no tiene nombre: se busca en los correos viejos de su banco. Se repite cada 30 días por si ya lo dijo. */
async function nombrarTarjetas(uid: string, F: Fuente) {
  if (!F.buscar) return;
  const { data: p } = await sb.from("perfiles").select("tarjetas_banco").eq("user_id", uid).maybeSingle();
  const dia = (n: number) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
  const { data: ms } = await sb.from("movimientos").select("tj,banco:extra->>banco").eq("user_id", uid).eq("tipo", "compra").gte("f", dia(400)).limit(3000);
  // deno-lint-ignore no-explicit-any
  const T: Record<string, any> = p?.tarjetas_banco || {}, de: Record<string, string> = {};
  for (const m of (ms || []) as { tj: string; banco: string | null }[]) if (/^\d{4}$/.test(m.tj || "") && !T[m.tj]) de[m.tj] = m.banco || "santander";
  for (const k in T) { const n = /^\d{4}$/.test(k) ? k : T[k].num; if (/^\d{4}$/.test(n || "")) de[n] = T[k].banco; }
  const faltan = Object.keys(de).filter((n) => { const f = T[n] || Object.values(T).find((x) => x.num === n); return EMISORES[de[n]] && !(f && (f.nf === 2 || (f.nb || "") > dia(30))); }).slice(0, 6), correos: Record<string, Correo> = {}, dueno: Record<string, string> = {};
  for (const n of faltan) {
    const q = `{${EMISORES[de[n]].map((d) => `from:${d}`).join(" ")}} "${n}"`;
    const ids = [...(await F.buscar(`${q} -subject:{compra retiro transferencia deposito depósito pago}`)).slice(0, 30), ...(await F.buscar(`${q} subject:compra`)).slice(0, 3)];
    for (const c of await F.traer(ids.filter((i) => !correos[i]))) { correos[c.id] = c; if (/compra ha sido registrada/i.test(c.asunto)) dueno[c.id] = n; }
  }
  if (faltan.length) await aprenderNombres(uid, Object.values(correos), (c) => dueno[c.id], faltan);
}

/** Pagos de créditos de auto, casa, personales… y la línea de tus tarjetas. Se guardan en tu perfil; la app los une con el movimiento que ya tenías. */
async function creditosDeCorreo(uid: string, F: Fuente, vistos: Set<string>) {
  const { data: p } = await sb.from("perfiles").select("creditos,lineas").eq("user_id", uid).maybeSingle();
  const marca = (i: string) => "credito3:" + i, listo = marca("listo:" + F.pre), todo = vistos.has(listo), ids = (await F.creditos(todo ? 30 : null)).filter((i) => !vistos.has(marca(i))).slice(0, 120);
  // El historial se lee por tandas; al terminar sólo se miran los correos recientes.
  if (!ids.length) { if (!todo) await sb.from("correos").upsert({ user_id: uid, msg_id: listo, estado: "ignorado" }, { onConflict: "user_id,msg_id" }); return; }
  const correos = await F.traer(ids), avisos = correos.map((c) => leerCredito(c.de, c.asunto, c.texto, c.llegada)).filter(Boolean) as AvisoCredito[], lineas = correos.map((c) => leerLinea(c.de, c.asunto, c.texto, c.llegada)).filter(Boolean) as Linea[];
  for (const c of correos) if (esIncremento(c.de, c.asunto)) { try { const u = await F.pdf(c.id), l = u && leerIncremento(await textoPdf(u), c.llegada); if (l) lineas.push(l); else console.error("incremento sin leer", u ? "texto" : "sin pdf"); } catch (e) { console.error("incremento", String((e as Error).message)); } }
  const { error } = await sb.from("perfiles").update({ creditos: juntarCreditos(p?.creditos || {}, avisos), ...(lineas.length ? { lineas: juntarLineas(p?.lineas || [], lineas) } : {}) }).eq("user_id", uid);
  if (error) throw new Error(error.message);
  await sb.from("correos").upsert(correos.map((c) => ({ user_id: uid, msg_id: marca(c.id), estado: "ignorado" })), { onConflict: "user_id,msg_id" });
}

/** Tarjetas de los demás bancos por sus avisos: corte, pago, terminación. Se crean solas. */
async function tarjetasDeCorreo(uid: string, F: Fuente, vistos: Set<string>): Promise<number> {
  const marca = (i: string) => "tarjeta3:" + i, listo = marca("listo:" + F.pre), todo = vistos.has(listo), ids = (await F.tarjetas(todo ? 30 : 400)).filter((i) => !vistos.has(marca(i))).slice(0, 120);
  if (!ids.length) { if (!todo) await sb.from("correos").upsert({ user_id: uid, msg_id: listo, estado: "ignorado" }, { onConflict: "user_id,msg_id" }); return 0; }
  const { data: p } = await sb.from("perfiles").select("nombre,tarjetas_banco").eq("user_id", uid).maybeSingle();
  const { data: au } = await sb.auth.admin.getUserById(uid), yo = String(au?.user?.user_metadata?.full_name || au?.user?.user_metadata?.name || p?.nombre || "");
  const correos = await F.traer(ids), leidos = correos.map((c) => { const a = leerAvisoTj(c.de, c.asunto, c.texto, c.llegada, c.id, yo); return a && a.mov ? { ...a, mov: conHuella(a.mov, c.texto) } : a; }).filter(Boolean) as AvisoTj[], otros: string[] = [];
  for (const n of new Set(leidos.filter((x) => x.ajena && x.num).map((x) => x.num!))) { const { data } = await sb.from("movimientos").select("id").eq("user_id", uid).eq("tj", n).or("fmt.is.null,fmt.neq.O").limit(1); if (data?.length) otros.push(n); }
  const avisos = sinAjenas(p?.tarjetas_banco || {}, leidos, otros);
  if (avisos.length) { const { error } = await sb.from("perfiles").update({ tarjetas_banco: ponerAvisos(p?.tarjetas_banco || {}, avisos) }).eq("user_id", uid); if (error) throw new Error(error.message); }
  await aprenderNombres(uid, correos);
  const n = await guardarMovs(uid, avisos.map((x) => x.mov).filter(Boolean) as Mov[]);
  await sb.from("correos").upsert(correos.map((c) => ({ user_id: uid, msg_id: marca(c.id), estado: "ignorado" })), { onConflict: "user_id,msg_id" });
  return n;
}

/** Facturas que ya llegaron. Sólo si la persona lo encendió y dio su RFC; se guardan únicamente las que dicen ese RFC. */
async function facturasDeCorreo(uid: string, F: Fuente) {
  const { data: p } = await sb.from("perfiles").select("fiscal:ajustes->fiscal,facturas_visto").eq("user_id", uid).maybeSingle();
  // deno-lint-ignore no-explicit-any
  const fi = p?.fiscal as any, visto = (p?.facturas_visto || {}) as Record<string, string>, k = F.pre || "g", rfc = String(fi?.rfc || "").toUpperCase();
  if (!fi?.correo_on || !/^[A-ZÑ&]{3,4}\d{6}[A-Z\d]{3}$/.test(rfc)) return 0;
  const [quien, cuando] = String(visto[k] || "").split("|"), ms = quien === rfc ? Date.parse(cuando) || 0 : 0;
  if (Date.now() - ms < 50 * 60_000) return 0;
  const dias = ms ? Math.min(400, Math.ceil((Date.now() - ms) / 864e5) + 2) : 400, n = await guardarXml(sb, uid, rfc, await F.xmls(dias), "correo");
  await sb.from("perfiles").update({ facturas_visto: { ...visto, [k]: `${rfc}|${new Date().toISOString()}` } }).eq("user_id", uid);
  await comprobar(sb, uid, 10);
  return n;
}

/** De dónde salen los correos: Gmail u otro buzón (iCloud, Yahoo, Outlook…). Lo demás es igual para todos. */
interface Fuente { pre: string; completo: boolean; listar(dias: number | null): Promise<string[]>; otros(): Promise<string[]>; creditos(dias: number | null): Promise<string[]>; tarjetas(dias: number): Promise<string[]>; buscar?(q: string): Promise<string[]>; traer(ids: string[]): Promise<Correo[]>; pdf(id: string): Promise<Uint8Array | null>; xmls(dias: number): Promise<string[]>; listo(): Promise<void>; cerrar(): void }
const varias = async (at: string, qs: string[]) => { const ids: string[] = []; for (const q of qs) ids.push(...await listarIds(at, q)); return ids; };
const deGmail = (uid: string, at: string, completo: boolean): Fuente => ({
  pre: "", completo, buscar: (q) => listarIds(at, q), listar: (d) => varias(at, consultasGmail(d)), otros: () => varias(at, CONSULTAS_OTROS), creditos: (d) => listarIds(at, CONSULTA_CREDITOS + (d ? ` newer_than:${d}d` : "")), tarjetas: async (d) => [...new Set(await varias(at, CONSULTAS_TJ.map((q) => `${q} newer_than:${d}d`)))], traer: (ids) => traer(at, ids), pdf: (id) => pdfDe(at, id), xmls: async (d) => xmlDeGmail(at, (await idsXmlGmail(at, d)).slice(0, 250)),
  listo: async () => { await sb.from("perfiles").update({ historial_completo: true }).eq("user_id", uid); }, cerrar: () => {},
});
const deBuzon = (f: FilaBuzon, b: Buzon): Fuente => ({
  pre: f.id.slice(0, 8) + ":", completo: f.historial_completo,
  listar: (d) => b.listar(["santander"], d), otros: () => b.listar(["notificaciones@banamex.com", "clientes@bbva.mx"], f.historial_completo ? 30 : null), creditos: (d) => b.listar(Object.values(PRESTAN).flat(), d || 90), tarjetas: (d) => b.listar(DOMINIOS_TJ, d), traer: (ids) => b.traer(ids), pdf: async (id) => (await b.bajar(id))?.pdf || null, xmls: async (d) => (await b.xmls(d)).map(deBytes),
  listo: async () => { await sb.from("cuentas_correo").update({ historial_completo: true }).eq("id", f.id); }, cerrar: () => b.cerrar(),
});

async function sincronizarUsuario(uid: string, lote: number) {
  const [{ data: p }, { data: bz }] = await Promise.all([
    sb.from("perfiles").select("historial_completo,gmail_conectado").eq("user_id", uid).maybeSingle(),
    sb.from("cuentas_correo").select("*").eq("user_id", uid).neq("estado", "reconectar").order("creado"),
  ]);
  const at = p?.gmail_conectado || !bz?.length ? await accesoGmail(sb, uid) : null, tot = { nuevos: 0, pendientes: 0, revisados: 0, total_correos: 0 };
  let leidas = 0, falla = "";
  const suma = (r: typeof tot) => { leidas++; for (const k of Object.keys(tot) as (keyof typeof tot)[]) tot[k] += r[k]; };
  if (at) suma(await leerFuente(uid, deGmail(uid, at, !!p?.historial_completo), lote));
  for (const f of (bz || []) as FilaBuzon[]) {
    let F: Fuente | null = null;
    try {
      F = deBuzon(f, await abrirBuzon(sb, f)); suma(await leerFuente(uid, F, Math.min(lote, 50)));
      await sb.from("cuentas_correo").update({ estado: "ok", ultima_sync: new Date().toISOString() }).eq("id", f.id);
    } catch (e) {
      falla = String((e as Error).message || e); console.error("buzón", f.tipo, falla);
      await sb.from("cuentas_correo").update({ estado: (e as { clave?: boolean }).clave ? "reconectar" : "falla" }).eq("id", f.id);
    } finally { F?.cerrar(); }
  }
  if (!leidas) return bz?.length ? { ...tot, error: "buzon" } : { ...tot, error: "reconectar" };
  // Avisos de dinero que siguen sin entenderse: la app los enseña con su enlace a Gmail.
  const { data: faltan } = await sb.from("correos").select("msg_id").eq("user_id", uid).eq("estado", "no").limit(40);
  const sinLeer = faltan?.length || 0;
  await sb.from("perfiles").update({ ultima_sync: new Date().toISOString(), sync_pendientes: tot.pendientes, sync_estado: sinLeer ? `sin_leer:${sinLeer}:${faltan!.map((x) => x.msg_id).filter((x) => !x.includes(":")).slice(0, 10).join(",")}` : "ok", ...(at ? { gmail_conectado: true } : {}) }).eq("user_id", uid);
  return tot;
}

async function leerFuente(uid: string, F: Fuente, lote: number) {
  // Hasta terminar el historial completo se lista todo; después, sólo los días recientes.
  let dias: number | null = null;
  if (F.completo) {
    const { data: ult } = await sb.from("movimientos").select("f").eq("user_id", uid).order("f", { ascending: false }).limit(1);
    dias = ult?.length ? Math.max(10, Math.ceil((Date.now() - Date.parse(ult[0].f)) / 864e5) + 4) : 30;
  }
  const ids = await F.listar(dias);
  // Los que no se entendieron se vuelven a intentar siempre, aunque ya sean viejos.
  const { data: noLeidos } = await sb.from("correos").select("msg_id").eq("user_id", uid).eq("estado", "no").limit(40);
  const vistos = await todosLosVistos(uid);
  const nuevos = [...new Set([...ids, ...(noLeidos || []).map((x) => x.msg_id as string).filter((x) => (F.pre ? x.startsWith(F.pre) : !x.includes(":")))])].filter((i) => !vistos.has(i));
  const tanda = nuevos.slice(0, lote);
  const correos = await F.traer(tanda);

  const movs: Mov[] = [];
  const estados: { user_id: string; msg_id: string; estado: string }[] = [];
  // Algunos correos dan sólo 3 dígitos de la cuenta («750»): se completan con tus cuentas conocidas.
  const { data: ctas } = await sb.from("movimientos").select("tj").eq("user_id", uid).in("tipo", ["transferencia", "deposito"]).order("f", { ascending: false }).limit(500);
  const cuentas = [...new Set((ctas || []).map((x) => x.tj as string).filter((x) => x?.length === 4))];
  for (const c of correos) {
    const leido = parsear(c.texto, c.id, c.asunto, c.llegada, c.de), m = leido && conHuella(leido, c.texto);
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
  try { const tjs = new Map(movs.map((m) => [m.id, m.tj])); await aprenderNombres(uid, correos, (c) => tjs.get(c.id)); } catch (e) { console.error("nombres", String(e)); }

  const pendientes = Math.max(0, nuevos.length - correos.length);
  if (!pendientes) {
    try { nuevosMovs += await otrosBancos(uid, F, vistos); } catch (e) { console.error("otros bancos", String(e)); }
    try { await creditosDeCorreo(uid, F, vistos); } catch (e) { console.error("créditos", String(e)); }
    try { nuevosMovs += await tarjetasDeCorreo(uid, F, vistos); } catch (e) { console.error("tarjetas", String(e)); }
    try { await nombrarTarjetas(uid, F); } catch (e) { console.error("nombrar", String(e)); }
    try { await facturasDeCorreo(uid, F); } catch (e) { console.error("facturas", String(e)); }
    await sb.rpc("revisar_sin_confirmar", { uid });
  }
  if (dias === null && pendientes === 0) await F.listo();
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
      const { data: conB } = await sb.from("cuentas_correo").select("user_id").neq("estado", "reconectar").limit(2000), ids = [...new Set((conB || []).map((x) => x.user_id))];
      const { data: us } = await sb.from("perfiles").select("user_id").or(`gmail_conectado.eq.true${ids.length ? `,user_id.in.(${ids.join(",")})` : ""}`).order("ultima_sync", { ascending: true, nullsFirst: true });
      const hechos: unknown[] = [], cola = [...(us || [])];
      // De cuatro en cuatro y empezando por quien lleva más tiempo sin leerse: si no caben todos, siguen en la próxima.
      await Promise.all(Array.from({ length: 4 }, async () => {
        while (cola.length && Date.now() - t0 < 100_000) {
          const u = cola.shift()!;
          try {
            const r = await sincronizarUsuario(u.user_id, 60);
            if (!("error" in r) && r.nuevos) await clasificarUsuario(u.user_id); // sin IA: queda para la noche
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
