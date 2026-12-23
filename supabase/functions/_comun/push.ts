// Avisos push cifrados (RFC 8291) y firmados (VAPID, RFC 8292), sin librerías.
type B = Uint8Array<ArrayBuffer>;
const T = new TextEncoder();
export const b64 = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b as ArrayBuffer))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export const deB64 = (s: string): B => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const junta = (...L: Uint8Array[]): B => { const r = new Uint8Array(L.reduce((a, x) => a + x.length, 0)); let i = 0; for (const x of L) { r.set(x, i); i += x.length; } return r; };
async function hkdf(sal: B, llave: B, info: B, n: number): Promise<B> {
  const k = await crypto.subtle.importKey("raw", llave, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: sal, info }, k, n * 8));
}
/** Llave privada P-256 desde sus piezas: d y el punto público sin comprimir. */
const privada = (d: string, pub: B, uso: "ECDH" | "ECDSA") => crypto.subtle.importKey("jwk", { kty: "EC", crv: "P-256", d, x: b64(pub.slice(1, 33)), y: b64(pub.slice(33)) }, { name: uso, namedCurve: "P-256" }, false, uso === "ECDH" ? ["deriveBits"] : ["sign"]);

/** `fijo` sólo lo usan las pruebas, para comparar con el ejemplo del estándar. */
export async function cifrar(texto: string, p256dh: string, auth: string, fijo?: { sal: B; d: string; pub: B }): Promise<B> {
  const suya = deB64(p256dh), sal = fijo?.sal ?? crypto.getRandomValues(new Uint8Array(16));
  let mia: B, clave: CryptoKey;
  if (fijo) { mia = fijo.pub; clave = await privada(fijo.d, mia, "ECDH"); } else {
    const p = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]) as CryptoKeyPair;
    mia = new Uint8Array(await crypto.subtle.exportKey("raw", p.publicKey)); clave = p.privateKey;
  }
  const publica = await crypto.subtle.importKey("raw", suya, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const comun = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: publica }, clave, 256));
  const ikm = await hkdf(deB64(auth), comun, junta(T.encode("WebPush: info\0"), suya, mia), 32);
  const cek = await hkdf(sal, ikm, junta(T.encode("Content-Encoding: aes128gcm\0")), 16), nonce = await hkdf(sal, ikm, junta(T.encode("Content-Encoding: nonce\0")), 12);
  const k = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const c = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, k, junta(T.encode(texto), new Uint8Array([2]))));
  return junta(sal, new Uint8Array([0, 0, 16, 0, mia.length]), mia, c);
}
export async function firmar(destino: string, d: string, pub: string, contacto: string, ahora = Date.now()): Promise<string> {
  const p = (x: unknown) => b64(T.encode(JSON.stringify(x)));
  const t = `${p({ typ: "JWT", alg: "ES256" })}.${p({ aud: new URL(destino).origin, exp: Math.floor(ahora / 1000) + 12 * 3600, sub: contacto })}`;
  const f = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, await privada(d, deB64(pub), "ECDSA"), T.encode(t));
  return `vapid t=${t}.${b64(f)}, k=${pub}`;
}
/** Sólo los servicios de avisos de los navegadores: la dirección la manda el teléfono y no puede apuntar a otro lado. */
export function esBuzon(u: string): boolean {
  try { const x = new URL(u); return x.protocol === "https:" && !x.port && !x.username && /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com)$/.test(x.hostname); } catch { return false; }
}
export async function enviar(b: { endpoint: string; p256dh: string; auth: string }, dato: unknown, llaves: { d: string; pub: string; contacto: string }): Promise<number> {
  if (!esBuzon(b.endpoint)) return 410;
  const r = await fetch(b.endpoint, { method: "POST", redirect: "error", signal: AbortSignal.timeout(15000), body: await cifrar(JSON.stringify(dato), b.p256dh, b.auth),
    headers: { TTL: "43200", Urgency: "normal", "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", Authorization: await firmar(b.endpoint, llaves.d, llaves.pub, llaves.contacto) } });
  await r.body?.cancel();
  return r.status;
}
/** Lo que toca avisar hoy, ya recortado (lo escribió el teléfono de la persona). */
export function deHoy(items: unknown, hoy: string): { t: string; c: string }[] {
  return (Array.isArray(items) ? items : []).filter((x) => x && x.f === hoy && typeof x.t === "string").slice(0, 3).map((x) => ({ t: x.t.slice(0, 80), c: String(x.c ?? "").slice(0, 200) }));
}
