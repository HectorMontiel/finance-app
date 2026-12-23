import test from "node:test";
import assert from "node:assert/strict";
import { b64, cifrar, deB64, deHoy, esBuzon, firmar } from "../supabase/functions/_comun/push.ts";

const UA = "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4", AUTH = "BTBZMqHH6r4Tts7J_aSIgg";
test("cifra igual que el ejemplo del estándar (RFC 8291, apéndice A)", async () => {
  const r = await cifrar("When I grow up, I want to be a watermelon", UA, AUTH, { sal: deB64("DGv6ra1nlYgDCS1FRnbzlw"), d: "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw", pub: deB64("BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8") });
  assert.equal(b64(r), "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN");
});
test("la firma se comprueba con la llave pública", async () => {
  const p = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]) as CryptoKeyPair;
  const pub = b64(await crypto.subtle.exportKey("raw", p.publicKey)), d = (await crypto.subtle.exportKey("jwk", p.privateKey)).d!;
  const h = await firmar("https://web.push.apple.com/abc", d, pub, "https://ejemplo.mx"), t = h.match(/t=([^,]+)/)![1].split(".");
  assert.ok(await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, p.publicKey, deB64(t[2]), new TextEncoder().encode(`${t[0]}.${t[1]}`)));
  assert.equal(JSON.parse(atob(t[1])).aud, "https://web.push.apple.com");
});
test("sólo se manda a los servicios de avisos", () => {
  for (const u of ["https://fcm.googleapis.com/fcm/send/x", "https://web.push.apple.com/x", "https://updates.push.services.mozilla.com/wpush/v2/x", "https://wns2-by3p.notify.windows.com/w/?token=x"]) assert.ok(esBuzon(u), u);
  for (const u of ["http://fcm.googleapis.com/x", "https://fcm.googleapis.com.malo.mx/x", "https://169.254.169.254/", "https://localhost/x", "https://a:b@fcm.googleapis.com/", "https://fcm.googleapis.com:8443/x", "nada"]) assert.ok(!esBuzon(u), u);
});
test("la agenda sólo da lo de hoy y recortado", () => {
  assert.deepEqual(deHoy([{ f: "2026-12-23", t: "a", c: "b" }, { f: "2026-12-24", t: "x" }, null, 3], "2026-12-23"), [{ t: "a", c: "b" }]);
  assert.deepEqual(deHoy("nada", "2026-12-23"), []);
});
