/* Mis Finanzas — otras formas de entrar: llave del teléfono (Face ID, huella o PIN) y código por correo.
   La llave nunca sale del teléfono: aquí sólo pasa la firma que Supabase comprueba. */
'use strict';
const SIN_CORREO = '@cuenta.invalid';
const cuentaSinCorreo = () => !!(E.usuario && String(E.usuario.email || '').endsWith(SIN_CORREO));
const hayLlaves = () => !!(window.PublicKeyCredential && navigator.credentials);
const LLAVE = /iPhone|iPad|iPod/.test(navigator.userAgent) ? 'Face ID o Touch ID' : /Android/.test(navigator.userAgent) ? 'tu huella o rostro' : 'huella, rostro o PIN';

const aBytes = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const aTexto = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

async function llaves(metodo, ruta, cuerpo) {
  const { data: { session } } = await sb.auth.getSession();
  const r = await fetch(`${SUPA_URL}/auth/v1/passkeys${ruta}`, {
    method: metodo, headers: { 'Content-Type': 'application/json', apikey: SUPA_ANON, Authorization: `Bearer ${session ? session.access_token : SUPA_ANON}` },
    body: cuerpo ? JSON.stringify(cuerpo) : undefined,
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error({ webauthn_credential_not_found: 'Esa llave ya no abre ninguna cuenta. Bórrala de tus contraseñas y entra de otra forma.', webauthn_credential_exists: 'Este dispositivo ya tiene su llave.', too_many_passkeys: 'Ya tienes el máximo de llaves. Quita una para agregar otra.' }[j.error_code || j.code] || 'No se pudo comprobar. Intenta otra vez.'); e.code = j.error_code || j.code; throw e; }
  return j;
}
// El reto se pide ANTES del toque: el iPhone sólo abre Face ID si responde al instante.
let reto = null;
async function pedirReto(ruta) {
  reto = null;
  const j = await llaves('POST', `/${ruta}/options`, {}), o = j.options.publicKey || j.options;
  const cred = (x) => ({ ...x, id: aBytes(x.id) });
  const pk = { ...o, challenge: aBytes(o.challenge) };
  if (o.user) pk.user = { ...o.user, id: aBytes(o.user.id) };
  if (o.excludeCredentials) pk.excludeCredentials = o.excludeCredentials.map(cred);
  if (o.allowCredentials) pk.allowCredentials = o.allowCredentials.map(cred);
  reto = { ruta, id: j.challenge_id, pk, t: Date.now() };
  return reto;
}
const retoListo = async (ruta) => (reto && reto.ruta === ruta && Date.now() - reto.t < 240000 ? reto : pedirReto(ruta));

async function crearLlave(nombre) {
  const r = await retoListo('registration');
  const visible = nombre || (cuentaSinCorreo() ? 'Mi cuenta' : E.usuario && E.usuario.email) || 'Mi cuenta';
  r.pk.user = { ...r.pk.user, name: visible, displayName: visible };
  const c = await navigator.credentials.create({ publicKey: r.pk });
  reto = null;
  return llaves('POST', '/registration/verify', { challenge_id: r.id, credential: {
    id: c.id, rawId: c.id, type: 'public-key', clientExtensionResults: c.getClientExtensionResults(), authenticatorAttachment: c.authenticatorAttachment || undefined,
    response: { attestationObject: aTexto(c.response.attestationObject), clientDataJSON: aTexto(c.response.clientDataJSON), transports: c.response.getTransports ? c.response.getTransports() : undefined } } });
}
async function entrarConLlave() {
  const r = await retoListo('authentication');
  const c = await navigator.credentials.get({ publicKey: r.pk });
  reto = null;
  const s = await llaves('POST', '/authentication/verify', { challenge_id: r.id, credential: {
    id: c.id, rawId: c.id, type: 'public-key', clientExtensionResults: c.getClientExtensionResults(), authenticatorAttachment: c.authenticatorAttachment || undefined,
    response: { authenticatorData: aTexto(c.response.authenticatorData), clientDataJSON: aTexto(c.response.clientDataJSON), signature: aTexto(c.response.signature), userHandle: c.response.userHandle ? aTexto(c.response.userHandle) : undefined } } });
  const t = s.session || s;
  const { error } = await sb.auth.setSession({ access_token: t.access_token, refresh_token: t.refresh_token });
  if (error) throw error;
}
const cancelo = (e) => ['NotAllowedError', 'AbortError'].includes(e && e.name);

/* ── Hojas ──────────────────────────────────────────────────────────────── */
const errorHoja = (id = 'lvError') => `<p id="${id}" class="sube" role="alert" hidden style="margin:12px 0 0"></p>`;
const decirError = (t, id = 'lvError') => { const p = $(`#${id}`); if (p) { p.textContent = t; p.hidden = !t; } else if (t) avisar(t); };
const ocupado = async (b, fn) => { if (b.disabled) return; b.disabled = true; decirError(''); try { await fn(); } catch (e) { decirError(cancelo(e) ? 'No se completó. Puedes intentarlo otra vez.' : e.message || 'Intenta otra vez.'); } finally { b.disabled = false; } };

function hojaFormas() {
  if (!hayLlaves()) { avisar('Este navegador no lo permite. Abre la app en Safari o Chrome.'); return; }
  pedirReto('authentication').catch(() => {});
  abrirHoja(`${cabHoja(`Entrar con ${LLAVE}`)}
    <p class="texto-2" style="margin-top:0">Sin contraseña y sin dar tu correo. Tu rostro o huella nunca sale de este dispositivo.</p>
    <button class="btn primario ancho" data-acc="llaveNueva">Crear cuenta nueva</button>
    <button class="btn ancho" style="margin-top:10px" data-acc="llaveEntrar">Ya tengo cuenta</button>${errorHoja()}
    <p class="texto-3 peq" style="margin:14px 0 0">¿Ya usas Google aquí? Entra con Google y agrega ${LLAVE} en tu cuenta; así no quedan dos separadas.</p>`);
}
function hojaLlaveNueva() {
  abrirHoja(`${cabHoja('Crea tu cuenta')}
    <label class="campo"><span>¿Cómo te llamas?</span><input id="lvNombre" maxlength="40" autocomplete="given-name" placeholder="Tu nombre"></label>
    <button class="btn primario ancho" data-acc="llaveCuenta">Continuar</button>${errorHoja()}`);
  setTimeout(() => $('#lvNombre') && $('#lvNombre').focus(), 250);
}
/* La cuenta ya existe pero nadie podría volver a abrirla: falta su llave. */
function pantallaPonerLlave() {
  $('#barra').hidden = true; $('#fab').hidden = true;
  $('#app').classList.add('sin-barra');
  $('#app').innerHTML = `<div class="bloqueo"><img class="logo" src="icono.svg?v=28" alt="">
    <h1>Protege tu cuenta</h1><p>Guarda tu llave con ${LLAVE}. Con ella vuelves a entrar aquí y en tus otros dispositivos con la misma cuenta de Apple o Google.</p>
    <button class="btn primario ancho" data-acc="llaveGuardar">Guardar mi llave</button>${errorHoja()}
    <button class="btn ancho liso" data-acc="llaveDejar">Cancelar y borrar esta cuenta</button></div>`;
  pedirReto('registration').catch(() => {});
}
const puedeEntrar = (x) => (x.tipo === 'microsoft' ? /@(outlook|hotmail|live|msn)\./i.test(x.correo) : /@((icloud|me|mac|ymail|rocketmail|aol|zoho|zohomail|fastmail)\.com|yahoo\.[a-z.]+|gmx\.(com|net|es)|fastmail\.fm|prodigy\.net\.mx)$/i.test(x.correo));
async function hojaMisLlaves() {
  abrirHoja(`${cabHoja('Formas de entrar')}<div id="lvLista"><p class="texto-3">Cargando…</p></div>`);
  pedirReto('registration').catch(() => {});
  try {
    const l = await llaves('GET', ''), lista = Array.isArray(l) ? l : l.passkeys || [];
    E.nLlaves = lista.length;
    const caja = $('#lvLista'); if (!caja) return;
    const unica = cuentaSinCorreo() && lista.length === 1;
    caja.innerHTML = `<div class="tarjeta plana lista-aj">
      ${cuentaSinCorreo() ? `<button class="item" data-acc="vincularGoogle"><span class="g-ic">${ICONO_G}</span><span class="cuerpo">Google<div class="texto-3 peq">Agrega otra forma de recuperar tu cuenta</div></span><span class="valor">Agregar</span></button>`
        : `<div class="item"><span class="g-ic">${ic('i-candado')}</span><span class="cuerpo">Tu correo<div class="texto-3 peq">${esc(E.usuario.email || '')}</div></span></div>`}
      ${E.buzones.filter((x) => x.correo !== String(E.usuario.email || '').toLowerCase() && puedeEntrar(x)).map((x) => `<button class="item" data-acc="entraCorreo" data-id="${esc(x.id)}" aria-pressed="${!!x.entra}">${ic('i-correo')}<span class="cuerpo">${esc(x.correo)}<div class="texto-3 peq">Entrar también con este correo</div></span><span class="sw ${x.entra ? 'on' : ''}"></span></button>`).join('')}
      ${lista.map((k) => `<div class="item">${ic('i-check')}<span class="cuerpo">${esc(k.friendly_name || 'Llave')}<div class="texto-3 peq">${k.last_used_at ? `Usada ${esc(haceCuanto(k.last_used_at))}` : `Creada ${esc(haceCuanto(k.created_at))}`}</div></span>${unica ? '' : `<button class="icono-btn liso" data-acc="llaveQuitar" data-id="${esc(k.id)}" aria-label="Quitar esta llave">${ic('i-papelera')}</button>`}</div>`).join('')}</div>
      ${hayLlaves() ? `<button class="btn primario ancho" style="margin-top:16px" data-acc="llaveAgregar">Agregar ${LLAVE}</button>` : ''}${errorHoja()}
      ${unica ? '<p class="texto-3 peq" style="margin:14px 0 0">Es tu única forma de entrar. Agrega Google o una llave en otro dispositivo por si lo pierdes.</p>' : ''}`;
  } catch (e) { const c = $('#lvLista'); if (c) c.innerHTML = `<p class="sube">${esc(e.message)}</p>`; }
}

/* ── Código por correo ──────────────────────────────────────────────────── */
function hojaCorreo() {
  abrirHoja(`${cabHoja('Entrar con tu correo')}
    <label class="campo"><span>Tu correo</span><input id="coCorreo" type="email" inputmode="email" autocomplete="email" placeholder="nombre@correo.com"></label>
    <button class="btn primario ancho" data-acc="codigoPedir">Mandarme un código</button>${errorHoja()}`);
  setTimeout(() => $('#coCorreo') && $('#coCorreo').focus(), 250);
}
function hojaCodigo(correo) {
  E.correoCodigo = correo;
  abrirHoja(`${cabHoja('Escribe el código')}
    <p class="texto-2" style="margin-top:0">Lo mandamos a <b>${esc(correo)}</b>. Si no llega, revisa el correo no deseado.</p>
    <label class="campo"><span>Código</span><input id="coCodigo" inputmode="numeric" autocomplete="one-time-code" maxlength="10" style="font-size:24px;height:58px;letter-spacing:.12em"></label>
    <button class="btn primario ancho" data-acc="codigoEntrar">Entrar</button>${errorHoja()}`);
  setTimeout(() => $('#coCodigo') && $('#coCodigo').focus(), 250);
}
/* ── Outlook, iCloud, Yahoo…: el mismo paso abre la cuenta y conecta el correo ── */
const miGmail = () => { const c = String((E.usuario && E.usuario.email) || ''); return /@(gmail|googlemail)\.com$/i.test(c) ? c : ''; };
// La dirección de Microsoft se pide desde antes: en el iPhone la ventana sólo abre si responde al toque.
let msListo = null;
const prepararMs = () => llamar('entrar', { accion: 'msUrl' }).then((r) => { msListo = r.url ? { ...r, t: Date.now() } : null; return msListo; }).catch(() => null);
async function entrarConMs() {
  if (!msListo || Date.now() - msListo.t > 480000) { await prepararMs(); if (!msListo) { avisar('Microsoft no respondió. Intenta otra vez.'); return; } }
  const { estado, url } = msListo; msListo = null;
  guardar('mf_ms', estado); guardar('mf_pareo_t', String(Date.now()));
  if (esApp()) { guardar('mf_pareo', estado); if (window.open(url, '_blank')) return esperarPase(estado); }
  location.href = url;
}
async function abrirPase(r) {
  const { error } = await sb.auth.verifyOtp({ token_hash: r.token_hash, type: 'magiclink' });
  if (error) throw error;
  location.replace(location.pathname);
}
function hojaEntrarOtro() {
  const f = (v, n, d) => `<button class="fila" data-acc="coForma" data-v="${v}" data-entrar="1"><span class="cat-ic" style="--c:var(--dato)">${ic('i-correo')}</span><span class="cuerpo"><span class="t1">${n}</span><span class="t2">${d}</span></span>${ic('i-der')}</button>`;
  abrirHoja(`${cabHoja('Entrar con tu correo')}<p class="texto-2" style="margin-top:0">Entras y queda conectado: leo <b>sólo</b> los avisos de tus bancos.</p>
    <div class="tarjeta plana lisa">${Object.entries(CORREOS).map(([k, c]) => f(k, c.n, k === 'otro' ? 'AOL, Zoho, GMX o Fastmail' : c.d)).join('')}</div>
    <p class="texto-3 peq" style="margin:14px 2px 0">¿El de tu trabajo o tu propio dominio? Entra con Google o con ${LLAVE} y conéctalo adentro.</p>`);
}

/* El botón de correo sólo aparece si el servidor puede mandarlos. */
function verFormas() {
  llamar('entrar', { accion: 'formas' }).then((r) => { const b = $('#btnCorreo'), m = $('#btnMs'); if (b) b.hidden = !r.correo; if (m) m.hidden = !r.ms; if (r.ms) prepararMs(); }).catch(() => {});
}

const ACC_ENTRAR = {
  formas: hojaFormas,
  llaveNueva: hojaLlaveNueva,
  llaveEntrar: (d, b) => ocupado(b, async () => {
    try { await entrarConLlave(); } catch (e) {
      if (cancelo(e)) { pedirReto('authentication').catch(() => {}); throw new Error('No se encontró una llave o cancelaste. Si es tu primera vez, toca «Crear cuenta nueva».'); }
      throw e;
    }
    location.replace(location.pathname);
  }),
  llaveCuenta: (d, b) => ocupado(b, async () => {
    const nombre = $('#lvNombre').value.trim();
    if (!nombre) { $('#lvNombre').focus(); throw new Error('Escribe tu nombre.'); }
    const r = await llamar('entrar', { accion: 'nueva', nombre });
    const { data, error } = await sb.auth.verifyOtp({ token_hash: r.token_hash, type: 'magiclink' });
    if (error) throw error;
    E.usuario = data.user; guardar('mf_nombre', nombre); guardar('mf_falta_llave', data.user.id);
    cerrarHoja(); pantallaPonerLlave();
  }),
  llaveGuardar: (d, b) => ocupado(b, async () => {
    try { await crearLlave(leer('mf_nombre')); } catch (e) { pedirReto('registration').catch(() => {}); throw e; }
    guardar('mf_falta_llave', null); guardar('mf_nombre', null);
    location.replace(location.pathname);
  }),
  llaveDejar: (d, b) => ocupado(b, async () => {
    await llamar('borrar-cuenta'); await sb.auth.signOut();
    guardar('mf_falta_llave', null); guardar('mf_nombre', null);
    location.replace(location.pathname);
  }),
  misLlaves: hojaMisLlaves,
  llaveAgregar: (d, b) => ocupado(b, async () => {
    try { await crearLlave(); } catch (e) {
      pedirReto('registration').catch(() => {});
      throw e.name === 'InvalidStateError' ? new Error('Este dispositivo ya tiene su llave.') : e;
    }
    guardar('mf_no_llave', '1'); avisar('Listo: la próxima vez entra con tu llave'); hojaMisLlaves();
  }),
  llaveQuitar: async (d) => {
    if (!confirm('¿Quitar esta llave? Ya no podrás entrar con ella.')) return;
    try { await llaves('DELETE', `/${d.id}`); hojaMisLlaves(); } catch (e) { avisar(e.message); }
  },
  noLlave: () => { guardar('mf_no_llave', '1'); repintar(); avisar('Lo encuentras en tu cuenta'); },
  vincularGoogle: () => entrarConGoogle(false),
  correo: hojaCorreo, entrarOtro: hojaEntrarOtro, entrarMs: () => entrarConMs(),
  entraCorreo: (d, b) => ocupado(b, async () => { const x = E.buzones.find((y) => y.id === d.id); if (!x) return; await llamar('correo', { accion: 'entra', id: x.id, v: !x.entra }); x.entra = !x.entra; b.setAttribute('aria-pressed', x.entra); b.querySelector('.sw').classList.toggle('on', x.entra); guardarCopia(); avisar(x.entra ? `Ya puedes entrar con ${x.correo}` : 'Ese correo ya no abre tu cuenta'); }),
  codigoPedir: (d, b) => ocupado(b, async () => {
    const correo = $('#coCorreo').value.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(correo)) throw new Error('Revisa tu correo.');
    await llamar('entrar', { accion: 'codigo', correo });
    hojaCodigo(correo);
  }),
  codigoEntrar: (d, b) => ocupado(b, async () => {
    const { error } = await sb.auth.verifyOtp({ email: E.correoCodigo, token: $('#coCodigo').value.replace(/\D/g, ''), type: 'email' });
    if (error) throw new Error('El código no coincide o ya venció.');
    location.replace(location.pathname);
  }),
  confirmarPase: (d, b) => ocupado(b, async () => { const p = E.paseGoogle; E.paseGoogle = null; if (!p) return; await llamar('entrar', p); pantallaVuelveALaApp(); }),
  negarPase: () => { E.paseGoogle = null; pantallaBloqueo('No se abrió nada. Si no fuiste tú, puedes cerrar esta página.'); },
};
