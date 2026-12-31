/* Mis Finanzas — pantallas y estado. Los datos vienen de Supabase; cada quien sólo ve lo suyo (RLS). */
'use strict';

const VERSION = '6.0';

/* ── Categorías ─────────────────────────────────────────────────────────── */
const CATS = {
  super:           { n: 'Súper',            c: '#1baf7a' },
  comida:          { n: 'Comida fuera',     c: '#eb6834' },
  transporte:      { n: 'Transporte',       c: '#2a78d6' },
  suscripciones:   { n: 'Suscripciones',    c: '#6250d6' },
  entretenimiento: { n: 'Diversión',        c: '#e0679a' },
  apuestas:        { n: 'Apuestas',         c: '#e34948' },
  salud:           { n: 'Salud',            c: '#0f8a3c' },
  servicios:       { n: 'Servicios',        c: '#d99400' },
  creditos:        { n: 'Créditos',         c: '#0b7a75' },
  compras:         { n: 'Compras',          c: '#a0662b' },
  viajes:          { n: 'Viajes',           c: '#0e9bb5' },
  transferencias:  { n: 'Transferencias',   c: '#64748b' },
  efectivo:        { n: 'Efectivo',         c: '#6b8e23' },
  otros:           { n: 'Sin clasificar',   c: '#94a3b8' },
  ingreso:         { n: 'Ingreso',          c: '#15803d' },
  propias:         { n: 'Entre mis cuentas', c: '#8b8a85' },
};
const CATS_GASTO = ['super', 'comida', 'transporte', 'suscripciones', 'entretenimiento', 'apuestas', 'salud',
  'servicios', 'creditos', 'compras', 'viajes', 'transferencias', 'efectivo', 'otros', 'propias'];
const CATS_INGRESO = ['ingreso', 'propias'];

// Qué es exactamente cada gasto, dentro de su categoría (mismos textos que usa la función «sincronizar»)
const SUBS = {
  super: ['supermercado', 'conveniencia', 'mayoreo', 'mercado o tienda local', 'panadería o carnicería'],
  comida: ['restaurante', 'bar o antro', 'café', 'comida rápida', 'taquería o antojitos', 'a domicilio', 'postres'],
  transporte: ['gasolina', 'apps de viaje', 'estacionamiento', 'casetas', 'transporte público', 'mantenimiento de auto'],
  suscripciones: ['streaming', 'música', 'software o IA', 'gimnasio', 'otra suscripción'],
  entretenimiento: ['cine', 'eventos y conciertos', 'videojuegos', 'actividades y paseos'],
  apuestas: ['apuestas deportivas', 'casino'],
  salud: ['farmacia', 'médico', 'dentista', 'laboratorio', 'óptica'],
  servicios: ['luz, agua o gas', 'teléfono e internet', 'renta y hogar', 'seguros', 'escuela', 'gobierno', 'cuidado personal', 'lavandería', 'comisiones e intereses'],
  creditos: ['crédito de auto', 'crédito de casa', 'préstamo personal', 'crédito de nómina', 'crédito de tienda', 'crédito educativo', 'crédito'],
  compras: ['ropa y calzado', 'electrónica', 'hogar y ferretería', 'tienda en línea', 'departamental', 'regalos y flores', 'mascotas', 'belleza'],
  viajes: ['hospedaje', 'vuelos', 'agencia o tour'],
};

/* ── Utilidades ─────────────────────────────────────────────────────────── */
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ic = (id, extra = '') => `<svg ${extra}><use href="#${id}"/></svg>`;
const fmtMX = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', minimumFractionDigits: 0, maximumFractionDigits: 0 });
const fmtMX2 = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', minimumFractionDigits: 2 });
// Modo discreto: con el ojo cerrado, toda cantidad se pinta igual.
const TAPADO = '$ ••••';
const fmt = (v) => E.discreto ? TAPADO : fmtMX.format(Math.round(v || 0)).replace('MX$', '$');
const fmt2 = (v) => E.discreto ? TAPADO : fmtMX2.format(v || 0).replace('MX$', '$');
const fmtK = (v) => E.discreto ? '$••' : (Math.abs(v) >= 10000 ? '$' + Math.round(v / 1000) + 'k' : Math.abs(v) >= 1000 ? '$' + (v / 1000).toFixed(1).replace('.0', '') + 'k' : '$' + Math.round(v));
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const MESES_L = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const DIAS_L = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const pad = (n) => String(n).padStart(2, '0');
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fecha = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d || 1); };
const sumaDias = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const difDias = (a, b) => Math.round((fecha(iso(b)) - fecha(iso(a))) / 864e5);
const hoy = () => fecha(iso(new Date()));
const fDia = (s) => { const d = fecha(s); return `${DIAS[d.getDay()]} ${d.getDate()} ${MESES[d.getMonth()]}`; };
const fDiaLargo = (s) => { const d = fecha(s); const a = d.getFullYear() !== new Date().getFullYear() ? ` de ${d.getFullYear()}` : ''; return `${DIAS_L[d.getDay()]} ${d.getDate()} de ${MESES_L[d.getMonth()]}${a}`; };
const fMes = (k) => { const [y, m] = k.split('-').map(Number); return `${MESES_L[m - 1]} ${y}`; };
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const mesDe = (s) => s.slice(0, 7);
const mesMas = (k, n) => { const [y, m] = k.split('-').map(Number); const d = new Date(y, m - 1 + n, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
const suma = (arr) => arr.reduce((a, m) => a + m.m, 0);
const leer = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const guardar = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* sin almacenamiento */ } };
const esApp = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const esAndroid = () => /Android/.test(navigator.userAgent);
const esIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent);
const haceCuanto = (isoTxt) => {
  const min = Math.round((Date.now() - new Date(isoTxt)) / 60000);
  if (min < 2) return 'hace un momento';
  if (min < 60) return `hace ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `hace ${h} h`;
  const d = Math.round(h / 24);
  return d === 1 ? 'ayer' : `hace ${d} días`;
};

function bonito(s) {
  s = String(s || '').replace(/\s+(S\.?A\.?|SA)( DE)?( C\.?V\.?| CV)?$/i, '').replace(/\s+S DE RL.*$/i, '');
  return s.toLowerCase().replace(/(^|[\s/.\-·(])([a-záéíóúñ])/g, (m, a, b) => a + b.toUpperCase())
    .replace(/\b(Dq|Kfc|Cfe|Bbva|Spei|Atm|Hsbc|Oxxo|Qro|Gdl|Cdmx|Mx|Tv|Bp|Heb|Ado|Etn)\b/g, (m) => m.toUpperCase());
}

function normComercio(c) {
  let s = String(c || '').toUpperCase().replace(/\s*\*{2,}\d+$/, '');
  s = s.replace(/^(PAYMNTZ|SC|MERCADO ?PAGO|MERPAGO|MP|CLIP ?MX|BPK|CONEKTA|NMX|SQ|STR|LKL|SYSPAGO|PAYPAL|DLO|DL|OPLINEA|ABTS|ZETTLE|SP|IZ|EB|SR|PAYU|OPENPAY|GOFNDME|SIPAY|RESTS?)\s*\*\s*/, '');
  s = s.replace(/[#*]/g, ' ').replace(/\b\d+\b/g, ' ').replace(/\s+/g, ' ').trim();
  return s || String(c || '').toUpperCase();
}

/* ── Conexión (Supabase + Google) ───────────────────────────────────────── */
const SUPA_URL = 'https://otxgrrczeznexxobamtv.supabase.co';
const SUPA_ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im90eGdycmN6ZXpuZXh4b2JhbXR2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTQ2MTk4NTIsImV4cCI6MjExMDE5NTg1Mn0.eVS16h-Wc4TwSTWzw3CiWxmMFC0l9jJc2hz1gwC3YEw'; // llave pública: sólo deja ver lo propio de cada quien (RLS)
const GOOGLE_ID = '108907084207-t72q2gh330g4pajgad82ulflmonqpd6r.apps.googleusercontent.com';
// Entrar sólo pide nombre y correo (Google no muestra aviso). Gmail se conecta aparte, una sola vez.
const ALCANCES_ENTRAR = 'openid email profile';
const ALCANCES_GMAIL = 'openid email profile https://www.googleapis.com/auth/gmail.readonly';
const URL_APP = location.origin + location.pathname;
let sb = window.supabase.createClient(SUPA_URL, SUPA_ANON, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: 'mf_sesion' },
});

async function llamar(fn, body = {}) {
  if (E.demo) throw new Error('Eso funciona con tu cuenta');
  const { data: { session } } = await sb.auth.getSession();
  const r = await fetch(`${SUPA_URL}/functions/v1/${fn}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: SUPA_ANON, Authorization: `Bearer ${session ? session.access_token : SUPA_ANON}` },
    body: JSON.stringify(body),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `Error ${r.status}`);
  return j;
}

async function todas(tabla, columnas) {
  const out = [];
  for (let desde = 0; ; desde += 1000) {
    const { data, error } = await sb.from(tabla).select(columnas).range(desde, desde + 999);
    if (error) throw new Error(error.message);
    out.push(...data);
    if (data.length < 1000) break;
  }
  return out;
}

/* ── Estado ─────────────────────────────────────────────────────────────── */
const E = {
  usuario: null, perfil: null, dicc: {}, datos: null, aj: null, movs: [],
  vista: 'inicio', periodoInicio: 'pago',
  f: { q: '', cat: null, tj: null, k: null, tipo: 'gastos', mes: null, todo: false, limite: 120 },
  an: { rango: '6m', mes: null },
  buzones: [], subiendo: null, sincronizando: false, progreso: null, msiFut: [], grupos: [], discreto: leer('mf_discreto') === '1',
};

function ajustesBase() {
  return {
    v: 1, actualizado: 0, pago_monto: 0, frecuencia: 'quincenal', pago_ref: iso(hoy()), pago_dia: 1,
    meta_ahorro: 10, tarjetas: {}, nombres: {}, reglas: {}, subs: {}, cambios: {}, revisados: {}, manuales: [],
    presupuestos: {}, tema: 'auto', fijos: [], metas: [], sinRec: {}, tjFuera: {},
  };
}

/* ── Arranque ───────────────────────────────────────────────────────────── */
async function iniciar() {
  aplicarTema(leer('mf_tema') || 'auto');
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
  guardar('mf_clave', null); // la versión con código ya no se usa
  leerApk();
  if (location.hash.includes('k=')) history.replaceState(null, '', location.pathname);

  const q = new URLSearchParams(location.search);
  if (/^[mn][a-f0-9]{32}$/.test(q.get('state') || '')) { const v = { code: q.get('code'), estado: q.get('state') }; history.replaceState(null, '', location.pathname); if (await volverDeMicrosoft(v)) return; }
  else if (q.get('code') || q.get('error')) {
    const estado = q.get('state') || '';
    history.replaceState(null, '', location.pathname);
    const vincular = estado[0] === 'v', pase = estado.replace(/^v/, '');
    // ¿Regresó a la misma ventana que pidió entrar? (computadora, Android, Safari normal)
    const mio = estado && (estado === sessionStorage.getItem('mf_estado') || estado === leer('mf_pareo'));
    guardar('mf_pareo', null);
    const falla = (t) => { if (mio && vincular) { E.alEntrar = t; return false; } pantallaBloqueo(t); return true; };
    if (q.get('error')) { if (falla('No se dio el permiso en Google. Puedes intentarlo otra vez.')) return; }
    else if (mio) {
      pintarCargando(vincular ? 'Conectando…' : 'Entrando…');
      try {
        const r = await llamar('entrar', { code: q.get('code'), redirect_uri: URL_APP, vincular });
        if (r.token_hash) {
          const { error } = await sb.auth.verifyOtp({ token_hash: r.token_hash, type: 'magiclink' });
          if (error) throw error;
        } else { await sb.auth.refreshSession(); E.alEntrar = 'Google conectado'; }
      } catch (e) { if (falla(e.message || 'No se pudo entrar.')) return; }
    } else if (/^[a-f0-9]{32}$/.test(pase)) {
      // iPhone con la app instalada: Google se abrió en otra ventana. Se deja el pase para la app,
      // pero sólo si la persona ve el mismo número allá (un enlace ajeno no puede quedarse con su cuenta).
      E.paseGoogle = { code: q.get('code'), redirect_uri: URL_APP, pareo: pase, vincular };
      return pantallaConfirmaPase(pase);
    } else return pantallaBloqueo('El inicio de sesión tardó demasiado. Intenta otra vez.');
  }

  // Invitación a un grupo o atajo del ícono: se recuerda mientras entras.
  if (/^[a-f0-9]{12}$/.test(q.get('g') || '')) guardar('mf_invita', q.get('g'));
  const abrir = q.get('abrir');
  if (q.has('demo')) return entrarDemo();
  if (location.search) history.replaceState(null, '', location.pathname);
  let { data: { session } } = await sb.auth.getSession();
  if (!session && !navigator.onLine && usuarioLocal()) session = { user: usuarioLocal() }; // sin internet se ve la copia
  if (!session) {
    const pase = leer('mf_pareo');
    if (pase && Date.now() - (+leer('mf_pareo_t') || 0) < 10 * 60000) return esperarPase(pase);
    return pantallaBloqueo();
  }
  E.usuario = session.user;
  if (leer('mf_falta_llave') === E.usuario.id && cuentaSinCorreo()) return pantallaPonerLlave();
  cerrarCandado();
  const copia = await leerCopia(E.usuario.id);
  if (copia) ponerDatos(copia, null, true);
  else { pintarEsqueleto(); try { await cargarTodo(); } catch (e) { return pantallaError(e); } }
  cargarGrupos().then(() => { if (E.grupos.length && ['inicio', 'plan'].includes(E.vista) && $('#hoja').hidden) repintar(); }).catch(() => {});
  if (!E.aj.bienvenida && !+E.aj.pago_monto && !E.movs.length && !conCorreo()) return pantallaBienvenida(1);
  $('#barra').hidden = false;
  const ultima = sessionStorage.getItem('mf_vista');
  ir(ultima === 'grupos' ? 'plan' : ultima || 'inicio');
  if (E.alEntrar) { avisar(E.alEntrar); E.alEntrar = null; }
  if (leer('mf_invita')) hojaUnirse(leer('mf_invita'));
  else if (abrir === 'pegar') hojaPegar(await textoCompartido()); else if (abrir === 'gasto') hojaManual(); else if (abrir === 'alcanza') hojaAlcanza(); else if (abrir === 'tarjeta') hojaAsesor(); else if (abrir === 'plan') ir('plan');
  reabrirCamara();
  if (copia) await ponerseAlDia(); else revisarBeneficios();
  // Primera vez (o historial a medias): leer los correos ya, con barra de progreso.
  if (conCorreo() && ((E.perfil.gmail_conectado && !E.perfil.historial_completo) || E.buzones.some((b) => b.estado === 'ok' && !b.ultima_sync) || E.perfil.sync_pendientes > 0)) sincronizarAhora(true);
}

/* La copia ya se ve; lo nuevo se trae por detrás y sólo se vuelve a pintar si algo cambió. */
async function ponerseAlDia() {
  const huella = () => JSON.stringify([E.datos.generado, E.telUltimo, E.datos.movs.length, E.aj.actualizado, E.perfil.gmail_conectado, E.buzones, Object.keys(E.dicc).length]), antes = huella();
  $('#app').classList.add('al-dia');
  try { await cargarTodo(); if (huella() !== antes && $('#hoja').hidden && !E.ordenar) repintar(); revisarBeneficios(); }
  catch { E.sinRed = true; avisar(`Sin internet. Ves lo último que se guardó${E.datos.generado ? `, ${haceCuanto(E.datos.generado)}` : ''}`); }
  $('#app').classList.remove('al-dia');
}

function entrarConGoogle(conGmail = false) {
  const vincular = !!E.usuario; // con la cuenta abierta, Google se suma a ella en vez de abrir otra
  const estado = (vincular ? 'v' : '') + Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
  sessionStorage.setItem('mf_estado', estado);
  guardar('mf_pareo', estado);
  guardar('mf_pareo_t', String(Date.now()));
  const p = new URLSearchParams({
    client_id: GOOGLE_ID, redirect_uri: URL_APP, response_type: 'code', scope: conGmail ? ALCANCES_GMAIL : ALCANCES_ENTRAR,
    ...(conGmail && miGmail() ? { login_hint: miGmail() } : {}), access_type: conGmail ? 'offline' : 'online', prompt: conGmail ? 'consent' : 'select_account', include_granted_scopes: 'true', state: estado,
  });
  const url = `https://accounts.google.com/o/oauth2/v2/auth?${p}`;
  // En la app instalada, Google se abre aparte y la app espera aquí su pase.
  if (esApp()) {
    const w = window.open(url, '_blank');
    if (w) {
      if (vincular) llamar('entrar', { accion: 'preparar', pareo: estado.slice(1) }).catch((e) => { clearInterval(esperaT); guardar('mf_pareo', null); avisar(e.message); });
      return esperarPase(estado);
    }
  }
  location.href = url;
}

/* La app instalada espera a que la ventana de Google deje el pase. */
const numeroPase = (estado) => 10 + (parseInt(estado.replace(/^[vn]/, '').slice(0, 7), 16) % 90);
let esperaT = null;
function esperarPase(estado) {
  cerrarHojaSinGuardar();
  $('#barra').hidden = true; $('#fab').hidden = true;
  $('#app').classList.add('sin-barra');
  $('#app').innerHTML = `<div class="bloqueo">
    <img class="logo" src="icono.svg?v=47" alt="">
    <h1>Termina en Google</h1>
    <ol class="pasos">
      <li><span>Elige tu cuenta en la ventana que se abrió.</span></li>
      <li><span>Te preguntará si ves este número. Toca <b>Sí</b> y cierra esa ventana.<b class="num-pase">${numeroPase(estado)}</b></span></li>
      <li><span>Esta pantalla entra sola en cuanto regreses.</span></li>
    </ol>
    <div class="pildora" style="align-self:flex-start;margin-bottom:18px">${ic('i-actualizar', 'class="gira"')}Esperando a Google…</div>
    <button class="btn primario ancho" data-acc="revisarPase">Ya terminé</button>
    <button class="btn ancho" style="margin-top:10px" data-acc="cancelarPase">Cancelar</button>
  </div>`;
  if (estado[0] === 'n') $('#app').innerHTML = $('#app').innerHTML.replace(/Google/g, 'Microsoft');
  clearInterval(esperaT);
  const inicio = Date.now();
  esperaT = setInterval(() => {
    if (Date.now() - inicio > 10 * 60000) { clearInterval(esperaT); guardar('mf_pareo', null); if (E.usuario) location.reload(); else pantallaBloqueo('Se acabó el tiempo. Intenta otra vez.'); return; }
    revisarPase(estado);
  }, 2500);
}
let revisandoPase = false;
async function revisarPase(estado = leer('mf_pareo')) {
  if (!estado || revisandoPase) return;
  revisandoPase = true;
  try {
    const r = await llamar('entrar', { accion: 'recoger', pareo: estado.replace(/^[vn]/, '') });
    if (r.vinculado) {
      clearInterval(esperaT); guardar('mf_pareo', null);
      await sb.auth.refreshSession();
      location.replace(location.pathname);
    } else if (r.token_hash) {
      clearInterval(esperaT);
      guardar('mf_pareo', null);
      pintarCargando('Entrando…');
      const { error } = await sb.auth.verifyOtp({ token_hash: r.token_hash, type: 'magiclink' });
      if (error) throw error;
      location.replace(location.pathname);
    }
  } catch (e) {
    clearInterval(esperaT); guardar('mf_pareo', null);
    if (E.usuario) { alert(e.message); location.reload(); } else pantallaBloqueo(e.message || 'No se pudo entrar.');
  } finally { revisandoPase = false; }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && leer('mf_pareo') && !E.usuario) revisarPase(); });

function pantallaConfirmaPase(pase) {
  $('#barra').hidden = true; $('#fab').hidden = true;
  $('#app').classList.add('sin-barra');
  $('#app').innerHTML = `<div class="bloqueo centro"><img class="logo" src="icono.svg?v=47" alt="" style="margin:0 auto 18px">
    <h1>¿Ves este número en tu app?</h1><b class="num-pase grande">${numeroPase(pase)}</b>
    <p>Debe ser igual al de <b>Mis Finanzas</b> en este mismo teléfono. Si alguien te mandó un enlace para llegar aquí, toca No.</p>
    <button class="btn primario ancho" data-acc="confirmarPase">Sí, es el mismo</button>
    <button class="btn ancho" style="margin-top:10px" data-acc="negarPase">No</button><p id="lvError" class="sube" role="alert" hidden></p></div>`;
}
/* Ventana de Google (otra que la app): ya se dejó el pase. */
function pantallaVuelveALaApp() {
  $('#barra').hidden = true; $('#fab').hidden = true;
  $('#app').classList.add('sin-barra');
  $('#app').innerHTML = `<div class="bloqueo centro">
    <img class="logo" src="icono.svg?v=47" alt="" style="margin:0 auto 18px">
    <h1>Listo, ya puedes volver</h1>
    <p>Cierra esta ventana con la <b>X</b> de arriba y regresa a <b>Mis Finanzas</b>: entrará sola.</p>
    <button class="btn primario ancho" data-acc="cerrarVentana">Cerrar esta ventana</button>
  </div>`;
  setTimeout(() => { try { window.close(); } catch { /* iOS no siempre deja */ } }, 1500);
}

async function cargarTodo() {
  const [perf, movs, dicc, tel, lin, bz] = await Promise.all([
    sb.from('perfiles').select('*').eq('user_id', E.usuario.id).maybeSingle(),
    todas('movimientos', 'id,f,h,m,tipo,c,tj,clave,cat_auto,fmt,extra'),
    todas('diccionario', 'clave,cat,sub,esencial,nombre,confianza,ia,creado'),
    sb.from('enlaces').select('ultimo').maybeSingle(),
    sb.from('avisos').select('id').neq('resultado', 'prueba').limit(1),
    sb.from('cuentas_correo').select('id,tipo,correo,estado,ultima_sync,entra').order('creado'),
    cargarBeneficios(), cargarFacturas().catch(() => {}),
  ]);
  if (bz.data) E.buzones = bz.data;
  if (perf.error) throw new Error(perf.error.message);
  const base = E.perfil && E.perfil.ajustes; // lo último de la nube que conocía este teléfono
  ponerDatos({ perfil: perf.data || { gmail_conectado: false, ajustes: {} }, movs: movs.map((r) => ({ ...r, m: Number(r.m) })), dicc, tel: (tel.data && tel.data.ultimo) || null, linea: !!(lin.data && lin.data.length) }, base);
  E.sinRed = false;
  if (!E.aj.revisado_en && E.datos.movs.length) { E.aj.revisado_en = Date.now(); guardarAjustes(); }
  E.ultimaCarga = Date.now();
  guardarCopia(); subirAgenda();
}
/* Lo mismo venga de la nube o de la copia del teléfono (la copia nunca escribe en la nube). */
function ponerDatos(D, base, deCopia = false) {
  E.perfil = D.perfil; E.telUltimo = D.tel; E.telListo = !!D.tel; E.lineaLista = D.linea;
  if (D.benef) E.benef = D.benef;
  if (D.facturas) { E.facturas = D.facturas; tocarFac(); }
  E.dicc = Object.fromEntries(D.dicc.map((d) => [d.clave, d]));
  E.datos = { movs: D.movs, generado: E.perfil.ultima_sync };
  cargarAjustes(E.perfil.ajustes || {}, base, deCopia);
  preparar();
}

function cargarAjustes(remoto, base, deCopia = false) {
  if (E.demo) { E.aj = Object.assign(ajustesBase(), remoto, { uid: 'demo' }); return; }
  let local = null;
  try { local = JSON.parse(leer('mf_aj') || 'null'); } catch { local = null; }
  if (local && local.uid !== E.usuario.id) local = null; // otra cuenta en este dispositivo
  const mio = local && (local.actualizado || 0), suyo = remoto.actualizado || 0;
  // Si los dos cambiaron desde la última vez que se vieron, se juntan en vez de que gane uno.
  const choque = local && base && mio > (base.actualizado || 0) && suyo > (base.actualizado || 0) && mio !== suyo;
  const elegido = choque ? Object.assign(fusionar(base, local, remoto), { actualizado: Date.now() }) : !local ? remoto : mio > suyo ? local : remoto;
  E.aj = Object.assign(ajustesBase(), elegido || {}, { uid: E.usuario.id });
  delete E.aj.gh_token;
  guardar('mf_aj', JSON.stringify(E.aj));
  guardar('mf_tema', E.aj.tema);
  aplicarTema(E.aj.tema);
  if (!deCopia && local && elegido !== remoto) programarSubida();
}

/* ── Movimientos con las correcciones del usuario ───────────────────────── */
function claveDe(m) {
  if (m.clave) return m.clave;
  if (m.tipo === 'transferencia') return 'T:' + m.c;
  if (m.tipo === 'deposito') return 'E:' + m.c;
  if (m.tipo === 'retiro') return 'R:';
  return 'C:' + normComercio(m.c);
}
function nombreDe(m, k) {
  if (E.aj.nombres[k]) return E.aj.nombres[k];
  if (m.tipo === 'retiro') return 'Retiro de efectivo';
  if (m.tipo === 'transferencia' && sinDestino(m)) return `Envío desde ${BANCOS_N[(m.extra && m.extra.banco) || fichaBanco(m.tj).banco] || 'tu cuenta'}`;
  if (m.tipo === 'transferencia') return bonito(m.c.replace(/^CUENTA ·/, 'Cuenta ·'));
  if (m.tipo === 'deposito') return bonito(m.c);
  return bonito(normComercio(m.c));
}
const ESENCIAL = { super: true, transporte: true, salud: true, servicios: true, creditos: true, comida: false, suscripciones: false, entretenimiento: false, apuestas: false, compras: false, viajes: false, otros: null, transferencias: null, efectivo: null };
function preparar() {
  ponerCats();
  const aj = E.aj;
  const alias = mismaTj(), base0 = (E.datos.movs || []).map((m) => (alias[m.tj] ? { ...m, tj: alias[m.tj] } : m)).concat((aj.manuales || []).map((m) => ({ ...m, manual: true })));
  const avisados = pagosAvisados(base0), base = base0.concat(avisados.extra);
  // Lo que sólo cambió de lugar (flujo.js). Lo que quitaste o dijiste que sí es ingreso no entra en la cuenta.
  const X = sinSalir(base.filter((m) => { const c = aj.cambios[m.id] || {}; return !c.oculto && !(m.tipo === 'deposito' && (c.cat || aj.reglas[claveDe(m)]) === 'ingreso'); }), (E.perfil && E.perfil.tarjetas_banco) || {}, misNombres(), iso(hoy()));
  E.ocultos = base.filter((m) => (aj.cambios[m.id] || {}).oculto);
  // Apple Pay repitió un cobro que el banco ya había avisado: no se cuenta hasta que el banco lo confirme o tú lo digas.
  const dudoso = (m) => { const c = aj.cambios[m.id] || {}; return !!(m.extra && m.extra.revisar === 'doble') && !c.ok && !c.oculto; };
  E.dudosos = base.filter(dudoso).map((m) => ({ ...m, original: m.m, nombre: aj.nombres[claveDe(m)] || nombreDe(m, claveDe(m)) }));
  E.rec = E.creds = null;
  // Lo que pagaste a una tarjeta cuyas compras nadie avisó también es gasto.
  const mia = (m) => { const c = (aj.cambios[m.id] || {}).cat || aj.reglas[claveDe(m)]; return c ? c === 'propias' : X.por.has(m.id); };
  const sinVer = comprasSinVer(base.filter((m) => !(aj.cambios[m.id] || {}).oculto), (E.perfil && E.perfil.tarjetas_banco) || {}, mia);
  const listos = base.concat(sinVer).filter((m) => !(aj.cambios[m.id] || {}).oculto && !dudoso(m) && tjFuera(m.tj) !== 2).flatMap((m) => {
    const sinD = !m.manual && sinDestino(m), k = sinD ? `T:SD:${m.id}` : claveDe(m); // sin destino, cada envío es distinto
    const cambio = aj.cambios[m.id] || {}, por = X.por.get(m.id) || '';
    const propia = por && !(por === 'sin' && aj.sinDestino === 'gasto') ? 'propias' : null;
    const d = E.dicc[k];
    // «Sin clasificar» no es una decisión: si después ya se sabe qué es, gana lo que se sabe.
    const deCredito = creditoDeMov(m, k, avisados.de);
    // Un crédito que marcaste «Servicios» antes de que existiera «Créditos» sigue siendo un crédito.
    const regla = (aj.reglas[k] === 'otros' && d && d.cat !== 'otros') || (deCredito && ['otros', 'servicios', 'transferencias'].includes(aj.reglas[k])) ? null : aj.reglas[k];
    let cat = cambio.cat || regla || (deCredito && 'creditos') || propia || (d && d.cat) || m.cat_auto || m.cat || 'otros';
    const origen = cambio.cat || regla ? 'tu' : deCredito ? 'auto' : propia ? 'auto' : d ? (d.ia ? 'ia' : 'regla') : 'regla';
    if (m.tipo === 'deposito' && !CATS_INGRESO.includes(cat)) cat = 'ingreso';
    if (m.tipo !== 'deposito' && cat === 'ingreso') cat = 'otros';
    const usaDicc = origen === 'ia' || origen === 'regla';
    // Aunque hayas confirmado la categoría, se conserva qué es exactamente (p. ej. gasolina).
    const posible = cambio.sub || aj.subs[k] || (d && d.cat === cat && d.sub) || (m.manual && /gasolin/i.test(m.c) ? 'gasolina' : '');
    // Un cobro que tú pusiste en Créditos también es un crédito, aunque no conozca a quien lo cobra.
    const cr = cat !== 'creditos' ? (deCredito && !cambio.cat && cat !== 'propias' ? deCredito : null) : deCredito || { g: `cr:${k}`, tipo: (aj.creditoTipo || {})[`cr:${k}`] || 'otro', n: '' };
    const sub = cr ? tipoCr(cr.tipo).t.toLowerCase() : posible && (!SUBS[cat] || SUBS[cat].includes(posible)) ? posible : cat === 'otros' && d ? d.sub || '' : '';
    const esencial = cat === 'propias' || cat === 'otros' || m.tipo === 'deposito' ? null
      : (usaDicc || (d && d.cat === cat)) && d && d.esencial != null ? d.esencial : ESENCIAL[cat] ?? null;
    const nombre = aj.nombres[k] || (deCredito && cr && (deCredito.n || m.fmt === 'CR') ? nombreCr(cr.tipo, deCredito.n) : '') || (d && d.nombre) || (m.pt ? `Compras con tu ${nombreTarjetaPt(m.tj)}` : nombreDe(m, k));
    const revisar = !!(m.extra && m.extra.revisar && !cambio.ok && !por), dev = cambio.dev || X.dev.get(m.id) || 0, efe = X.efe.get(m.id) || 0;
    const bruto = Math.max(0, redondo((cambio.m > 0 ? cambio.m : m.m) - dev - efe)), parte = m.tipo !== 'deposito' && cambio.parte >= 0 && cambio.parte <= bruto ? cambio.parte : null;
    const x = { ...m, m: parte ?? bruto, bruto, parte, dev, efe, por: propia && cat === 'propias' && origen === 'auto' ? por : '', sinD, original: m.m, revisar, k, cat, sub, esencial, origen, conf: d ? d.confianza : null, nota: cambio.nota || '', nombre, ...(cr ? { credito: cr.g, sub_cr: cr.tipo, cr_n: cr.n, crMio: !deCredito } : {}), g: nombre.toLowerCase() };
    return cambio.msi > 1 && x.m > 0 ? repartirMsi(x, cambio.msi) : cambio.trozos && parte == null && x.m > 0 ? partirMov(x, cambio.trozos) : [x];
  }).sort((a, b) => (b.f + (b.h || '')).localeCompare(a.f + (a.h || '')));
  // Las mensualidades que aún no llegan se guardan aparte: son compromiso, no gasto.
  const hoyS = iso(hoy());
  E.movs = listos.filter((m) => !m.msi || m.f <= hoyS);
  E.msiFut = listos.filter((m) => m.msi && m.f > hoyS);
  E.tarjetasVistas = [...new Set(E.movs.map((m) => m.tj).filter((t) => t && !tjFuera(t)).concat(tjAvisadas()))];
}
const nombreTarjetaPt = (tj) => { const f = fichaBanco(tj), b = BANCOS_N[f.banco] || 'tarjeta'; return E.aj.tarjetas[tj] || (/^cr[eé]dito$/i.test(f.n || 'crédito') ? b : `${b} ${f.n}`); };
const esGasto = (m) => m.tipo !== 'deposito' && m.cat !== 'propias';
const esIngreso = (m) => m.tipo === 'deposito' && m.cat !== 'propias';
const gastos = (desde, hasta) => E.movs.filter((m) => esGasto(m) && (!desde || m.f >= desde) && (!hasta || m.f < hasta));
const nombreTarjeta = (tj) => (tj ? (E.aj.tarjetas[tj] || (tj === 'EFECTIVO' ? 'Efectivo' : sinNumero(tj) || (/^\d+$/.test(tj) ? fichaTarjeta(tj).corto : tj))) : '');

/* El nombre con que reconoces cada tarjeta, igual en toda la app; sólo lleva número si tienes dos que se llaman igual. */
function tjCorta(tj) {
  if (!tj || tj === 'EFECTIVO') return tj ? 'Efectivo' : '';
  if (!E.tjN) E.tjN = {};
  if (E.tjN[tj]) return E.tjN[tj];
  const n = (t) => fichaTarjeta(t).nombre, mio = n(tj);
  return (E.tjN[tj] = E.tarjetasVistas.some((t) => t !== tj && t !== 'EFECTIVO' && n(t) === mio) ? fichaTarjeta(tj).corto : mio);
}

/* ── Periodo de pago ────────────────────────────────────────────────────── */
function periodo() {
  const aj = E.aj; const h = hoy();
  let inicio; let fin;
  if (aj.frecuencia === 'quincenal') {
    const d = h.getDate();
    const ultimo = new Date(h.getFullYear(), h.getMonth() + 1, 0).getDate();
    if (d >= 15 && d < ultimo) { inicio = new Date(h.getFullYear(), h.getMonth(), 15); fin = new Date(h.getFullYear(), h.getMonth(), ultimo); }
    else if (d === ultimo) { inicio = h; fin = new Date(h.getFullYear(), h.getMonth() + 1, 15); }
    else { inicio = new Date(h.getFullYear(), h.getMonth(), 0); fin = new Date(h.getFullYear(), h.getMonth(), 15); }
  } else if (aj.frecuencia === 'mensual') {
    const dia = Math.min(28, Math.max(1, +aj.pago_dia || 1));
    inicio = new Date(h.getFullYear(), h.getMonth() - (h.getDate() < dia ? 1 : 0), dia);
    fin = new Date(inicio.getFullYear(), inicio.getMonth() + 1, dia);
  } else {
    const ref = fecha(aj.pago_ref || iso(h));
    const n = Math.floor(difDias(ref, h) / 14);
    inicio = sumaDias(ref, n * 14); fin = sumaDias(inicio, 14);
  }
  const dias = difDias(inicio, fin);
  return { inicio: iso(inicio), fin: iso(fin), dias, pasados: difDias(inicio, h) + 1, faltan: Math.max(1, difDias(h, fin)) };
}
const presupuestoPeriodo = () => (+E.aj.pago_monto || 0) * (1 - (+E.aj.meta_ahorro || 0) / 100);
const ingresoMensual = () => {
  const p = +E.aj.pago_monto || 0;
  return E.aj.frecuencia === 'mensual' ? p : E.aj.frecuencia === 'quincenal' ? p * 2 : p * 26 / 12;
};

/* ── Navegación ─────────────────────────────────────────────────────────── */
const VISTAS = { inicio: vistaInicio, dinero: vistaDinero, movimientos: vistaMovimientos, plan: vistaPlan, tarjetas: vistaTarjetas, analisis: vistaAnalisis, ajustes: vistaAjustes, grupos: vistaGrupos, explorar: vistaExplorar, facturas: vistaFacturas, super: vistaSuper, ahorro: vistaAhorro, alertas: vistaAlertas };
const MADRE = { analisis: 'movimientos', explorar: 'movimientos', facturas: 'dinero', super: 'dinero', ahorro: 'dinero', alertas: 'dinero', grupos: 'plan' };
const ORDEN_VISTAS = ['inicio', 'movimientos', 'dinero', 'plan', 'tarjetas'];
/* El botón de atrás del teléfono: cierra la hoja abierta o regresa a la pantalla anterior, donde ibas. Nunca saca de la app de golpe. */
const PILA = [];
function armarAtras() { try { if (!history.state || !history.state.mf) history.pushState({ mf: 1 }, ''); } catch { /* sin historial */ } }
function atras() {
  const h = $('#hoja');
  if (!h.hidden && !h.classList.contains('sale')) { cerrarHoja(); return true; }
  const p = PILA.pop() || (E.vista !== 'inicio' && !E.bv ? { v: MADRE[E.vista] || 'inicio', y: 0 } : null);
  if (!p) return false;
  E.volviendo = 1; ir(p.v); E.volviendo = 0;
  setTimeout(() => window.scrollTo(0, p.y), 30);
  return true;
}
addEventListener('popstate', () => {
  if (!E.usuario) return;
  if (!atras()) { history.back(); return; }
  if (E.vista !== 'inicio' || PILA.length || !$('#hoja').hidden) armarAtras();
});
const lugarVista = (v) => (MADRE[v] ? 50 : v === 'ajustes' ? 99 : ORDEN_VISTAS.indexOf(v));
const quieto = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
function ir(v, conservarScroll) {
  if (!VISTAS[v]) v = 'inicio';
  const antes = E.vista, cambia = !conservarScroll && antes !== v;
  if (cambia && antes && VISTAS[antes] && !E.volviendo && !E.pestG) { PILA.push({ v: antes, y: window.scrollY }); if (PILA.length > 20) PILA.shift(); }
  E.pestG = 0;
  if (cambia && !E.volviendo && v !== 'inicio') armarAtras();
  const pintar = () => pintarVista(v, conservarScroll);
  // Entre pantallas, la vieja sale hacia un lado y la nueva entra por el otro.
  if (cambia && document.startViewTransition && !quieto() && document.visibilityState === 'visible') {
    document.documentElement.dataset.dir = lugarVista(v) >= lugarVista(antes) ? 'der' : 'izq';
    const t = document.startViewTransition(pintar);
    t.ready.catch(() => {}); t.finished.catch(() => {});
  } else pintar();
}
function pintarVista(v, conservarScroll) {
  E.vista = v;
  if (v !== 'tarjetas') E.ordenar = false;
  sessionStorage.setItem('mf_vista', v);
  if (v === 'grupos') E.planV = 'grupos';
  const pos = ORDEN_VISTAS.indexOf(MADRE[v] || v);
  document.querySelectorAll('#barra button').forEach((b) => { const on = b.dataset.ir === ORDEN_VISTAS[pos]; b.classList.toggle('activo', on); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  $('#barra').classList.toggle('fuera', pos < 0);
  if (pos >= 0) $('#barra').style.setProperty('--pos', pos);
  $('#fab').hidden = !(v === 'inicio' || v === 'movimientos');
  E.tjN = null;
  const app = $('#app');
  app.classList.remove('sin-barra');
  app.classList.toggle('entra', !conservarScroll);
  app.innerHTML = VISTAS[v]();
  if (v === 'tarjetas') prepararCarrusel();
  if (!conservarScroll) contarCifras(app);
  ocultarTip();
  centrarTiras();
  document.querySelectorAll('.anio-scroll').forEach((e) => { e.scrollLeft = e.scrollWidth; });
  if (!conservarScroll) window.scrollTo(0, 0);
}
/* Las cifras grandes suben hasta su valor; al final siempre queda el texto original exacto. */
function contarCifras(raiz) {
  if (quieto() || document.visibilityState !== 'visible') return;
  raiz.querySelectorAll('[data-cuenta]').forEach((el) => {
    const final = el.textContent, m = final.match(/[\d,]+(\.\d+)?/);
    const n = m ? parseFloat(m[0].replace(/,/g, '')) : 0;
    if (!(n > 0)) return;
    const dec = m[1] ? 2 : 0, t0 = performance.now();
    el.setAttribute('aria-label', final);
    const paso = (t) => {
      const x = Math.min(1, Math.max(0, (t - t0) / 650));
      if (!el.isConnected) return;
      if (x >= 1) { el.textContent = final; return; }
      el.textContent = final.replace(m[0], (n * (1 - (1 - x) ** 3)).toLocaleString('es-MX', { minimumFractionDigits: dec, maximumFractionDigits: dec }));
      requestAnimationFrame(paso);
    };
    requestAnimationFrame(paso);
    setTimeout(() => { if (el.isConnected) el.textContent = final; }, 900);
  });
}
const repintar = () => (E.bv ? pantallaBienvenida(E.bv) : ir(E.vista, true));

/* ── Inicio ─────────────────────────────────────────────────────────────── */
/* Lo que necesita algo de ti, en orden. Se ve uno; los demás se abren con un toque. */
function pendientes() {
  const P = [], porConf = E.movs.filter((m) => m.revisar).length, sl = sinLeerIds().n, rev = E.sincronizando ? [] : gruposPorRevisar(), nuevos = rev.filter((x) => x.nuevo).length;
  const pon = (acc, icono, t, txt, c, cerrar) => P.push({ acc, icono, t, txt, c, cerrar });
  if (!+E.aj.pago_monto) pon('editarPago', 'i-cartera', '¿Cuánto te pagan y cada cuándo?', 'Con eso te digo cuánto puedes gastar al día');
  if (sl) pon('irAlertas', 'i-alerta', `${sl} ${sl === 1 ? 'aviso' : 'avisos'} del banco sin entender`, 'Ábrelos en Gmail y agrega el gasto a mano', 'var(--critico)');
  const dudas = dudasNuevas(); if (dudas.length) pon('pares', 'i-alerta', dudas.length === 1 ? `¿${esc(dudas[0].nombre)} ${fmt2(dudas[0].m)} es el mismo pago?` : `${dudas.length} pagos que parecen repetidos`, 'No lo cuento hasta saber', 'var(--aviso)');
  if (porConf) pon('porConfirmar', 'i-alerta', `${porConf} ${porConf === 1 ? 'movimiento' : 'movimientos'} por confirmar`, 'Confírmalos con un toque', 'var(--aviso)');
  if (!E.telListo && !leer('mf_no_tel')) pon('conectarTel', 'i-tarjeta', esAndroid() ? 'Que tus pagos se anoten solos' : 'Conecta Apple Pay', esAndroid() ? 'Con los avisos de tus bancos y de tu cartera' : 'Cada pago entra al momento, con cualquier tarjeta', '', 'noTel');
  if (E.telListo && !E.lineaLista && esIOS() && !leer('mf_no_linea')) pon('conectarTel', 'i-tarjeta', 'Falta encender tu atajo', 'Todavía no llega ninguna compra por ahí', '', 'noLinea');
  if (telCallado() && !E.demo) pon('conectarTel', 'i-alerta', `Tu ${esAndroid() ? 'Android' : 'iPhone'} dejó de avisar tus pagos`, `${telCallado()} compras y ninguna llegó por ahí. Se arregla en un minuto`, 'var(--aviso)');
  const roto = E.buzones.find((b) => b.estado === 'reconectar');
  if (roto) pon('conectarGmail', 'i-alerta', 'Vuelve a conectar tu correo', `${esc(roto.correo)} dejó de dar permiso`, 'var(--aviso)');
  if (!conCorreo() && !leer('mf_no_gmail')) pon(miGmail() ? 'conectarGmailYa' : 'conectarGmail', 'i-correo', miGmail() ? 'Falta leer a tus bancos en tu Gmail' : 'Conecta tu correo', miGmail() ? `Un toque y uso ${esc(miGmail())}` : 'Lee los avisos de tus bancos y trae tu historial', '', 'noGmail');
  const cortas = E.demo || leer('mf_no_hist') ? [] : tarjetasCortas(), ciegas = E.demo || leer('mf_no_hist') ? [] : sinVerCompras();
  if (ciegas.length) pon('traerHistorial', 'i-descargar', ...faltaDetalle(ciegas), '', 'noHist');
  else if (cortas.length) { E.cortas = cortas.map((F) => F.tj); pon('traerCortas', 'i-descargar', cortas.length === 1 ? `Completa lo de tu ${esc(cortas[0].nombre)}` : `Completa ${cortas.length} tarjetas`, 'Sube su estado de cuenta y trae lo de antes', '', 'noHist'); }
  if (esIOS() && !esApp() && leer('mf_no_instalar') !== '1') pon('comoInstalar', 'i-descargar', 'Ponla en tu pantalla de inicio', 'Se abre como app y se queda con tu sesión', '', 'noInstalar');
  if (hayLlaves() && !E.demo && !cuentaSinCorreo() && !leer('mf_no_llave')) pon('misLlaves', 'i-candado', `Entra con ${LLAVE}`, 'Sin pasar por Google la próxima vez', '', 'noLlave');
  const fac = facAuto() ? facPorPedir('si') : [], tk = facAuto() ? facs().filter((f) => f.estado === 'por').length : 0;
  if (fac.length + tk && leer('mf_no_fac_n') !== String(fac.length + tk)) pon('irFacturas', 'i-factura', fac.length ? `${fac.length} ${fac.length === 1 ? 'compra' : 'compras'} te conviene facturar` : `${tk} ${tk === 1 ? 'ticket' : 'tickets'} por facturar`, fac.length ? 'Pide su factura antes de que se pase' : 'Te llevo a la página de la tienda', 'var(--bien)', 'noFacN');
  if (!conFiscal() && E.movs.length > 5 && !leer('mf_no_fac')) pon('irFacturas', 'i-factura', '¿Cuáles compras te conviene facturar?', 'Según tu régimen, unas bajan tus impuestos', '', 'noFac');
  if (E.movs.length > 5 && !E.demo && !leer('mf_menu46')) pon('irAhorra', 'i-ahorra', 'El menú cambió', 'Los análisis están en Gastos. Estrena Ahorra: súper, gasolina y facturas', '', 'noMenu');
  if (E.movs.length) {
    const X = aFavor(), n = X.H.length, fin = X.A.some((x) => x.s.e === 'sinresp');
    if (fin) P.unshift({ acc: 'asDinero', icono: 'i-alerta', t: 'Tu banco ya debía contestarte', txt: 'Se cumplió el plazo de tu reclamo', c: 'var(--aviso)' });
    else if (n) P.unshift({ acc: 'asDinero', icono: 'i-alerta', t: n === 1 ? 'Un cobro que conviene revisar' : `${n} cobros que conviene revisar`, txt: `${fmt(X.H.reduce((a, x) => a + totalMov(x.m), 0))} que podrías recuperar`, c: 'var(--critico)' });
    const vs = leer('mf_semana');
    if (!(vs && difDias(fecha(vs), hoy()) < 5) && laminasSemana().length) pon('verSemana', 'i-grafica', 'Tu semana en 30 segundos', 'Qué subió, qué se cobra y cómo llegar al pago');
  }
  if (rev.length) pon('revisar', 'i-chispa', nuevos ? `La IA clasificó ${nuevos} ${nuevos === 1 ? 'comercio nuevo' : 'comercios nuevos'}` : `La IA tiene duda en ${rev.length} ${rev.length === 1 ? 'comercio' : 'comercios'}`, 'Ya tienen categoría. Revísalos si quieres');
  return P;
}
function bloquePendientes() {
  const P = pendientes();
  if (!P.length) return '';
  return `<div class="pendientes">${(E.verPend ? P : P.slice(0, 1)).map((p) => `<div class="llamado"><button class="toda" data-acc="${p.acc}"><span class="ic" ${p.c ? `style="background:${p.c};color:#fff"` : ''}>${ic(p.icono)}</span><span><b>${p.t}</b><span>${p.txt}</span></span></button>${p.cerrar ? `<button class="icono-btn liso" data-acc="${p.cerrar}" aria-label="Ahora no">${ic('i-x')}</button>` : ic('i-der')}</div>`).join('')}
    ${P.length > 1 ? `<button class="enlace mas-p" data-acc="verPend">${E.verPend ? 'Ver menos' : `Ver ${P.length - 1} ${P.length === 2 ? 'pendiente' : 'pendientes'} más`}</button>` : ''}</div>`;
}
const botonesArriba = () => `<div class="acciones-cab">
    <button class="icono-btn" data-acc="discreto" aria-label="${E.discreto ? 'Mostrar cantidades' : 'Ocultar cantidades'}" aria-pressed="${E.discreto}">${ic(E.discreto ? 'i-ojo-no' : 'i-ojo')}</button>
    <button class="icono-btn ${E.sincronizando ? 'girando' : ''}" data-acc="sincronizar" aria-label="Actualizar">${ic('i-actualizar')}</button>
    <button class="yo" data-ir="ajustes" aria-label="Tu cuenta y ajustes">${esc((miNombre() || (cuentaSinCorreo() ? '' : E.usuario.email) || 'Y')[0].toUpperCase())}</button></div>`;

/* Una línea con tus tarjetas: tocar una deja en «Hoy» sólo lo de ella. */
function tarjetasHoy() {
  const T = misTarjetas().filter((F) => !F.externa), k = mesDe(iso(hoy()));
  if (E.movs.some((m) => m.tj === 'EFECTIVO' && mesDe(m.f) === k)) T.push(fichaTarjeta('EFECTIVO'));
  return T;
}
function filtroTarjetas() {
  const T = tarjetasHoy();
  if (T.length < 2) return '';
  const veces = {}; for (const F of T) veces[F.nombre] = (veces[F.nombre] || 0) + 1;
  return `<div class="chips tj-f" role="group" aria-label="Ver una tarjeta"><button class="chip ${E.hoyTj ? '' : 'on'}" data-acc="hoyTj" data-tj="">Todas</button>${T.map((F) => `<button class="chip ${E.hoyTj === F.tj ? 'on' : ''}" data-acc="hoyTj" data-tj="${esc(F.tj)}" aria-pressed="${E.hoyTj === F.tj}">${miniP(F)}${esc(F.tj === 'EFECTIVO' ? 'Efectivo' : veces[F.nombre] > 1 ? `${F.nombre} ·${F.tj}` : F.nombre)}</button>`).join('')}</div>`;
}
function vistaInicio() {
  if (E.hoyTj && !tarjetasHoy().some((F) => F.tj === E.hoyTj)) E.hoyTj = null;
  if (E.hoyTj) return `<header class="encabezado"><div><h1>Hoy</h1><div class="sub">${esc(cap(fDiaLargo(iso(hoy()))))}</div></div>${botonesArriba()}</header>${tarjetaProgreso()}${filtroTarjetas()}${hoyDeTarjeta()}`;
  const p = periodo(), hoyS = iso(hoy()), mesK = mesDe(hoyS);
  const gHoy = gastos(hoyS, iso(sumaDias(hoy(), 1)));
  const usarMes = E.periodoInicio === 'mes', rango = usarMes ? [mesK + '-01', mesMas(mesK, 1) + '-01'] : [p.inicio, p.fin];
  const porCat = agrupar(gastos(...rango), 'cat');
  const viene = cargosPrevistos(hoyS, iso(sumaDias(hoy(), 15))).slice(0, 3);
  return `
  <header class="encabezado"><div><h1>Hoy</h1><div class="sub">${esc(cap(fDiaLargo(hoyS)))}</div></div>${botonesArriba()}</header>
  ${tarjetaProgreso()}${filtroTarjetas()}
  ${+E.aj.pago_monto ? heroe() : ''}
  <div class="atajos">
    <button data-acc="alcanza">${ic('i-chispa')}¿Me alcanza?</button>
    <button data-acc="super">${ic('c-super')}Súper</button>
    <button data-acc="irFacturas">${ic('i-factura')}Facturar</button>
    <button data-acc="asesor">${ic('i-buscar')}Pregúntame</button></div>
  ${bloquePendientes()}
  <div class="rejilla">
    <div>
      ${gHoy.length ? bloqueHoy() : `<div class="seccion"><h2>Últimos movimientos</h2><button class="enlace" data-ir="movimientos">Ver todos</button></div>
      <div class="tarjeta plana">${E.movs.slice(0, 4).map(filaMov).join('') || vacio('i-lista', 'Sin movimientos todavía', 'Conecta tu teléfono o tu Gmail, o agrega uno con el botón +')}</div>`}
      ${viene.length ? `<div class="seccion"><h2>Lo que viene</h2><button class="enlace" data-ir="plan">Ver plan</button></div><div class="tarjeta plana">${viene.map(filaCargo).join('')}</div>` : ''}
    </div>
    <div>
      <div class="seccion"><h2>En qué se va</h2>
        <div class="seg" style="width:190px"><button class="${usarMes ? '' : 'on'}" data-acc="periodoInicio" data-v="pago">Este pago</button><button class="${usarMes ? 'on' : ''}" data-acc="periodoInicio" data-v="mes">Este mes</button></div></div>
      <div class="tarjeta plana" data-desde="${rango[0]}" data-hasta="${rango[1]}">${porCat.length > 1 ? dona(porCat.map((g) => ({ v: g.total, k: g.k, t: 'cat', n: (CATS[g.k] || CATS.otros).n, c: (CATS[g.k] || CATS.otros).c })), { centro: fmt(suma(porCat.map((g) => ({ m: g.total })))), pie: usarMes ? 'este mes' : 'este pago', acc: 'exEntrar' }) : ''}${listaCategorias(porCat, usarMes ? 'mes' : 'pago', rango)}</div>
      <button class="enlace mas-p" data-acc="misCats">Crear o renombrar categorías</button>
      ${(E.grupos || []).length ? seccionGrupos() : ''}
    </div>
  </div>`;
}

function agrupar(movs, campo) {
  const g = new Map();
  for (const m of movs) {
    const k = m[campo];
    const x = g.get(k) || { k, total: 0, n: 0, movs: [] };
    x.total += m.m; x.n += 1; x.movs.push(m);
    g.set(k, x);
  }
  return [...g.values()].sort((a, b) => b.total - a.total);
}

function listaCategorias(grupos, tipo, rango) {
  if (!grupos.length) return vacio('i-cartera', 'Aún no hay gastos', 'en este periodo');
  const total = grupos.reduce((a, g) => a + g.total, 0);
  const factor = tipo === 'mes' ? 1 : (E.aj.frecuencia === 'mensual' ? 1 : E.aj.frecuencia === 'quincenal' ? 0.5 : 14 / 30.4);
  return grupos.map((g) => {
    const cat = CATS[g.k] || CATS.otros;
    const pres = (+E.aj.presupuestos[g.k] || 0) * factor;
    const pct = pres ? g.total / pres : g.total / total;
    const pie = pres
      ? `<span>${g.total > pres ? `Te pasaste ${fmt(g.total - pres)}` : `Quedan ${fmt(pres - g.total)}`}</span><span>de ${fmt(pres)}</span>`
      : `<span>${g.n} movimiento${g.n > 1 ? 's' : ''}</span><span>${Math.round((g.total / total) * 100)} %</span>`;
    return `<button class="cat-fila" style="--c:${cat.c}" data-acc="verCategoria" data-cat="${g.k}" data-desde="${rango[0]}" data-hasta="${rango[1]}">
      <span class="cat-ic">${ic('c-' + g.k)}</span>
      <span class="cuerpo"><span class="arriba"><b>${esc(cat.n)}</b><span class="monto num">${fmt(g.total)}</span></span>
      <span class="barrita"><i class="${pres && g.total > pres ? 'sobre' : ''}" style="width:${Math.min(100, pct * 100).toFixed(1)}%"></i></span>
      <span class="abajo">${pie}</span></span></button>`;
  }).join('');
}

function filaMov(m) {
  const cat = CATS[m.cat] || CATS.otros;
  const entra = m.tipo === 'deposito';
  const fuera = m.cat === 'propias';
  const sub = [m.msi ? `Mes ${m.msi.i} de ${m.msi.n}` : m.trozo ? `Parte ${m.trozo.i} de ${m.trozo.n}` : m.dev ? 'Con devolución' : m.parte != null ? 'Tu parte' : '', m.tipo === 'transferencia' ? 'Transferencia' : m.tipo === 'deposito' ? 'Depósito' : m.sub ? cap(m.sub) : cat.n, m.h, tjCorta(m.tj)].filter(Boolean).join(' · ');
  return `<button class="fila" data-acc="detalle" data-id="${esc(m.id)}">
    <span class="cat-ic" style="--c:${cat.c}">${ic('c-' + m.cat)}</span>
    <span class="cuerpo"><span class="t1">${esc(m.nombre)}</span><span class="t2">${m.revisar ? '<b style="color:var(--aviso)">Por confirmar</b> · ' : ''}${esc(sub)}</span></span>
    <span class="monto num ${fuera ? 'fuera' : entra ? 'entra' : ''}">${entra ? '+' : ''}${fmt2(m.m)}${m.extra && m.extra.moneda ? `<small>${esc(m.extra.moneda)}</small>` : ''}</span>
  </button>`;
}

function vacio(icono, t, s) {
  return `<div class="vacio">${ic(icono)}<b>${esc(t)}</b>${esc(s || '')}</div>`;
}

/* ── Movimientos ────────────────────────────────────────────────────────── */
function filtrarMovs() {
  const f = E.f;
  const q = f.q.trim().toLowerCase();
  return E.movs.filter((m) => {
    if (f.tipo === 'gastos' && !esGasto(m)) return false;
    if (f.tipo === 'ingresos' && m.tipo !== 'deposito') return false;
    if (f.cat && m.cat !== f.cat) return false;
    if (f.tj && m.tj !== f.tj) return false;
    if (f.k && m.k !== f.k) return false;
    if (f.g && m.g !== f.g) return false;
    if (f.sub && (m.sub || '') !== f.sub) return false;
    if (f.desde && m.f < f.desde) return false;
    if (f.hasta && m.f >= f.hasta) return false;
    if (!q && !f.todo && !f.desde && f.mes && mesDe(m.f) !== f.mes) return false;
    if (q && !(`${m.nombre} ${m.c} ${m.nota} ${CATS[m.cat]?.n || ''} ${m.sub || ''} ${nombreTarjeta(m.tj)} ${tjCorta(m.tj)} ${m.m}`.toLowerCase().includes(q))) return false;
    return true;
  });
}

/* Gastos: la lista y sus análisis en una sola fila de pestañas, todas a la vista. */
const PEST_GASTOS = [['lista', 'Lista'], ['resumen', 'Resumen'], ['dia', 'Por día'], ['comparar', 'Comparar'], ['habitos', 'Hábitos']];
const pestanasGastos = (v) => `<div class="seg pest" role="tablist" aria-label="Formas de ver tus gastos">${PEST_GASTOS.map(([k, n]) => `<button role="tab" aria-selected="${k === v}" class="${k === v ? 'on' : ''}" data-acc="pestGastos" data-v="${k}">${n}</button>`).join('')}</div>`;
const NOM_TIPO = { gastos: 'Gastos', ingresos: 'Depósitos', todo: 'Todo' };
function filtrosPuestos() {
  const f = E.f, L = [];
  if (f.tipo !== 'gastos') L.push(['tipo', f.tipo === 'todo' ? 'Gastos y depósitos' : 'Depósitos']);
  if (f.cat) L.push(['cat', (CATS[f.cat] || CATS.otros).n]);
  if (f.sub) L.push(['sub', cap(f.sub)]);
  if (f.tj) L.push(['tj', tjCorta(f.tj)]);
  if (f.g || f.k) L.push(['com', (E.movs.find((m) => (f.g ? m.g === f.g : m.k === f.k)) || { nombre: 'Comercio' }).nombre]);
  if (f.desde) L.push(['fecha', rangoTexto(f.desde, f.hasta)]); else if (f.todo) L.push(['fecha', 'Todo el historial']);
  return L;
}
function hojaFiltros() {
  const f = E.f, n = filtrarMovs().length, chip = (on, acc, v, t, ex = '') => `<button class="chip ${on ? 'on' : ''}" aria-pressed="${on}" data-acc="${acc}" data-v="${esc(v)}">${ex}${esc(t)}</button>`;
  const cats = [...new Set(E.movs.filter((m) => (f.tipo === 'ingresos' ? m.tipo === 'deposito' : f.tipo === 'gastos' ? esGasto(m) : true)).map((m) => m.cat))].sort((a, b) => Object.keys(CATS).indexOf(a) - Object.keys(CATS).indexOf(b));
  const y = $('#hoja').hidden ? 0 : $('#hoja').scrollTop;
  abrirHoja(`${cabHoja('Filtrar')}
    <div class="seg">${Object.entries(NOM_TIPO).map(([v, t]) => `<button class="${f.tipo === v ? 'on' : ''}" data-acc="tipoMov" data-v="${v}">${t}</button>`).join('')}</div>
    <h4>De cuándo</h4><div class="seg"><button class="${!f.todo && !f.desde ? 'on' : ''}" data-acc="cuandoMov" data-v="">${esc(cap(fMes(f.mes || mesDe(iso(hoy())))))}</button><button class="${f.todo && !f.desde ? 'on' : ''}" data-acc="cuandoMov" data-v="1">Todo</button></div>
    ${E.tarjetasVistas.length > 1 ? `<h4>Con qué tarjeta</h4><div class="chips fila-w">${chip(!f.tj, 'tjMov', '', 'Todas')}${E.tarjetasVistas.map((t) => chip(f.tj === t, 'tjMov', t, tjCorta(t), t === 'EFECTIVO' ? '' : miniP(fichaTarjeta(t)))).join('')}</div>` : ''}
    <h4>En qué</h4><div class="chips fila-w">${chip(!f.cat, 'catMov', '', 'Todo')}${cats.map((c) => chip(f.cat === c, 'catMov', c, CATS[c].n, `<span class="pt" style="--c:${CATS[c].c}"></span>`)).join('')}</div>
    ${f.cat && SUBS[f.cat] ? `<h4>${esc(CATS[f.cat].n)}: qué fue</h4><div class="chips fila-w">${chip(!f.sub, 'subMov', '', 'Todo')}${SUBS[f.cat].filter((x) => E.movs.some((m) => m.cat === f.cat && m.sub === x)).map((x) => chip(f.sub === x, 'subMov', x, cap(x))).join('')}</div>` : ''}
    <div class="pie-f"><button class="btn primario ancho" data-acc="cerrar">Ver ${n} ${n === 1 ? 'movimiento' : 'movimientos'}</button>${filtrosPuestos().length ? '<button class="btn ancho liso" data-acc="quitaFiltro" data-k="todos">Quitar filtros</button>' : ''}</div>`);
  $('#hoja').scrollTop = y;
}
const trasFiltro = () => { E.f.limite = 120; repintar(); if (!$('#hoja').hidden && !$('#hoja').classList.contains('sale')) hojaFiltros(); };

function vistaMovimientos() {
  const f = E.f;
  if (!f.mes) f.mes = mesDe(iso(hoy()));
  const lista = filtrarMovs();
  const total = suma(lista.filter(f.cat === 'propias' ? (m) => m.tipo !== 'deposito' : f.tipo === 'ingresos' ? esIngreso : esGasto));
  const porMes = !f.q.trim() && !f.todo && !f.desde;
  // Contra el mes anterior con los mismos filtros; si el mes va a medias, hasta el mismo día.
  let antes = 0;
  if (porMes && f.tipo !== 'todo') { const kA = mesMas(f.mes, -1), d = pad(hoy().getDate()), a = f.mes === mesDe(iso(hoy())); E.f = { ...f, mes: kA }; antes = suma(filtrarMovs().filter((m) => !a || m.f.slice(8) <= d)); E.f = f; }

  // Agrupar por día
  let html = '';
  let diaActual = '';
  let mesActual = '';
  let abierto = false;
  const totDia = {}, totMes = {};
  for (const m of lista) { const v = (f.tipo === 'ingresos' ? esIngreso(m) : esGasto(m) || (f.cat === 'propias' && m.tipo !== 'deposito')) ? m.m : 0; totDia[m.f] = (totDia[m.f] || 0) + v; totMes[mesDe(m.f)] = (totMes[mesDe(m.f)] || 0) + v; }
  if (f.orden) html = lista.length ? listaOrdenada(lista, f.orden, f.tj, f.limite) : '';
  else for (const m of lista.slice(0, f.limite)) {
    if (m.f !== diaActual) {
      if (abierto) html += '</div>';
      diaActual = m.f;
      if (!porMes && mesDe(m.f) !== mesActual) { mesActual = mesDe(m.f); html += `<h2 class="mes-sep pega"><span>${esc(cap(fMes(mesActual)))}</span><b class="num">${fmt(totMes[mesActual])}</b></h2>`; }
      html += `${cabDia(m.f, totDia[m.f], f.tj)}<div class="tarjeta plana">`;
      abierto = true;
    }
    html += filaMov(m);
  }
  if (abierto) html += '</div>';
  if (lista.length > f.limite) html += `<div class="centro" style="margin-top:16px"><button class="btn" data-acc="masMovs">Ver ${Math.min(200, lista.length - f.limite)} más</button></div>`;

  const nf = filtrosPuestos();
  return `
  <header class="encabezado"><div><h1>Gastos</h1><div class="sub">${lista.length} ${lista.length === 1 ? 'movimiento' : 'movimientos'} · <span class="num">${fmt(total)}</span>${f.tipo === 'todo' && f.cat !== 'propias' ? ' de gasto' : ''}${antes ? ` · <span class="${total > antes ? 'sube' : 'baja'}">${total > antes ? '+' : '−'}${fmt(Math.abs(total - antes))}</span> vs ${MESES[+mesMas(f.mes, -1).slice(5) - 1]}` : ''}</div></div></header>
  ${pestanasGastos('lista')}
  <div class="busca-f"><label class="buscador">${ic('i-buscar')}<input id="q" type="search" placeholder="Buscar comercio, monto, nota…" value="${esc(f.q)}" autocomplete="off" enterkeyhint="search">
    ${f.q ? `<button data-acc="limpiarQ" aria-label="Borrar búsqueda">${ic('i-x')}</button>` : ''}</label>
    <button class="filtrar ${nf.length ? 'on' : ''}" data-acc="filtros">${ic('i-ajustes')}Filtrar</button></div>
  ${nf.length ? `<div class="chips puestos">${nf.map(([k, n]) => `<button class="chip on" data-acc="quitaFiltro" data-k="${k}" aria-label="Quitar filtro ${esc(n)}">${esc(n)}${ic('i-x')}</button>`).join('')}</div>` : ''}
  ${porMes ? `${tiraMeses(f.mes, totalesMes(f.cat === 'propias' ? (m) => m.cat === 'propias' && m.tipo !== 'deposito' : f.tipo === 'ingresos' ? esIngreso : esGasto), 'mesIr')}${f.tipo === 'gastos' && !f.cat ? avisoFlujo(f.mes, f.tj) : ''}` : ''}
  ${lista.length > 1 ? segOrden(f.orden, 'ordenMov') : ''}
  ${html || `<div class="tarjeta" style="margin-top:14px">${vacio('i-buscar', 'Nada por aquí', f.q ? 'Prueba con otra palabra' : 'Sin movimientos con estos filtros')}</div>`}`;
}

/* ── Análisis ───────────────────────────────────────────────────────────── */
function rangoAnalisis() {
  const mesK = mesDe(iso(hoy()));
  const r = E.an.rango;
  if (r === 'mes') {
    const k = E.an.mes || mesK;
    return { desde: k + '-01', hasta: mesMas(k, 1) + '-01', meses: 1, etiqueta: cap(fMes(k)), prevDesde: mesMas(k, -1) + '-01' };
  }
  const n = { '3m': 3, '6m': 6, '12m': 12 }[r];
  if (n) {
    const desdeK = mesMas(mesK, -(n - 1));
    return { desde: desdeK + '-01', hasta: mesMas(mesK, 1) + '-01', meses: n, etiqueta: `Últimos ${n} meses`, prevDesde: mesMas(desdeK, -n) + '-01' };
  }
  const primero = E.movs.length ? E.movs[E.movs.length - 1].f : iso(hoy());
  const meses = Math.max(1, (hoy().getFullYear() - fecha(primero).getFullYear()) * 12 + hoy().getMonth() - fecha(primero).getMonth() + 1);
  return { desde: primero, hasta: mesMas(mesK, 1) + '-01', meses, etiqueta: `Desde ${fMes(mesDe(primero))}`, prevDesde: null };
}

function analisisResumen(R) {
  const g = gastos(R.desde, R.hasta);
  const total = suma(g);
  const prev = R.prevDesde ? suma(gastos(R.prevDesde, R.desde)) : 0;
  const ing = suma(E.movs.filter((m) => esIngreso(m) && m.f >= R.desde && m.f < R.hasta));
  const porCat = agrupar(g, 'cat');
  const prevCat = R.prevDesde ? Object.fromEntries(agrupar(gastos(R.prevDesde, R.desde), 'cat').map((x) => [x.k, x.total])) : {};
  const porComercio = agrupar(g, 'g').slice(0, 10);
  const porTj = agrupar(g.filter((m) => m.tj), 'tj');

  // 12 meses en columnas
  const mesK = mesDe(iso(hoy()));
  const doce = [];
  for (let i = 11; i >= 0; i--) {
    const k = mesMas(mesK, -i);
    doce.push({ k, et: MESES[fecha(k + '-01').getMonth()], tip: fMes(k), v: suma(gastos(k + '-01', mesMas(k, 1) + '-01')), actual: k + '-01' >= R.desde && k + '-01' < R.hasta });
  }
  const completos = doce.slice(0, 11).filter((x) => x.v > 0);
  const prom = completos.length ? completos.reduce((a, x) => a + x.v, 0) / completos.length : 0;

  // Día de la semana (promedio por día de calendario en el rango)
  const diasRango = Math.max(1, difDias(fecha(R.desde), new Date(Math.min(fecha(R.hasta), sumaDias(hoy(), 1)))));
  const porDow = [0, 0, 0, 0, 0, 0, 0];
  for (const m of g) porDow[fecha(m.f).getDay()] += m.m;
  const semanas = diasRango / 7;
  const dow = [1, 2, 3, 4, 5, 6, 0].map((d) => ({ et: DIAS[d], v: porDow[d] / Math.max(1, semanas), actual: true }));

  const delta = prev ? (total - prev) / prev : null;
  const recurrentes = pagosRecurrentes();

  return `

  <div class="mosaicos cuatro">
    <div class="mosaico"><div class="et">Gastaste</div><div class="va num">${fmt(total)}</div>
      <div class="de ${delta == null ? '' : delta > 0 ? 'sube' : 'baja'}">${delta == null ? `${g.length} movimientos` : `${ic(delta > 0 ? 'i-sube' : 'i-baja')}${Math.abs(Math.round(delta * 100))} % vs periodo anterior`}</div></div>
    <div class="mosaico"><div class="et">Al mes</div><div class="va num">${fmt(total / R.meses)}</div><div class="de">de ${fmt(ingresoMensual())} que ganas</div></div>
    <div class="mosaico"><div class="et">Depósitos</div><div class="va num">${fmt(ing)}</div><div class="de">recibidos</div></div>
    <div class="mosaico"><div class="et">Gasto típico</div><div class="va num">${fmt(mediana(g.filter((m) => m.tipo === 'compra').map((m) => m.m)))}</div><div class="de">por compra (mediana)</div></div>
  </div>
  ${bloqueCambio(R.meses === 1 ? mesDe(R.desde) : mesDe(iso(hoy())))}

  <div class="rejilla">
    <div>
      <div class="seccion"><h2>Gasto por mes</h2></div>
      <div class="tarjeta">
        <div class="texto-2 peq">Últimos 12 meses · promedio ${fmt(prom)}</div>
        ${graficaColumnas(doce, { prom, alto: 190 })}
        <div class="leyenda"><span><i style="--c:var(--dato)"></i>Gasto del mes</span><span><i class="linea" style="--c:var(--texto-2)"></i>Promedio</span></div>
        ${tablaDatos(doce.map((x) => [fMes(x.k), fmt(x.v)]), ['Mes', 'Gasto'])}
      </div>
      <div class="seccion"><h2>Por categoría</h2></div>
      <div class="tarjeta plana" data-desde="${R.desde}" data-hasta="${R.hasta}">${porCat.length > 1 ? dona(porCat.map((g) => ({ v: g.total, k: g.k, t: 'cat', n: (CATS[g.k] || CATS.otros).n, c: (CATS[g.k] || CATS.otros).c })), { centro: fmt(total), pie: 'gastado', acc: 'exEntrar' }) : ''}${listaCategoriasAnalisis(porCat, prevCat, total, R)}</div>
      ${bloqueDesglose(g, R)}
    </div>
    <div>
      <div class="seccion"><h2>Dónde más gastas</h2></div>
      <div class="tarjeta plana">${porComercio.map((x) => {
        const m0 = x.movs[0]; const cat = CATS[m0.cat] || CATS.otros;
        return `<button class="fila" data-acc="fichaComercio" data-g="${esc(x.k)}">
          <span class="cat-ic" style="--c:${cat.c}">${ic('c-' + m0.cat)}</span>
          <span class="cuerpo"><span class="t1">${esc(m0.nombre)}</span><span class="t2">${x.n} ${x.n === 1 ? 'vez' : 'veces'} · ${esc(cat.n)}</span></span>
          <span class="monto num">${fmt(x.total)}</span></button>`;
      }).join('') || vacio('i-cartera', 'Sin gastos', '')}</div>

      <div class="seccion"><h2>Qué día gastas más</h2></div>
      <div class="tarjeta"><div class="texto-2 peq">Promedio por día de la semana</div>
        ${graficaColumnas(dow, { alto: 150, etiquetaTodas: false })}
        ${tablaDatos(dow.map((x) => [x.et, fmt(x.v)]), ['Día', 'Promedio'])}</div>

      ${recurrentes.length ? `<div class="seccion"><h2>Pagos que se repiten</h2><span class="texto-3 peq">${fmt(recurrentes.reduce((a, r) => a + r.prom, 0))}/mes</span></div>
      <div class="tarjeta plana">${recurrentes.map((r) => `<button class="fila" data-acc="fichaComercio" data-g="${esc(r.g)}">
          <span class="cat-ic" style="--c:${(CATS[r.cat] || CATS.otros).c}">${ic('c-' + r.cat)}</span>
          <span class="cuerpo"><span class="t1">${esc(r.nombre)}</span><span class="t2">${r.meses} de los últimos 4 meses</span></span>
          <span class="monto num">${fmt(r.prom)}<small>al mes</small></span></button>`).join('')}</div>` : ''}

      ${porTj.length > 1 ? `<div class="seccion"><h2>Por tarjeta o cuenta</h2></div>
      <div class="tarjeta plana">${porTj.map((x) => `<button class="fila" data-acc="verTarjeta" data-tj="${esc(x.k)}">
          <span class="cat-ic" style="--c:var(--texto-2)">${ic('i-tarjeta')}</span>
          <span class="cuerpo"><span class="t1">${esc(nombreTarjeta(x.k))}</span><span class="t2">${x.n} movimientos · ${Math.round((x.total / total) * 100)} %</span></span>
          <span class="monto num">${fmt(x.total)}</span></button>`).join('')}</div>` : ''}
    </div>
  </div>`;
}

function listaCategoriasAnalisis(grupos, prev, total, R) {
  if (!grupos.length) return vacio('i-cartera', 'Sin gastos', 'en este periodo');
  return grupos.map((g) => {
    const cat = CATS[g.k] || CATS.otros;
    const p = prev[g.k] || 0;
    const d = R.prevDesde && p ? (g.total - p) / p : null;
    return `<button class="cat-fila" style="--c:${cat.c}" data-acc="verCategoria" data-cat="${g.k}" data-desde="${R.desde}" data-hasta="${R.hasta}">
      <span class="cat-ic">${ic('c-' + g.k)}</span>
      <span class="cuerpo"><span class="arriba"><b>${esc(cat.n)}</b><span class="monto num">${fmt(g.total)}</span></span>
      <span class="barrita"><i style="width:${((g.total / grupos[0].total) * 100).toFixed(1)}%"></i></span>
      <span class="abajo"><span>${Math.round((g.total / total) * 100)} % · ${fmt(g.total / R.meses)} al mes</span>
      <span class="${d == null ? '' : d > 0.05 ? 'sube' : d < -0.05 ? 'baja' : ''}">${d == null ? (R.prevDesde ? 'nuevo' : '') : `${d > 0 ? '+' : ''}${Math.round(d * 100)} %`}</span></span></span></button>`;
  }).join('');
}

function mediana(xs) {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const i = Math.floor(s.length / 2);
  return s.length % 2 ? s[i] : (s[i - 1] + s[i]) / 2;
}

function pagosRecurrentes() {
  const mesK = mesDe(iso(hoy()));
  const ventana = [1, 2, 3, 4].map((i) => mesMas(mesK, -i));
  const desde = ventana[3] + '-01';
  const hasta = mesK + '-01';
  const out = [];
  for (const x of agrupar(gastos(desde, hasta).filter((m) => m.tipo === 'compra' && !m.msi && !m.pt), 'g')) {
    const porMes = {};
    for (const m of x.movs) porMes[mesDe(m.f)] = (porMes[mesDe(m.f)] || 0) + m.m;
    const vals = Object.values(porMes);
    if (vals.length < 3) continue;
    const prom = vals.reduce((a, v) => a + v, 0) / vals.length;
    const sd = Math.sqrt(vals.reduce((a, v) => a + (v - prom) ** 2, 0) / vals.length);
    const veces = x.n / vals.length;
    if (sd / prom < 0.25 && veces <= 2) out.push({ g: x.k, nombre: x.movs[0].nombre, cat: x.movs[0].cat, prom, meses: vals.length });
  }
  return out.sort((a, b) => b.prom - a.prom).slice(0, 8);
}

const vecesTxt = (v) => { const r = v >= 3 ? Math.round(v) : Math.round(v * 10) / 10; return `${String(r).replace('.', ',')} ${r === 1 ? 'vez' : 'veces'}`; };
/* ── Análisis a fondo: pestañas ─────────────────────────────────────────── */
const FRANJAS = [['Madrugada', 0, 6], ['Mañana', 6, 12], ['Mediodía', 12, 16], ['Tarde', 16, 20], ['Noche', 20, 24]];
const horaDe = (m) => (m.h ? +m.h.slice(0, 2) : null);
const DIAS_LMD = [1, 2, 3, 4, 5, 6, 0];

const navMes = (acc, k, et) => `<div class="navmes"><button class="icono-btn" data-acc="${acc}" data-d="-1" aria-label="Mes anterior">${ic('i-izq')}</button><b>${esc(et)}</b><button class="icono-btn" data-acc="${acc}" data-d="1" aria-label="Mes siguiente" ${k >= mesDe(iso(hoy())) ? 'disabled style="opacity:.35"' : ''}>${ic('i-der')}</button></div>`;
function selectorRango(R) {
  const rangos = [['mes', 'Mes'], ['3m', '3 meses'], ['6m', '6 meses'], ['12m', '1 año'], ['todo', 'Todo']];
  return `<label class="periodo">${ic('i-calendario')}<span>Periodo</span><select data-sel="rango" aria-label="Periodo">${rangos.map(([r, n]) => `<option value="${r}" ${E.an.rango === r ? 'selected' : ''}>${n}</option>`).join('')}</select></label>${E.an.rango === 'mes' ? navMes('mesAn', E.an.mes || mesDe(iso(hoy())), R.etiqueta) : ''}`;
}
document.addEventListener('change', (e) => { if (e.target.dataset && e.target.dataset.sel === 'rango') ACC.rango({ v: e.target.value }); });
function vistaAnalisis() {
  const v = ['dia', 'comparar', 'habitos'].includes(E.an.vista) ? E.an.vista : 'resumen', R = rangoAnalisis();
  const k = E.an.mesDia || mesDe(iso(hoy()));
  const cuerpo = v === 'comparar' ? analisisComparar() + analisisTendencias() : v === 'dia' ? navMes('mesDia', k, cap(fMes(k))) + analisisDia() : selectorRango(R) + (v === 'habitos' ? analisisHabitos(R) : analisisResumen(R));
  return `<header class="encabezado"><div><h1>Gastos</h1><div class="sub">${{ dia: 'Cada día, a detalle', comparar: 'Qué cambió y por qué', habitos: 'Cuándo y cómo gastas' }[v] || esc(R.etiqueta)}</div></div><button class="btn chico" data-acc="explorar" data-desde="${R.desde}" data-hasta="${R.hasta}">Explorar</button></header>
    ${pestanasGastos(v)}${cuerpo}`;
}
const conAtras = (t, sub) => `<header class="encabezado con-volver"><button class="icono-btn" data-acc="atras" aria-label="Regresar">${ic('i-izq')}</button><div><h1>${t}</h1><div class="sub">${sub}</div></div></header>`;
function vistaAhorro() { const R = rangoAnalisis(); return conAtras('Gastar menos', esc(R.etiqueta)) + selectorRango(R) + analisisAhorro(R); }
function vistaAlertas() { return conAtras('Avisos', 'Cargos raros y lo que viene') + analisisAlertas(); }

/* Escala secuencial (un solo tono, de claro a oscuro) para los mapas de calor */
function nivelesCalor(valores) {
  const v = valores.filter((x) => x > 0).sort((a, b) => a - b);
  if (!v.length) return () => 0;
  const q = (p) => v[Math.min(v.length - 1, Math.floor(p * v.length))];
  const cortes = [q(0.2), q(0.45), q(0.7), q(0.9)];
  return (x) => (x <= 0 ? 0 : 1 + cortes.filter((c) => x > c).length);
}
const leyendaCalor = () => `<div class="leyenda-calor"><span>Menos</span>${[0, 1, 2, 3, 4, 5].map((n) => `<i class="c${n}"></i>`).join('')}<span>Más</span></div>`;

/* ── Día a día ──────────────────────────────────────────────────────────── */
function analisisDia() {
  const mesK = mesDe(iso(hoy()));
  const k = E.an.mesDia || mesK;
  const [y, mo] = k.split('-').map(Number);
  const diasMes = new Date(y, mo, 0).getDate();
  const actual = k === mesK;
  const pasados = actual ? hoy().getDate() : diasMes;
  const g = gastos(k + '-01', mesMas(k, 1) + '-01');
  const porDia = {}; const nDia = {};
  for (const m of g) { porDia[m.f] = (porDia[m.f] || 0) + m.m; nDia[m.f] = (nDia[m.f] || 0) + 1; }
  const total = suma(g);
  const promDia = total / pasados;
  const proy = actual ? promDia * diasMes : total;
  const diaS = (d) => `${k}-${pad(d)}`;
  let sinGasto = 0; let racha = 0; let rachaMax = 0;
  for (let d = 1; d <= pasados; d++) { if (!porDia[diaS(d)]) { sinGasto++; racha++; rachaMax = Math.max(rachaMax, racha); } else racha = 0; }
  const presMes = +E.aj.pago_monto ? ingresoMensual() * (1 - (+E.aj.meta_ahorro || 0) / 100) : 0;

  // Calendario de calor
  const nivel = nivelesCalor(Object.values(porDia));
  const offset = (new Date(y, mo - 1, 1).getDay() + 6) % 7;
  let cal = `<div class="calendario">${['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((d) => `<span class="cab">${d}</span>`).join('')}`;
  for (let i = 0; i < offset; i++) cal += '<span></span>';
  for (let d = 1; d <= diasMes; d++) {
    const f = diaS(d); const v = porDia[f] || 0; const futuro = actual && d > pasados;
    cal += `<button class="dia-cal c${futuro ? 'f' : nivel(v)} ${actual && d === pasados ? 'hoy' : ''}" ${futuro ? 'disabled' : `data-acc="verDia" data-f="${f}"`} data-tip="${esc(`<b>${cap(fDia(f))}</b> · ${v ? fmt(v) : 'sin gastos'}`)}">
      <b>${d}</b><small>${v ? fmtK(v) : ''}</small></button>`;
  }
  cal += '</div>';

  // Acumulado del mes contra el mes pasado y contra tu presupuesto
  const prevK = mesMas(k, -1);
  const [py, pm] = prevK.split('-').map(Number);
  const diasPrev = new Date(py, pm, 0).getDate();
  const prevPorDia = {};
  for (const m of gastos(prevK + '-01', k + '-01')) prevPorDia[+m.f.slice(8)] = (prevPorDia[+m.f.slice(8)] || 0) + m.m;
  const acum = []; let s = 0;
  for (let d = 1; d <= pasados; d++) { s += porDia[diaS(d)] || 0; acum.push([d, s]); }
  const acumPrev = []; s = 0;
  for (let d = 1; d <= diasPrev; d++) { s += prevPorDia[d] || 0; acumPrev.push([d, s]); }
  const series = [
    { nombre: cap(MESES_L[pm - 1]), clase: 'l-prev', pts: acumPrev },
    { nombre: cap(MESES_L[mo - 1]), clase: 'l-act', pts: acum, etiquetaFinal: true },
  ];
  if (presMes) series.unshift({ nombre: 'Tu presupuesto', clase: 'l-pres', pts: [[1, presMes / diasMes], [diasMes, presMes]] });

  const caros = Object.entries(porDia).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const dowHoy = hoy().getDay();
  const mismosDias = [];
  for (let i = 1; i <= 8; i++) { const f = iso(sumaDias(hoy(), -7 * i)); mismosDias.push(suma(gastos(f, iso(sumaDias(fecha(f), 1))))); }
  const promMismoDia = mismosDias.reduce((a, b) => a + b, 0) / mismosDias.length;
  const gHoy = suma(gastos(iso(hoy()), iso(sumaDias(hoy(), 1))));

  return `
  <div class="mosaicos cuatro">
    <div class="mosaico"><div class="et">${actual ? 'Llevas este mes' : 'Gastaste'}</div><div class="va num">${fmt(total)}</div><div class="de">${g.length} movimientos</div></div>
    <div class="mosaico"><div class="et">Promedio por día</div><div class="va num">${fmt(promDia)}</div><div class="de">mediana ${fmt(mediana(Object.values(porDia)))} los días que gastas</div></div>
    <div class="mosaico"><div class="et">${actual ? 'Así cerrarías el mes' : 'Días sin gastar'}</div><div class="va num">${actual ? fmt(proy) : sinGasto}</div>
      <div class="de ${actual && presMes ? (proy > presMes ? 'sube' : 'baja') : ''}">${actual ? (presMes ? `${proy > presMes ? 'arriba' : 'abajo'} de tu presupuesto por ${fmt(Math.abs(proy - presMes))}` : 'al ritmo de hoy') : `racha más larga: ${rachaMax}`}</div></div>
    <div class="mosaico"><div class="et">${actual ? 'Días sin gastar' : 'Día más caro'}</div><div class="va num">${actual ? `${sinGasto} de ${pasados}` : caros[0] ? fmt(caros[0][1]) : '—'}</div>
      <div class="de">${actual ? `racha más larga: ${rachaMax} día${rachaMax === 1 ? '' : 's'}` : caros[0] ? esc(fDia(caros[0][0])) : ''}</div></div>
  </div>
  ${actual ? `<div class="tarjeta" style="margin-top:12px;display:flex;gap:12px;align-items:center">
    <span class="cat-ic" style="--c:var(--acento)">${ic('i-calendario')}</span>
    <span class="peq texto-2" style="flex:1">Hoy llevas <b style="color:var(--texto)">${fmt(gHoy)}</b>. Un ${DIAS_L[dowHoy]} normal gastas <b style="color:var(--texto)">${fmt(promMismoDia)}</b> (promedio de los últimos 8).</span></div>` : ''}
  <div class="rejilla">
    <div>
      <div class="seccion"><h2>Calendario</h2><span class="texto-3 peq">toca un día</span></div>
      <div class="tarjeta">${cal}${leyendaCalor()}</div>
    </div>
    <div>
      <div class="seccion"><h2>Cómo se acumula</h2></div>
      <div class="tarjeta"><div class="texto-2 peq">Gasto acumulado por día del mes</div>
        ${graficaLinea(series, { maxX: Math.max(diasMes, diasPrev), alto: 220 })}
        <div class="leyenda">${series.map((x) => `<span><i class="linea ${x.clase}"></i>${esc(x.nombre)}</span>`).join('')}</div>
        ${tablaDatos(acum.map(([d, v]) => [`${d} de ${MESES[mo - 1]}`, fmt(v)]), ['Día', 'Acumulado'])}</div>
      <div class="seccion"><h2>Días más caros</h2></div>
      <div class="tarjeta plana">${caros.map(([f, v]) => {
        const top = agrupar(gastos(f, iso(sumaDias(fecha(f), 1))), 'g')[0];
        return `<button class="fila" data-acc="verDia" data-f="${f}"><span class="cat-ic" style="--c:var(--acento)">${ic('i-calendario')}</span>
          <span class="cuerpo"><span class="t1">${esc(cap(fDiaLargo(f)))}</span><span class="t2">${nDia[f]} movimientos · sobre todo ${esc(top ? top.movs[0].nombre : '')}</span></span>
          <span class="monto num">${fmt(v)}</span></button>`;
      }).join('') || vacio('i-calendario', 'Sin gastos', 'en este mes')}</div>
    </div>
  </div>`;
}

function hojaDia(f, tj) {
  const lista = E.movs.filter((m) => m.f === f && (!tj || m.tj === tj)).sort((a, b) => (a.h || '').localeCompare(b.h || ''));
  const g = lista.filter(esGasto);
  const porCat = agrupar(g, 'cat');
  abrirHoja(`${cabHoja(cap(fDiaLargo(f)))}
    <div class="grande" style="padding-bottom:8px"><div class="m num">${fmt(suma(g))}</div><div class="d">${g.length} gasto${g.length === 1 ? '' : 's'}${lista.length > g.length ? ` · ${lista.length - g.length} otros movimientos` : ''}</div></div>
    ${porCat.length ? `<div class="chips" style="margin:0 -18px 6px;padding:0 18px">${porCat.map((c) => `<span class="chip" style="--c:${CATS[c.k].c}"><span class="pt"></span>${esc(CATS[c.k].n)} ${fmt(c.total)}</span>`).join('')}</div>` : ''}
    ${tj ? (() => { const t = suma(E.movs.filter((m) => m.f === f && esGasto(m))); return t > suma(g) + 0.5 ? `<button class="salida" data-acc="verDia" data-f="${f}"><span class="cat-ic" style="--c:var(--dato)">${ic('i-calendario')}</span><span><b>Con todo gastaste ${fmt(t)}</b><small>Ver el día completo</small></span>${ic('i-der')}</button>` : ''; })() : resumenDia(f)}
    <div class="tarjeta plana" style="box-shadow:none;background:var(--sup-2)">${lista.map(filaConNota).join('') || vacio('i-calendario', 'Sin movimientos', '')}</div>
    ${tj ? '' : `<div class="dos" style="margin-top:12px"><button class="btn" data-acc="verDia" data-f="${masDias(f, -1)}">Día anterior</button><button class="btn" data-acc="verDia" data-f="${masDias(f, 1)}" ${f >= iso(hoy()) ? 'disabled' : ''}>Día siguiente</button></div>`}`);
}

/* ── Hábitos ────────────────────────────────────────────────────────────── */
function diasDelRango(R) {
  const fin = new Date(Math.min(fecha(R.hasta), sumaDias(hoy(), 1)));
  return Math.max(1, difDias(fecha(R.desde), fin));
}
function pagosEntre(desde, hasta) {
  const out = []; const aj = E.aj; const a = fecha(desde); const b = fecha(hasta);
  if (aj.frecuencia === 'catorcenal') {
    let d = fecha(aj.pago_ref || desde);
    while (d > a) d = sumaDias(d, -14);
    for (; d < b; d = sumaDias(d, 14)) if (d >= a) out.push(iso(d));
  } else {
    for (let x = new Date(a.getFullYear(), a.getMonth(), 1); x < b; x = new Date(x.getFullYear(), x.getMonth() + 1, 1)) {
      const dias = aj.frecuencia === 'quincenal' ? [15, new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate()] : [Math.min(28, +aj.pago_dia || 1)];
      for (const d of dias) { const f = new Date(x.getFullYear(), x.getMonth(), d); if (f >= a && f < b) out.push(iso(f)); }
    }
  }
  return out;
}

function analisisHabitos(R) {
  const g = gastos(R.desde, R.hasta);
  if (!g.length) return `<div class="tarjeta" style="margin-top:14px">${vacio('i-grafica', 'Sin gastos', 'en este periodo')}</div>`;
  const dias = diasDelRango(R);
  const semanas = dias / 7;
  const total = suma(g);

  // Por hora (sólo compras: una transferencia a medianoche no es un hábito de consumo)
  const compras = g.filter((m) => m.tipo === 'compra');
  const totalCompras = suma(compras) || 1;
  const porHora = Array(24).fill(0); const nHora = Array(24).fill(0);
  for (const m of compras) { const h = horaDe(m); if (h != null) { porHora[h] += m.m; nHora[h]++; } }
  const horas = porHora.map((v, h) => ({ et: h % 3 === 0 ? `${h}` : '', tip: `${h}:00 a ${h}:59 · ${nHora[h]} compras`, v: v / R.meses, actual: true }));
  const madrugada = compras.filter((m) => { const h = horaDe(m); return h != null && h < 6; });
  const noche = compras.filter((m) => { const h = horaDe(m); return h != null && h >= 20; });

  // Día × franja (promedio por semana)
  const mat = DIAS_LMD.map(() => FRANJAS.map(() => 0));
  for (const m of compras) {
    const h = horaDe(m); if (h == null) continue;
    const fi = FRANJAS.findIndex(([, a, b]) => h >= a && h < b);
    mat[DIAS_LMD.indexOf(fecha(m.f).getDay())][fi] += m.m / semanas;
  }
  const nivel = nivelesCalor(mat.flat());
  const mapa = `<div class="mapa-franjas"><span></span>${FRANJAS.map(([n]) => `<span class="cab">${n}</span>`).join('')}
    ${DIAS_LMD.map((d, i) => `<span class="cab izq">${DIAS[d]}</span>${FRANJAS.map((fr, j) => `<span class="celda c${nivel(mat[i][j])}" data-tip="${esc(`<b>${cap(DIAS_L[d])}, ${fr[0].toLowerCase()}</b> · ${fmt(mat[i][j])} por semana`)}">${mat[i][j] >= 50 ? fmtK(mat[i][j]) : ''}</span>`).join('')}`).join('')}</div>`;

  // Fin de semana contra entre semana (por día de calendario)
  let nFin = 0; let nSem = 0;
  for (let x = fecha(R.desde); x < new Date(Math.min(fecha(R.hasta), sumaDias(hoy(), 1))); x = sumaDias(x, 1)) (x.getDay() % 6 === 0 ? nFin++ : nSem++);
  const gFin = suma(g.filter((m) => fecha(m.f).getDay() % 6 === 0));
  const diaFin = gFin / Math.max(1, nFin); const diaSem = (total - gFin) / Math.max(1, nSem);

  // Gastos hormiga: compras chicas (< $150)
  const hormiga = g.filter((m) => m.tipo === 'compra' && m.m < 150);
  const hormigaTop = agrupar(hormiga, 'g').sort((a, b) => b.n - a.n).slice(0, 5);

  // Frecuencia por comercio
  const frecuentes = agrupar(g.filter((m) => m.tipo === 'compra'), 'g').sort((a, b) => b.n - a.n).slice(0, 8);

  // Subcategorías
  const subs = agrupar(g.map((m) => ({ ...m, sc: m.cat + '|' + (m.sub || '') })), 'sc').slice(0, 12);

  // Efecto del día de pago: gasto por día en los 3 días después de cobrar contra el resto
  let efecto = '';
  if (+E.aj.pago_monto) {
    const pagos = pagosEntre(iso(sumaDias(fecha(R.desde), -31)), R.hasta).map(fecha);
    let gCerca = 0; let dCerca = 0; let gLejos = 0; let dLejos = 0;
    const porDia = {}; for (const m of g) porDia[m.f] = (porDia[m.f] || 0) + m.m;
    for (let x = fecha(R.desde); x < new Date(Math.min(fecha(R.hasta), hoy())); x = sumaDias(x, 1)) {
      const ult = pagos.filter((p) => p <= x).pop();
      if (!ult) continue;
      const cerca = difDias(ult, x) < 3;
      const v = porDia[iso(x)] || 0;
      if (cerca) { gCerca += v; dCerca++; } else { gLejos += v; dLejos++; }
    }
    if (dCerca && dLejos) {
      const a = gCerca / dCerca; const b = gLejos / dLejos;
      efecto = `<div class="tarjeta dato"><span class="cat-ic" style="--c:var(--acento)">${ic('i-cartera')}</span><div>
        <b>Los 3 días después de cobrar gastas ${fmt(a)} al día</b><div class="texto-2 peq">El resto de los días, ${fmt(b)}. ${a > b * 1.3 ? `Es ${(a / b).toFixed(1)} veces más: el dinero recién cobrado se va rápido.` : 'Tu gasto es parejo durante el periodo.'}</div></div></div>`;
    }
  }

  return `
  <div class="mosaicos cuatro">
    <div class="mosaico"><div class="et">Compras al día</div><div class="va num">${(g.filter((m) => m.tipo === 'compra').length / dias).toFixed(1)}</div><div class="de">ticket típico ${fmt(mediana(g.filter((m) => m.tipo === 'compra').map((m) => m.m)))}</div></div>
    <div class="mosaico"><div class="et">Fin de semana</div><div class="va num">${fmt(diaFin)}</div><div class="de ${diaFin > diaSem ? 'sube' : 'baja'}">al día · entre semana ${fmt(diaSem)}</div></div>
    <div class="mosaico"><div class="et">Gastos hormiga</div><div class="va num">${fmt(suma(hormiga) / R.meses)}</div><div class="de">al mes · ${Math.round(hormiga.length / R.meses)} compras chicas</div></div>
    <div class="mosaico"><div class="et">De noche y madrugada</div><div class="va num">${fmt((suma(noche) + suma(madrugada)) / R.meses)}</div><div class="de">al mes · ${Math.round(((suma(noche) + suma(madrugada)) / totalCompras) * 100)} % de tus compras</div></div>
  </div>
  ${efecto}
  <div class="rejilla">
    <div>
      <div class="seccion"><h2>A qué hora gastas</h2></div>
      <div class="tarjeta"><div class="texto-2 peq">Compras: promedio al mes por hora del día</div>
        ${graficaColumnas(horas, { alto: 170, sinValores: true })}
        ${madrugada.length ? `<p class="peq texto-2" style="margin:10px 0 0">Entre 12 y 6 de la mañana: <b style="color:var(--texto)">${fmt(suma(madrugada) / R.meses)} al mes</b> en ${madrugada.length} compras, sobre todo en ${esc(agrupar(madrugada, 'g').slice(0, 2).map((x) => x.movs[0].nombre).join(' y '))}.</p>` : ''}
        ${tablaDatos(porHora.map((v, h) => [`${h}:00`, fmt(v / R.meses)]), ['Hora', 'Al mes'])}</div>
      ${histogramaTickets(g, R)}
      <div class="seccion"><h2>Día y momento</h2><span class="texto-3 peq">compras por semana</span></div>
      <div class="tarjeta">${mapa}${leyendaCalor()}</div>
      <div class="seccion"><h2>En qué exactamente</h2><span class="texto-3 peq">subcategorías</span></div>
      <div class="tarjeta plana">${subs.map((x) => {
        const [cat, sub] = x.k.split('|'); const c = CATS[cat] || CATS.otros;
        return `<button class="cat-fila" style="--c:${c.c}" data-acc="verCategoria" data-cat="${cat}" data-sub="${esc(sub || '')}" data-desde="${R.desde}" data-hasta="${R.hasta}">
          <span class="cat-ic">${ic('c-' + cat)}</span>
          <span class="cuerpo"><span class="arriba"><b>${esc(sub ? cap(sub) : c.n)}</b><span class="monto num">${fmt(x.total / R.meses)}<small class="texto-3"> /mes</small></span></span>
          <span class="barrita"><i style="width:${((x.total / subs[0].total) * 100).toFixed(1)}%"></i></span>
          <span class="abajo"><span>${esc(c.n)} · ${x.n} ${cat === 'transferencias' ? 'envíos' : 'compras'}</span><span>ticket ${fmt(x.total / x.n)}</span></span></span></button>`;
      }).join('')}</div>
    </div>
    <div>
      <div class="seccion"><h2>Gastos hormiga</h2><span class="texto-3 peq">compras de menos de $150</span></div>
      <div class="tarjeta plana">${hormigaTop.map((x) => `<button class="fila" data-acc="fichaComercio" data-g="${esc(x.k)}">
          <span class="cat-ic" style="--c:${CATS[x.movs[0].cat].c}">${ic('c-' + x.movs[0].cat)}</span>
          <span class="cuerpo"><span class="t1">${esc(x.movs[0].nombre)}</span><span class="t2">${vecesTxt(x.n)} · ${vecesTxt(x.n / R.meses)} al mes · ticket ${fmt(x.total / x.n)}</span></span>
          <span class="monto num">${fmt(x.total / R.meses)}<small>al mes</small></span></button>`).join('') || vacio('i-cartera', 'Sin gastos hormiga', '')}</div>
      <div class="seccion"><h2>A dónde vas más seguido</h2></div>
      <div class="tarjeta plana">${frecuentes.map((x) => `<button class="fila" data-acc="fichaComercio" data-g="${esc(x.k)}">
          <span class="cat-ic" style="--c:${CATS[x.movs[0].cat].c}">${ic('c-' + x.movs[0].cat)}</span>
          <span class="cuerpo"><span class="t1">${esc(x.movs[0].nombre)}</span><span class="t2">${vecesTxt(x.n / R.meses)} al mes · ticket ${fmt(x.total / x.n)}</span></span>
          <span class="monto num">${fmt(x.total / R.meses)}<small>al mes</small></span></button>`).join('')}</div>
    </div>
  </div>`;
}

/* ── Ahorrar ────────────────────────────────────────────────────────────── */
function analisisAhorro(R) {
  const g = gastos(R.desde, R.hasta);
  if (!g.length) return `<div class="tarjeta" style="margin-top:14px">${vacio('i-cartera', 'Sin gastos', 'en este periodo')}</div>`;
  const meses = R.meses;
  const nec = suma(g.filter((m) => m.esencial === true));
  const gus = suma(g.filter((m) => m.esencial === false));
  const otros = suma(g) - nec - gus;

  // Cada gasto evitable cae en UN solo grupo (para no contar doble el ahorro)
  const grupos = { apuestas: [], madrugada: [], hormiga: [], gustos: {} };
  for (const m of g) {
    if (m.cat === 'apuestas') { grupos.apuestas.push(m); continue; }
    if (m.esencial !== false) continue;
    const h = horaDe(m);
    if (h != null && h < 6) grupos.madrugada.push(m);
    else if (m.tipo === 'compra' && m.m < 150) grupos.hormiga.push(m);
    else { const k = m.cat + '|' + (m.sub || ''); (grupos.gustos[k] = grupos.gustos[k] || []).push(m); }
  }
  const acciones = [];
  if (grupos.apuestas.length) {
    const t = suma(grupos.apuestas) / meses;
    acciones.push({ icono: 'c-apuestas', c: CATS.apuestas.c, titulo: 'Deja las apuestas', ahorro: t,
      texto: `Apostaste ${fmt(t)} al mes en ${Math.round(grupos.apuestas.length / meses)} jugadas. Es dinero que casi siempre se pierde: poner un tope semanal o dejarlo es el ahorro más directo.` });
  }
  if (grupos.madrugada.length) {
    const t = suma(grupos.madrugada) / meses;
    acciones.push({ icono: 'i-alerta', c: '#6250d6', titulo: 'Cuida lo de la madrugada', ahorro: t * 0.5,
      texto: `Entre 12 y 6 a. m. se van ${fmt(t)} al mes (${esc(agrupar(grupos.madrugada, 'g').slice(0, 2).map((x) => x.movs[0].nombre).join(', '))}). Salir con un monto fijo en efectivo y dejar las tarjetas en casa suele cortarlo a la mitad.` });
  }
  if (grupos.hormiga.length) {
    const t = suma(grupos.hormiga) / meses;
    const top = agrupar(grupos.hormiga, 'g').sort((a, b) => b.n - a.n)[0];
    acciones.push({ icono: 'c-super', c: CATS.super.c, titulo: 'Junta los gastos hormiga', ahorro: t * 0.4,
      texto: `${Math.round(grupos.hormiga.length / meses)} compras chicas al mes suman ${fmt(t)}. La que más se repite: ${esc(top.movs[0].nombre)} (${vecesTxt(top.n / meses)} al mes). Comprar por paquete en el súper rinde más.` });
  }
  // Sólo hábitos: lo que se repite (3+ veces y al menos una vez al mes); un vuelo no es un hábito
  const topGustos = Object.entries(grupos.gustos).map(([k, ms]) => ({ k, ms, t: suma(ms) / meses }))
    .filter((x) => x.ms.length >= 3 && x.ms.length / meses >= 1).sort((a, b) => b.t - a.t).slice(0, 3);
  for (const x of topGustos) {
    const [cat, sub] = x.k.split('|');
    const visitas = x.ms.length / meses;
    acciones.push({ icono: 'c-' + cat, c: CATS[cat].c, titulo: `Baja una cuarta parte en ${sub || CATS[cat].n.toLowerCase()}`, ahorro: x.t * 0.25,
      texto: `Gastas ${fmt(x.t)} al mes en ${vecesTxt(visitas)} (ticket de ${fmt(x.t / visitas)}). Si en lugar de ${vecesTxt(visitas)} fueran ${vecesTxt(visitas * 0.75)}, ahorras ${fmt(x.t * 0.25)}.` });
  }
  acciones.sort((a, b) => b.ahorro - a.ahorro);
  const totalAhorro = acciones.reduce((a, x) => a + x.ahorro, 0);
  const recurrentes = pagosRecurrentes();

  // Ahorro real por mes (ingreso estimado − gasto)
  let ahorroReal = '';
  if (+E.aj.pago_monto) {
    const mesK = mesDe(iso(hoy()));
    const meta = ingresoMensual() * (+E.aj.meta_ahorro || 0) / 100;
    const filas = [];
    for (let i = 6; i >= 1; i--) { const k = mesMas(mesK, -i); filas.push({ k, v: ingresoMensual() - suma(gastos(k + '-01', mesMas(k, 1) + '-01')) }); }
    const prom = filas.reduce((a, f) => a + f.v, 0) / filas.length;
    ahorroReal = `<div class="seccion"><h2>Lo que de verdad ahorras</h2></div>
      <div class="tarjeta"><div class="texto-2 peq">Lo que ganas al mes (${fmt(ingresoMensual())}) menos lo que gastas</div>
      <div class="barras-signo">${filas.map((f) => {
        const max = Math.max(...filas.map((x) => Math.abs(x.v)), 1);
        return `<div class="fila-signo" data-tip="${esc(`<b>${cap(fMes(f.k))}</b> · ${f.v >= 0 ? 'ahorraste' : 'faltaron'} ${fmt(Math.abs(f.v))}`)}"><span>${esc(cap(MESES[fecha(f.k + '-01').getMonth()]))}</span>
          <span class="pista-signo"><i class="${f.v >= 0 ? 'pos' : 'neg'}" style="width:${((Math.abs(f.v) / max) * 50).toFixed(1)}%"></i></span>
          <b class="num ${f.v >= 0 ? 'baja' : 'sube'}">${f.v >= 0 ? '' : '−'}${fmt(Math.abs(f.v))}</b></div>`;
      }).join('')}</div>
      <p class="peq texto-2" style="margin:10px 0 0">${prom >= meta ? `En promedio ahorras ${fmt(prom)} al mes: cumples tu meta de ${fmt(meta)}.` : prom >= 0 ? `En promedio ahorras ${fmt(prom)} al mes; tu meta es ${fmt(meta)}. Te faltan ${fmt(meta - prom)}.` : `En promedio gastas ${fmt(-prom)} más de lo que ganas al mes. Revisa también tus transferencias: si alguna es entre tus cuentas, márcala.`}</p></div>`;
  }

  return `
  <section class="tarjeta heroe" style="margin-top:14px">
    <div class="etiqueta">${ic('i-chispa')}Podrías ahorrar</div>
    <div class="cifra num">${fmt(totalAhorro)}<small> al mes</small></div>
    <div class="detalle">${fmt(totalAhorro * 12)} al año con ${acciones.length} cambios, sin tocar lo necesario.</div>
    <div class="partes" role="img" aria-label="Necesario ${fmt(nec / meses)}, gustos ${fmt(gus / meses)}, sin clasificar ${fmt(otros / meses)} al mes">
      <i class="p-nec" style="flex:${nec}"></i><i class="p-gus" style="flex:${gus}"></i><i class="p-otr" style="flex:${otros}"></i></div>
    <div class="leyenda" style="margin-top:8px"><span><i class="p-nec"></i>Necesario ${fmt(nec / meses)}/mes</span><span><i class="p-gus"></i>Gustos ${fmt(gus / meses)}/mes</span>${otros ? `<span><i class="p-otr"></i>Transferencias y otros ${fmt(otros / meses)}/mes</span>` : ''}</div>
  </section>
  <div class="rejilla">
    <div>
      <div class="seccion"><h2>Qué hacer</h2><span class="texto-3 peq">de mayor a menor ahorro</span></div>
      ${acciones.map((a, i) => `<div class="tarjeta accion"><span class="cat-ic" style="--c:${a.c}">${ic(a.icono)}</span>
        <div><div class="arriba"><b>${i + 1}. ${esc(a.titulo)}</b><span class="monto num baja">+${fmt(a.ahorro)}<small>/mes</small></span></div>
        <div class="texto-2 peq">${a.texto}</div></div></div>`).join('') || `<div class="tarjeta">${vacio('i-check', '¡Vas muy bien!', 'No vemos gastos evitables grandes en este periodo.')}</div>`}
    </div>
    <div>
      ${bloqueHorasYRegla(R, g)}
      ${ahorroReal}
      ${recurrentes.length ? `<div class="seccion"><h2>Revisa lo que pagas cada mes</h2><span class="texto-3 peq">${fmt(recurrentes.reduce((a, r) => a + r.prom, 0))}/mes</span></div>
      <div class="tarjeta plana">${recurrentes.map((r) => `<button class="fila" data-acc="fichaComercio" data-g="${esc(r.g)}">
          <span class="cat-ic" style="--c:${(CATS[r.cat] || CATS.otros).c}">${ic('c-' + r.cat)}</span>
          <span class="cuerpo"><span class="t1">${esc(r.nombre)}</span><span class="t2">${r.meses} de los últimos 4 meses · ¿lo sigues usando?</span></span>
          <span class="monto num">${fmt(r.prom)}<small>al mes</small></span></button>`).join('')}</div>` : ''}
    </div>
  </div>`;
}

/* Línea acumulada (SVG). series: [{nombre, clase, pts:[[x,y]], etiquetaFinal}] */
function graficaLinea(series, { maxX, alto = 200 } = {}) {
  const W = 360; const H = Math.round(alto * 0.62); const top = 16; const bot = 20; const izq = 30; const der = 34;
  const maxY = Math.max(1, ...series.flatMap((s) => s.pts.map((p) => p[1])));
  const paso = niceStep(maxY); const tope = Math.ceil(maxY / paso) * paso;
  const x = (d) => izq + ((W - izq - der) * (d - 1)) / Math.max(1, maxX - 1);
  const y = (v) => top + (H - top - bot) * (1 - v / tope);
  let s = `<svg class="lienzo" viewBox="0 0 ${W} ${H}" role="img" aria-label="Gasto acumulado por día">`;
  for (let v = 0; v <= tope + 1e-6; v += paso) s += `<line class="rej" x1="${izq}" x2="${W - der}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}"/><text class="eje" x="0" y="${(y(v) + 4).toFixed(1)}">${fmtK(v)}</text>`;
  for (const d of [1, 8, 15, 22, maxX]) s += `<text class="eje" x="${x(d).toFixed(1)}" y="${H - 6}" text-anchor="middle">${d}</text>`;
  for (const se of series) {
    if (!se.pts.length) continue;
    s += `<polyline class="linea ${se.clase}" points="${se.pts.map(([d, v]) => `${x(d).toFixed(1)},${y(v).toFixed(1)}`).join(' ')}"/>`;
    if (se.etiquetaFinal) {
      const [d, v] = se.pts[se.pts.length - 1];
      s += `<circle class="punto ${se.clase}" cx="${x(d).toFixed(1)}" cy="${y(v).toFixed(1)}" r="4"/><text class="valor-col" x="${(x(d) + 6).toFixed(1)}" y="${(y(v) - 6).toFixed(1)}">${fmtK(v)}</text>`;
    }
  }
  const act = series.find((z) => z.etiquetaFinal);
  const prev = series.find((z) => z.clase === 'l-prev');
  for (let d = 1; d <= maxX; d++) {
    const a = act && act.pts[d - 1]; const p = prev && prev.pts[d - 1];
    if (!a && !p) continue;
    s += `<rect class="zona" x="${(x(d) - (W - izq - der) / maxX / 2).toFixed(1)}" y="0" width="${((W - izq - der) / maxX).toFixed(1)}" height="${H}" data-tip="${esc(`<b>Día ${d}</b>${a ? ` · llevas ${fmt(a[1])}` : ''}${p ? ` · el mes pasado ${fmt(p[1])}` : ''}`)}"/>`;
  }
  return `<div class="grafica">${s}</svg></div>`;
}

/* ── Más análisis: comparar, tendencias, alertas, ficha de comercio, tarjetas ── */
const comprasDe = (desde, hasta) => gastos(desde, hasta).filter((m) => m.tipo === 'compra');
const finMes = (k) => mesMas(k, 1) + '-01';
const horaPorPeso = () => {
  const horasMes = (+E.aj.horas_semana || 40) * 4.33;
  const ing = ingresoMensual();
  return ing > 0 ? horasMes / ing : 0; // horas de trabajo por cada peso
};
const horasTxt = (h) => (h >= 16 ? `${(h / 8).toFixed(1).replace('.0', '')} días de trabajo` : `${Math.round(h)} h de trabajo`);

/* Mini columnas (12 meses) para listas */
function miniColumnas(vals, { alto = 34, ancho = 120 } = {}) {
  const max = Math.max(...vals, 1); const b = ancho / vals.length; const w = Math.max(3, b * 0.62);
  return `<svg class="mini" viewBox="0 0 ${ancho} ${alto}" aria-hidden="true">${vals.map((v, i) => {
    const h = Math.max(v > 0 ? 2 : 0, (v / max) * (alto - 2));
    return `<rect x="${(i * b + (b - w) / 2).toFixed(1)}" y="${(alto - h).toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="1.5" class="${i === vals.length - 1 ? 'ult' : ''}"/>`;
  }).join('')}</svg>`;
}
const doceMeses = () => { const k = mesDe(iso(hoy())); return Array.from({ length: 12 }, (_, i) => mesMas(k, i - 11)); };

/* ── Ficha de un comercio ───────────────────────────────────────────────── */
function hojaComercio(g) {
  const ms = E.movs.filter((m) => m.g === g && esGasto(m));
  if (!ms.length) return;
  const m0 = ms[0]; const cat = CATS[m0.cat] || CATS.otros;
  const total = suma(ms); const tickets = ms.map((m) => m.m);
  const fechas = [...new Set(ms.map((m) => m.f))].sort();
  const huecos = fechas.slice(1).map((f, i) => difDias(fecha(fechas[i]), fecha(f)));
  const cada = huecos.length ? mediana(huecos) : null;
  const meses = doceMeses(); const porMes = meses.map((k) => suma(ms.filter((m) => mesDe(m.f) === k)));
  const activos = porMes.filter((v) => v > 0).length;
  const franjas = FRANJAS.map(([n, a, b]) => ({ n, c: ms.filter((m) => { const h = horaDe(m); return h != null && h >= a && h < b; }).length }));
  const franja = franjas.sort((a, b) => b.c - a.c)[0];
  const dias = [0, 0, 0, 0, 0, 0, 0]; for (const m of ms) dias[fecha(m.f).getDay()]++;
  const diaTop = dias.indexOf(Math.max(...dias));
  const seis = iso(sumaDias(hoy(), -182));
  const catSeis = suma(gastos(seis).filter((m) => m.cat === m0.cat)); const suSeis = suma(ms.filter((m) => m.f >= seis));
  const hp = horaPorPeso();
  const sinVenir = difDias(fecha(fechas[fechas.length - 1]), hoy());
  abrirHoja(`${cabHoja('Comercio')}
    <div class="grande" style="padding-bottom:10px">
      <div class="cat-ic" style="--c:${cat.c}">${ic('c-' + m0.cat)}</div>
      <div class="n" style="font-size:22px">${esc(m0.nombre)}</div>
      <div class="d">${esc(cat.n)}${m0.sub ? ` › ${esc(m0.sub)}` : ''}${m0.esencial != null ? ` · ${m0.esencial ? 'necesario' : 'gusto'}` : ''}</div>
    </div>
    <div class="mosaicos" style="margin-top:0">
      <div class="mosaico plano"><div class="et">En total</div><div class="va num">${fmt(total)}</div><div class="de">${vecesTxt(ms.length)} desde ${esc(fMes(mesDe(fechas[0])))}</div></div>
      <div class="mosaico plano"><div class="et">Ticket típico</div><div class="va num">${fmt(mediana(tickets))}</div><div class="de">el más alto ${fmt(Math.max(...tickets))}</div></div>
      <div class="mosaico plano"><div class="et">Vas cada</div><div class="va num">${cada != null ? `${Math.round(cada)} día${Math.round(cada) === 1 ? '' : 's'}` : '—'}</div><div class="de">última vez ${sinVenir === 0 ? 'hoy' : sinVenir === 1 ? 'ayer' : `hace ${sinVenir} días`}</div></div>
      <div class="mosaico plano"><div class="et">Últimos 12 meses</div><div class="va num">${fmt(porMes.reduce((a, b) => a + b, 0))}</div><div class="de">${activos} de 12 meses${hp ? ` · ${horasTxt(porMes.reduce((a, b) => a + b, 0) * hp)}` : ''}</div></div>
    </div>
    <h4>Mes por mes</h4>
    <div class="tarjeta" style="box-shadow:none;background:var(--sup-2)">${graficaColumnas(meses.map((k, i) => ({ et: MESES[fecha(k + '-01').getMonth()], tip: cap(fMes(k)), v: porMes[i], actual: true })), { alto: 150 })}</div>
    <h4>Cuándo vas</h4>
    <p class="texto-2" style="margin:0 2px">Sobre todo en la <b>${esc(franja.n.toLowerCase())}</b> y los <b>${esc(DIAS_L[diaTop])}</b>. ${catSeis > 0 ? `En los últimos 6 meses es el <b>${Math.round((suSeis / catSeis) * 100)} %</b> de lo que gastas en ${esc(cat.n.toLowerCase())}.` : ''}</p>
    <div class="dos" style="margin-top:16px"><button class="btn" data-acc="verComercio" data-g="${esc(g)}">Ver movimientos</button>${m0.credito ? `<button class="btn primario" data-acc="verCredito" data-g="${esc(m0.credito)}">Ver el crédito</button>` : `<button class="btn primario" data-acc="detalle" data-id="${esc(m0.id)}">Cambiar qué es</button>`}</div>`);
}

/* ── Comparar un mes contra el anterior: qué explica la diferencia ──────── */
function analisisComparar() {
  const mesK = mesDe(iso(hoy()));
  const A = E.an.cmp || mesK; const B = mesMas(A, -1);
  const actual = A === mesK;
  const dia = hoy().getDate();
  // Mes en curso: se compara a la misma fecha (1 al día de hoy) para que sea justo
  const finA = actual ? iso(sumaDias(hoy(), 1)) : finMes(A);
  const finB = actual ? (() => { const f = sumaDias(fecha(B + '-01'), dia); return iso(f) > finMes(B) ? finMes(B) : iso(f); })() : finMes(B);
  const gA = gastos(A + '-01', finA); const gB = gastos(B + '-01', finB);
  const tA = suma(gA); const tB = suma(gB); const d = tA - tB;
  const cats = new Set([...gA, ...gB].map((m) => m.cat));
  const filas = [...cats].map((c) => { const a = suma(gA.filter((m) => m.cat === c)); const b = suma(gB.filter((m) => m.cat === c)); return { c, a, b, d: a - b }; })
    .sort((x, y) => Math.abs(y.d) - Math.abs(x.d));
  const maxD = Math.max(1, ...filas.map((f) => Math.abs(f.d)));
  const coms = new Set([...gA, ...gB].map((m) => m.g));
  const porCom = [...coms].map((g) => { const a = gA.filter((m) => m.g === g); const b = gB.filter((m) => m.g === g); return { g, nombre: (a[0] || b[0]).nombre, cat: (a[0] || b[0]).cat, d: suma(a) - suma(b), na: a.length, nb: b.length }; });
  const suben = porCom.filter((x) => x.d > 0).sort((a, b) => b.d - a.d).slice(0, 5);
  const bajan = porCom.filter((x) => x.d < 0).sort((a, b) => a.d - b.d).slice(0, 4);
  const mismoSigno = filas.filter((f) => Math.sign(f.d) === Math.sign(d) && f.d !== 0);
  const explican = mismoSigno.slice(0, 2);
  const nA = cap(MESES_L[fecha(A + '-01').getMonth()]); const nB = MESES_L[fecha(B + '-01').getMonth()];
  const resumen = !tB ? 'No hay datos del mes anterior para comparar.'
    : `${actual ? `Del 1 al ${dia} de ${nA.toLowerCase()}` : `En ${nA.toLowerCase()}`} gastaste <b>${fmt(Math.abs(d))} ${d >= 0 ? 'más' : 'menos'}</b> que ${actual ? `en los mismos días de ${nB}` : `en ${nB}`} (${d >= 0 ? '+' : '−'}${Math.round(Math.abs(d / tB) * 100)} %).${explican.length ? ` Se explica sobre todo por ${explican.map((f) => `<b>${esc(CATS[f.c].n.toLowerCase())}</b> (${f.d >= 0 ? '+' : '−'}${fmt(Math.abs(f.d))})`).join(' y ')}.` : ''}`;
  const filaCom = (x) => `<button class="fila" data-acc="fichaComercio" data-g="${esc(x.g)}"><span class="cat-ic" style="--c:${CATS[x.cat].c}">${ic('c-' + x.cat)}</span>
    <span class="cuerpo"><span class="t1">${esc(x.nombre)}</span><span class="t2">${vecesTxt(x.na)} ahora · ${vecesTxt(x.nb)} antes</span></span>
    <span class="monto num ${x.d > 0 ? 'sube' : 'baja'}">${x.d > 0 ? '+' : '−'}${fmt(Math.abs(x.d))}</span></button>`;
  return `
  <div class="navmes"><button class="icono-btn" data-acc="mesCmp" data-d="-1" aria-label="Mes anterior">${ic('i-izq')}</button>
    <b>${esc(nA)} contra ${esc(nB)}</b>
    <button class="icono-btn" data-acc="mesCmp" data-d="1" aria-label="Mes siguiente" ${A >= mesK ? 'disabled style="opacity:.35"' : ''}>${ic('i-der')}</button></div>
  <section class="tarjeta" style="margin-top:6px">
    <div class="dos-cifras"><div><div class="et texto-2 peq">${esc(nA)}${actual ? ` (al día ${dia})` : ''}</div><div class="cifra-m num">${fmt(tA)}</div></div>
      <div><div class="et texto-2 peq">${esc(cap(nB))}${actual ? ` (al día ${dia})` : ''}</div><div class="cifra-m num texto-2">${fmt(tB)}</div></div></div>
    <p class="texto-2" style="margin:12px 0 0">${resumen}</p>
  </section>
  <div class="rejilla">
    <div>
      <div class="seccion"><h2>Qué cambió</h2><span class="texto-3 peq">por categoría</span></div>
      <div class="tarjeta"><div class="cambios">${filas.map((f) => `<button class="fila-cambio" data-acc="verCategoria" data-cat="${f.c}" data-desde="${A}-01" data-hasta="${finA}" data-tip="${esc(`<b>${CATS[f.c].n}</b> · ${fmt(f.a)} contra ${fmt(f.b)}`)}">
        <span class="nom">${esc(CATS[f.c].n)}</span>
        <span class="eje-d"><i class="${f.d > 0 ? 'mas' : 'menos'}" style="width:${((Math.abs(f.d) / maxD) * 50).toFixed(1)}%"></i></span>
        <b class="num ${f.d > 0 ? 'sube' : f.d < 0 ? 'baja' : ''}">${f.d > 0 ? '+' : f.d < 0 ? '−' : ''}${fmt(Math.abs(f.d))}</b></button>`).join('')}</div>
        <div class="leyenda"><span><i style="--c:var(--critico)"></i>Gastaste más</span><span><i style="--c:var(--bien)"></i>Gastaste menos</span></div></div>
    </div>
    <div>
      <div class="seccion"><h2>Dónde subió</h2></div>
      <div class="tarjeta plana">${suben.map(filaCom).join('') || vacio('i-check', 'Nada subió', '')}</div>
      <div class="seccion"><h2>Dónde bajó</h2></div>
      <div class="tarjeta plana">${bajan.map(filaCom).join('') || vacio('i-cartera', 'Nada bajó', '')}</div>
    </div>
  </div>`;
}

/* ── Tendencias: cada categoría, 12 meses ───────────────────────────────── */
function analisisTendencias() {
  const meses = doceMeses();
  const completos = meses.slice(0, 11);
  const g = gastos(meses[0] + '-01');
  const cats = agrupar(g, 'cat');
  const filas = cats.map((x) => {
    const vals = meses.map((k) => suma(x.movs.filter((m) => mesDe(m.f) === k)));
    const c = completos.map((k, i) => vals[i]);
    const ult3 = c.slice(-3).reduce((a, b) => a + b, 0) / 3; const prev3 = c.slice(-6, -3).reduce((a, b) => a + b, 0) / 3;
    const tend = prev3 > 0 ? (ult3 - prev3) / prev3 : null;
    return { k: x.k, vals, prom: c.reduce((a, b) => a + b, 0) / 11, tend, ult3 };
  });
  const comparables = filas.filter((f) => !['transferencias', 'propias', 'otros'].includes(f.k));
  const sube = comparables.filter((f) => f.tend != null && f.prom > 200).sort((a, b) => b.tend - a.tend)[0];
  const baja = comparables.filter((f) => f.tend != null && f.prom > 200).sort((a, b) => a.tend - b.tend)[0];

  // Año en calor (últimas 53 semanas)
  const porDia = {}; for (const m of gastos(iso(sumaDias(hoy(), -371)))) porDia[m.f] = (porDia[m.f] || 0) + m.m;
  const nivel = nivelesCalor(Object.values(porDia));
  const inicio = sumaDias(hoy(), -(52 * 7 + ((hoy().getDay() + 6) % 7)));
  let celdas = '';
  for (let x = inicio; x <= hoy(); x = sumaDias(x, 1)) {
    const f = iso(x); const v = porDia[f] || 0;
    celdas += `<span class="c${nivel(v)}" data-tip="${esc(`<b>${cap(fDia(f))}</b> · ${v ? fmt(v) : 'sin gastos'}`)}"></span>`;
  }
  const mesesEt = []; for (let i = 0; i < 53; i += 1) { const f = sumaDias(inicio, i * 7); if (f.getDate() <= 7) mesesEt.push(`<span style="grid-column:${i + 1}">${MESES[f.getMonth()]}</span>`); }

  return `
  ${sube && baja ? `<div class="mosaicos" style="margin-top:14px">
    <div class="mosaico"><div class="et">Lo que más sube</div><div class="va">${esc(CATS[sube.k].n)}</div><div class="de sube">${ic('i-sube')}${Math.round(sube.tend * 100)} % (3 meses contra 3 anteriores)</div></div>
    <div class="mosaico"><div class="et">Lo que más baja</div><div class="va">${esc(CATS[baja.k].n)}</div><div class="de baja">${ic('i-baja')}${Math.round(baja.tend * 100)} %</div></div>
  </div>` : ''}
  <div class="seccion"><h2>Tu año, día por día</h2><span class="texto-3 peq">gasto de cada día</span></div>
  <div class="tarjeta"><div class="anio-scroll"><div class="anio-meses">${mesesEt.join('')}</div><div class="anio">${celdas}</div></div>${leyendaCalor()}</div>
  <div class="seccion"><h2>Cada categoría, mes a mes</h2><span class="texto-3 peq">últimos 12 meses</span></div>
  <div class="tarjeta plana">${filas.map((f) => `<button class="fila tend" data-acc="verCategoria" data-cat="${f.k}" data-desde="${meses[0]}-01" data-hasta="${finMes(meses[11])}">
    <span class="cat-ic" style="--c:${CATS[f.k].c}">${ic('c-' + f.k)}</span>
    <span class="cuerpo"><span class="t1">${esc(CATS[f.k].n)}</span><span class="t2">${fmt(f.prom)}/mes${f.tend != null ? ` · <span class="${f.tend > 0.1 ? 'sube' : f.tend < -0.1 ? 'baja' : ''}">${f.tend > 0 ? '+' : ''}${Math.round(f.tend * 100)} %</span>` : ''}</span></span>
    <span style="--c:${CATS[f.k].c}">${miniColumnas(f.vals)}</span></button>`).join('')}</div>`;
}

/* ── Alertas y oportunidades ────────────────────────────────────────────── */
/* «sin_leer:N:id1,id2»: avisos de dinero de los que no se pudo sacar el monto */
function sinLeerIds() {
  const [e, n, ids] = String((E.perfil && E.perfil.sync_estado) || '').split(':');
  return e === 'sin_leer' ? { n: +n || 0, ids: (ids || '').split(',').filter(Boolean) } : { n: 0, ids: [] };
}
function calcularAlertas() {
  const out = [];
  const gas = resumenGasolina();
  if (gas && gas.falta) out.push({ nivel: 'aviso', icono: 'c-transporte', titulo: `¿Falta una carga de gasolina?`, texto: `La última que registré fue hace ${gas.hace} días y sueles cargar cada ${gas.cada}. Tócalo para agregarla.`, acc: 'agregarGasolina' });
  const sl = sinLeerIds();
  if (sl.n) out.push({ nivel: 'mal', icono: 'i-alerta', titulo: `${sl.n} ${sl.n === 1 ? 'aviso' : 'avisos'} del banco sin entender`, texto: 'No se inventó ningún monto. Se vuelven a intentar solos; mientras, ábrelos y agrega el gasto a mano.', extra: sl.ids.map((x) => enlaceCorreo(x)).join(' · ') });
  const hace60 = iso(sumaDias(hoy(), -60));
  const compras = E.movs.filter((m) => m.tipo === 'compra' && esGasto(m));
  // 1) Posibles cargos dobles: mismo comercio y monto a menos de 30 min
  const porClave = {};
  for (const m of compras.filter((x) => x.f >= hace60 && x.cat !== 'apuestas')) (porClave[`${m.g}|${m.m}|${m.f}`] = porClave[`${m.g}|${m.m}|${m.f}`] || []).push(m);
  for (const ms of Object.values(porClave)) {
    if (ms.length < 2) continue;
    const ord = ms.sort((a, b) => (a.h || '').localeCompare(b.h || ''));
    for (let i = 1; i < ord.length; i++) {
      const a = minutosDe(ord[i - 1].h); const b = minutosDe(ord[i].h);
      if (a != null && b != null && b - a <= 30 && ord[i].m >= 100) {
        out.push({ nivel: 'mal', icono: 'i-alerta', titulo: `¿Cargo doble en ${ord[i].nombre}?`, texto: `${fmt2(ord[i].m)} dos veces el ${fDia(ord[i].f)} (${ord[i - 1].h} y ${ord[i].h}). Si sólo compraste una vez, reclama al banco.`, id: ord[i].id });
        break;
      }
    }
  }
  // 2) Compras fuera de lo normal en ese comercio (últimos 60 días)
  const porCom = agrupar(compras, 'g');
  for (const x of porCom) {
    if (x.n < 4) continue;
    const viejos = x.movs.filter((m) => m.f < hace60).map((m) => m.m);
    if (viejos.length < 3) continue;
    const med = mediana(viejos);
    for (const m of x.movs.filter((y) => y.f >= hace60)) {
      if (m.m > med * 3 && m.m >= 300) { out.push({ nivel: 'aviso', icono: 'i-chispa', titulo: `Compra fuera de lo normal en ${m.nombre}`, texto: `${fmt(m.m)} el ${fDia(m.f)}; normalmente gastas ${fmt(med)} ahí.`, id: m.id }); break; }
    }
  }
  // 3) Pagos que se repiten y subieron de precio
  for (const r of pagosRecurrentes()) {
    const ms = E.movs.filter((m) => m.g === r.g && esGasto(m)).sort((a, b) => b.f.localeCompare(a.f));
    if (ms.length >= 3 && ms[0].m > ms[1].m * 1.08 && ms[0].m - ms[1].m >= 10) out.push({ nivel: 'aviso', icono: 'i-sube', titulo: `${r.nombre} subió de precio`, texto: `Antes ${fmt2(ms[1].m)}, ahora ${fmt2(ms[0].m)} (+${fmt(ms[0].m - ms[1].m)} cada vez).`, g: r.g });
  }
  // 4) Comercios nuevos este mes
  const mesK = mesDe(iso(hoy()));
  const nuevos = porCom.filter((x) => x.movs.every((m) => mesDe(m.f) === mesK));
  if (nuevos.length) out.push({ nivel: '', icono: 'i-chispa', titulo: `${nuevos.length} ${nuevos.length === 1 ? 'lugar nuevo' : 'lugares nuevos'} este mes`, texto: `${nuevos.slice(0, 4).map((x) => x.movs[0].nombre).join(', ')}${nuevos.length > 4 ? '…' : ''} · ${fmt(nuevos.reduce((a, x) => a + x.total, 0))} en total.` });
  // 5) Apuestas del mes contra su promedio
  const apMes = suma(gastos(mesK + '-01').filter((m) => m.cat === 'apuestas'));
  const apProm = [1, 2, 3].reduce((a, i) => a + suma(gastos(mesMas(mesK, -i) + '-01', mesMas(mesK, -i + 1) + '-01').filter((m) => m.cat === 'apuestas')), 0) / 3;
  if (apMes > 0) out.push({ nivel: apMes > apProm * 1.2 ? 'mal' : 'aviso', icono: 'c-apuestas', titulo: `Apuestas este mes: ${fmt(apMes)}`, texto: apProm ? `Tu promedio es ${fmt(apProm)} al mes. ${apMes > apProm ? 'Vas por arriba.' : 'Vas por debajo, bien.'}` : 'Es nuevo respecto a los meses anteriores.' });
  // 6) Presupuestos por categoría rebasados o a punto
  for (const [c, lim] of Object.entries(E.aj.presupuestos || {})) {
    const v = suma(gastos(mesK + '-01').filter((m) => m.cat === c));
    const frac = hoy().getDate() / new Date(hoy().getFullYear(), hoy().getMonth() + 1, 0).getDate();
    if (+lim > 0 && v > +lim) out.push({ nivel: 'mal', icono: 'c-' + c, titulo: `Te pasaste en ${CATS[c].n.toLowerCase()}`, texto: `${fmt(v)} de ${fmt(+lim)} este mes.` });
    else if (+lim > 0 && v > +lim * Math.min(1, frac + 0.15)) out.push({ nivel: 'aviso', icono: 'c-' + c, titulo: `${CATS[c].n}: vas rápido`, texto: `Llevas ${fmt(v)} de ${fmt(+lim)} y apenas va el ${Math.round(frac * 100)} % del mes.` });
  }
  return out.sort((a, b) => ({ mal: 0, aviso: 1, '': 2 }[a.nivel] - { mal: 0, aviso: 1, '': 2 }[b.nivel]));
}
const minutosDe = (h) => (h ? +h.slice(0, 2) * 60 + +h.slice(3, 5) : null);

/* Próximos cargos que se repiten (por el día del mes en que suelen caer) */
function proximosCargos() {
  const out = [];
  for (const r of pagosRecurrentes()) {
    const ms = E.movs.filter((m) => m.g === r.g && esGasto(m));
    const diaTipico = Math.round(mediana(ms.map((m) => fecha(m.f).getDate())));
    let f = new Date(hoy().getFullYear(), hoy().getMonth(), diaTipico);
    if (f < hoy() || ms.some((m) => mesDe(m.f) === mesDe(iso(hoy())))) f = new Date(hoy().getFullYear(), hoy().getMonth() + 1, diaTipico);
    if (difDias(hoy(), f) <= 35) out.push({ ...r, f: iso(f), monto: ms.sort((a, b) => b.f.localeCompare(a.f))[0].m });
  }
  return out.sort((a, b) => a.f.localeCompare(b.f));
}

function analisisAlertas() {
  const al = calcularAlertas();
  const prox = proximosCargos();
  return `
  <div class="seccion"><h2>Para revisar</h2><span class="texto-3 peq">${al.length} ${al.length === 1 ? 'aviso' : 'avisos'}</span></div>
  ${al.map((a) => `<button class="tarjeta accion alerta ${a.nivel}" ${a.acc ? `data-acc="${a.acc}"` : a.id ? `data-acc="detalle" data-id="${esc(a.id)}"` : a.g ? `data-acc="fichaComercio" data-g="${esc(a.g)}"` : ''}>
    <span class="cat-ic" style="--c:${a.nivel === 'mal' ? 'var(--critico)' : a.nivel === 'aviso' ? 'var(--aviso)' : 'var(--acento)'}">${ic(a.icono)}</span>
    <div><b>${esc(a.titulo)}</b><div class="texto-2 peq">${esc(a.texto)}</div></div></button>${a.extra ? `<div class="peq" style="margin:4px 6px 14px">${a.extra}</div>` : ''}`).join('') || `<div class="tarjeta">${vacio('i-check', 'Todo en orden', 'No vemos cargos dobles, compras raras ni pagos que hayan subido.')}</div>`}
  ${prox.length ? `<div class="seccion"><h2>Lo que viene</h2><span class="texto-3 peq">${fmt(prox.reduce((a, p) => a + p.monto, 0))} en 30 días</span></div>
  <div class="tarjeta plana">${prox.map((p) => `<button class="fila" data-acc="fichaComercio" data-g="${esc(p.g)}"><span class="cat-ic" style="--c:${(CATS[p.cat] || CATS.otros).c}">${ic('c-' + p.cat)}</span>
    <span class="cuerpo"><span class="t1">${esc(p.nombre)}</span><span class="t2">alrededor del ${esc(fDia(p.f))}</span></span><span class="monto num">${fmt(p.monto)}</span></button>`).join('')}</div>` : ''}`;
}

/* ── Tarjetas de crédito: corte y pago ──────────────────────────────────── */
function cicloTarjeta(tj) {
  const c = corteDe(tj);
  if (!c || !+c.corte) return null;
  const dia = Math.min(28, +c.corte);
  const h = hoy();
  let corte = new Date(h.getFullYear(), h.getMonth(), dia);
  if (corte < h) corte = new Date(h.getFullYear(), h.getMonth() + 1, dia); // próximo corte
  const anterior = new Date(corte.getFullYear(), corte.getMonth() - 1, dia);
  const previo = new Date(corte.getFullYear(), corte.getMonth() - 2, dia);
  const pagoDias = +c.pago || 20;
  const enCurso = suma(gastos(iso(sumaDias(anterior, 1)), iso(sumaDias(corte, 1))).filter((m) => m.tj === tj && !m.pt));
  const aPagar = suma(gastos(iso(sumaDias(previo, 1)), iso(sumaDias(anterior, 1))).filter((m) => m.tj === tj && !m.pt));
  const fechaPago = sumaDias(anterior, pagoDias);
  const D = debesBanco(tj), sano = D && !(E.aj.cortes || {})[tj]; // lo que dijo el banco vale más que mi suma
  if (sano) return { corte: iso(corte), enCurso, aPagar: D.m, fechaPago: D.vence || iso(fechaPago), pagoPasado: (D.vence || iso(fechaPago)) < iso(h) };
  return { corte: iso(corte), enCurso, aPagar, fechaPago: iso(fechaPago), pagoPasado: fechaPago < h };
}
function bloqueHorasYRegla(R, g) {
  const hp = horaPorPeso(); const ing = ingresoMensual();
  if (!ing) return `<div class="tarjeta dato"><span class="cat-ic" style="--c:var(--acento)">${ic('i-cartera')}</span><div><b>Dime cuánto ganas</b><div class="texto-2 peq">Con tu ingreso te muestro cuántas horas de trabajo te cuesta cada gasto y si cumples la regla 50/30/20.</div><button class="btn chico" style="margin-top:8px" data-acc="editarPago">Poner mi ingreso</button></div></div>`;
  const porMes = suma(g) / R.meses;
  const nec = suma(g.filter((m) => m.esencial === true)) / R.meses;
  const gus = suma(g.filter((m) => m.esencial === false)) / R.meses;
  const ahorro = Math.max(0, ing - porMes);
  const pct = (v) => Math.round((v / ing) * 100);
  const topHoras = agrupar(g.filter((m) => m.esencial === false), 'cat').slice(0, 3);
  const barra = (v, meta, cls) => `<span class="meta-barra"><i class="${cls}" style="width:${Math.min(100, (v / ing) * 100).toFixed(1)}%"></i><em style="left:${meta}%"></em></span>`;
  return `<div class="seccion"><h2>Lo que te cuesta en horas</h2></div>
    <div class="tarjeta"><div class="cifra-m num">${horasTxt(porMes * hp)}</div>
      <div class="texto-2 peq">es lo que trabajas cada mes para pagar tus gastos (${fmt(porMes)}), con ${+E.aj.horas_semana || 40} h a la semana.</div>
      ${topHoras.map((x) => `<div class="fila-horas"><span>${esc(CATS[x.k].n)}</span><b class="num">${horasTxt((x.total / R.meses) * hp)}</b></div>`).join('')}
    </div>
    <div class="seccion"><h2>Regla 50/30/20</h2><span class="texto-3 peq">de lo que ganas</span></div>
    <div class="tarjeta regla">
      <div class="fila-regla"><span>Necesario <small>meta 50 %</small></span>${barra(nec, 50, 'p-nec')}<b class="num">${pct(nec)} %</b></div>
      <div class="fila-regla"><span>Gustos <small>meta 30 %</small></span>${barra(gus, 30, 'p-gus')}<b class="num">${pct(gus)} %</b></div>
      <div class="fila-regla"><span>Ahorro <small>meta 20 %</small></span>${barra(ahorro, 20, 'p-aho')}<b class="num">${pct(ahorro)} %</b></div>
      <p class="peq texto-2" style="margin:10px 0 0">${pct(gus) > 30 ? `Tus gustos se llevan el ${pct(gus)} %; bajarlos al 30 % libera ${fmt(gus - ing * 0.3)} al mes.` : 'Tus gustos están dentro del 30 %.'} ${pct(ahorro) >= 20 ? 'Ahorras lo recomendado.' : `Para ahorrar el 20 % te faltan ${fmt(ing * 0.2 - ahorro)} al mes.`} Las transferencias no cuentan como necesario ni gusto.</p>
    </div>`;
}

function histogramaTickets(g, R) {
  const compras = g.filter((m) => m.tipo === 'compra');
  const cortes = [[0, 50, 'Menos de $50'], [50, 150, '$50–150'], [150, 300, '$150–300'], [300, 600, '$300–600'], [600, 1200, '$600–1,200'], [1200, 3000, '$1,200–3,000'], [3000, Infinity, 'Más de $3,000']];
  const filas = cortes.map(([a, b, n]) => { const ms = compras.filter((m) => m.m >= a && m.m < b); return { n, c: ms.length, t: suma(ms) }; });
  const maxC = Math.max(1, ...filas.map((f) => f.c)); const tot = suma(compras) || 1;
  return `<div class="seccion"><h2>De qué tamaño son tus compras</h2></div>
    <div class="tarjeta"><div class="histo">${filas.map((f) => `<div class="fila-histo" data-tip="${esc(`<b>${f.n}</b> · ${f.c} compras · ${fmt(f.t)}`)}"><span>${esc(f.n)}</span>
      <span class="pista-h"><i style="width:${((f.c / maxC) * 100).toFixed(1)}%"></i></span><b class="num">${Math.round(f.c / R.meses)}<small>/mes</small></b><em class="num">${Math.round((f.t / tot) * 100)} %</em></div>`).join('')}</div>
      <p class="peq texto-2" style="margin:10px 0 0">Barras: cuántas compras al mes. A la derecha, qué parte del dinero se va en ese tamaño.</p></div>`;
}

/* ── Gráfica de columnas (SVG) ──────────────────────────────────────────── */
function graficaColumnas(datos, { prom = 0, alto = 180, sinValores = false } = {}) {
  const W = 360; const H = Math.round(alto * 0.62); const top = 18; const bot = 20; const izq = 30;
  const max = Math.max(prom, ...datos.map((d) => d.v), 1);
  const paso = niceStep(max);
  const tope = Math.ceil(max / paso) * paso;
  const y = (v) => top + (H - top - bot) * (1 - v / tope);
  const banda = (W - izq) / datos.length;
  const ancho = Math.min(24, banda * 0.62);
  const iMax = datos.reduce((bi, d, i) => (d.v > datos[bi].v ? i : bi), 0);
  const iUlt = datos.length - 1;
  let s = `<svg class="lienzo" viewBox="0 0 ${W} ${H}" role="img" aria-label="Gráfica de columnas">`;
  for (let v = 0; v <= tope + 1e-6; v += paso) {
    s += `<line class="rej" x1="${izq}" x2="${W}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}"/>`;
    s += `<text class="eje" x="0" y="${(y(v) + 4).toFixed(1)}">${fmtK(v)}</text>`;
  }
  datos.forEach((d, i) => {
    const cx = izq + banda * i + banda / 2;
    const x = cx - ancho / 2;
    const h = Math.max(0, H - bot - y(d.v));
    if (h > 0) {
      const r = Math.min(4, h);
      s += `<path class="col ${d.actual ? 'actual' : ''}" data-col="${i}" d="M${x},${H - bot} V${H - bot - h + r} Q${x},${H - bot - h} ${x + r},${H - bot - h} H${x + ancho - r} Q${x + ancho},${H - bot - h} ${x + ancho},${H - bot - h + r} V${H - bot} Z"/>`;
    }
    s += `<text class="eje" x="${cx}" y="${H - 6}" text-anchor="middle">${esc(d.et)}</text>`;
    if (!sinValores && (i === iMax || i === iUlt) && d.v > 0) s += `<text class="valor-col" x="${cx}" y="${(H - bot - h - 6).toFixed(1)}" text-anchor="middle">${fmtK(d.v)}</text>`;
    s += `<rect class="zona" x="${izq + banda * i}" y="0" width="${banda}" height="${H}" data-tip="${esc(`<b>${esc(d.tip || d.et)}</b> · ${fmt(d.v)}`)}" data-colsel="${i}"/>`;
  });
  if (prom) s += `<line class="prom" x1="${izq}" x2="${W}" y1="${y(prom).toFixed(1)}" y2="${y(prom).toFixed(1)}"/>`;
  return `<div class="grafica">${s}</svg></div>`;
}
function niceStep(max) {
  const bruto = max / 3;
  const p = 10 ** Math.floor(Math.log10(bruto));
  const n = bruto / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
}
function tablaDatos(filas, cab) {
  return `<details class="tabla"><summary>Ver como tabla</summary><table><tr>${cab.map((c) => `<th>${esc(c)}</th>`).join('')}</tr>${filas.map((f) => `<tr>${f.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</table></details>`;
}

/* Información al tocar o pasar por encima de una columna */
function mostrarTip(el, x, y) {
  const t = $('#tip');
  t.innerHTML = el.dataset.tip;
  t.style.left = Math.max(70, Math.min(innerWidth - 70, x)) + 'px';
  t.style.top = y + 'px';
  t.hidden = false;
  const svg = el.closest('svg');
  if (!svg) return;
  svg.querySelectorAll('.col.sel').forEach((c) => c.classList.remove('sel'));
  const col = svg.querySelector(`[data-col="${el.dataset.colsel}"]`);
  if (col) col.classList.add('sel');
}
function ocultarTip() {
  const t = $('#tip'); if (t) t.hidden = true;
  document.querySelectorAll('.col.sel').forEach((c) => c.classList.remove('sel'));
}
document.addEventListener('pointerover', (e) => {
  const z = e.target.closest && e.target.closest('[data-tip]');
  if (z) { const r = z.getBoundingClientRect(); mostrarTip(z, r.left + r.width / 2, r.top + 30); }
});
document.addEventListener('pointerout', (e) => { if (e.target.closest && e.target.closest('[data-tip]')) ocultarTip(); });
addEventListener('scroll', ocultarTip, { passive: true });

/* ── Ajustes ────────────────────────────────────────────────────────────── */
function vistaAjustes() {
  const aj = E.aj;
  const frec = { catorcenal: 'Cada 14 días', quincenal: 'Cada quincena', mensual: 'Cada mes' }[aj.frecuencia];
  const nReglas = Object.keys(aj.reglas).length;
  const nPres = Object.values(aj.presupuestos).filter((v) => +v > 0).length;
  const primero = E.datos.movs.length ? E.datos.movs[E.datos.movs.length - 1].f : null;
  const item = (acc, icono, t, valor) => `<button class="item" data-acc="${acc}">${ic(icono)}<span class="cuerpo">${t}</span><span class="valor">${valor || ''}</span>${ic('i-der')}</button>`;
  return `
  <header class="encabezado con-volver"><button class="icono-btn" data-ir="inicio" aria-label="Regresar a Hoy">${ic('i-izq')}</button><div><h1>Tu cuenta</h1><div class="sub">Todo se guarda solo</div></div></header>
  <div class="rejilla"><div>
  <div class="seccion"><h2>Tu dinero</h2></div>
  <div class="tarjeta plana lista-aj">
    ${item('editarPago', 'i-cartera', 'Lo que recibes por pago', `<span class="num">${fmt(aj.pago_monto)}</span>`)}
    ${item('editarPago', 'i-calendario', 'Cada cuándo te pagan', frec)}
    ${item('editarPago', 'i-chispa', 'Meta de ahorro', `${+aj.meta_ahorro || 0} %`)}
    ${item('editarPresupuestos', 'i-grafica', 'Límites por categoría', nPres ? `${nPres} activos` : 'Ninguno')}
    ${item('irFacturas', 'i-factura', 'Facturas y régimen fiscal', conFiscal() ? esc(regDe(fiscalMio().principal || fiscalMio().reg[0]).n.split(',')[0]) : 'Elegir')}
  </div>
  <div class="seccion"><h2>Categorías y tarjetas</h2></div>
  <div class="tarjeta plana lista-aj">
    ${item('irTarjetas', 'i-tarjeta', 'Tus tarjetas y cuentas', `${E.tarjetasVistas.length}`)}
    ${item('misCats', 'i-paleta', 'Categorías', 'Crear o renombrar')}
    ${item('editarReglas', 'i-regla', 'Tus correcciones', `${nReglas}`)}
    ${item('revisar', 'i-chispa', 'Revisar lo que clasificó la IA', `${gruposPorRevisar().length}`)}
    ${E.ocultos.length ? item('mostrarOcultos', 'i-regla', 'Volver a contar los que quitaste', `${E.ocultos.length}`) : ''}
  </div>
  <p class="texto-3 peq" style="margin:8px 4px 0">La IA clasifica sola cada comercio nuevo. Las tarjetas aparecen solas con su primer correo; aquí sólo les pones nombre.</p>
  </div><div>
  <div class="seccion"><h2>${esAndroid() ? 'Tu Android' : 'Tu teléfono'}</h2></div>
  <div class="tarjeta plana lista-aj">${item('conectarTel', 'i-tarjeta', esAndroid() ? 'Avisos de tus bancos' : 'Apple Pay y notificaciones', E.telListo ? (E.lineaLista || esAndroid() ? 'Conectado' : 'Falta un paso') : 'Conectar')}</div>
  <p class="texto-3 peq" style="margin:8px 4px 0">Registra al momento lo que pagas con cualquier tarjeta, aunque el banco no mande correo.</p>
  <div class="seccion"><h2>Tu correo</h2></div>
  <div class="tarjeta plana lista-aj">
    <div class="item">${ic('i-actualizar')}<span class="cuerpo">${cuentaSinCorreo() ? 'Sin correo' : esc(E.usuario.email || '')}<div class="texto-3 peq">${E.perfil.gmail_conectado ? `${E.datos.movs.length.toLocaleString('es-MX')} movimientos${primero ? ` desde ${esc(fMes(mesDe(primero)))}` : ''} · ${E.datos.generado ? esc(haceCuanto(E.datos.generado)) : 'sin leer aún'}` : 'Gmail sin conectar'}</div></span></div>
    ${E.buzones.map((b) => `<div class="item">${ic('i-correo')}<span class="cuerpo">${esc(b.correo)}<div class="${b.estado === 'ok' ? 'texto-3' : 'sube'} peq">${b.estado === 'ok' ? 'Conectado' : b.estado === 'reconectar' ? 'Perdió el permiso: conéctalo otra vez' : 'No respondió la última vez'}</div></span><button class="enlace" data-acc="quitarCorreo" data-id="${esc(b.id)}">Quitar</button></div>`).join('')}
    ${conCorreo() ? item('sincronizar', 'i-actualizar', 'Actualizar ahora', 'sola cada hora') : ''}${item('conectarGmail', 'i-mas', conCorreo() ? 'Conectar otro correo' : 'Conectar mi correo', '')}
  </div>
  <div class="seccion"><h2>Tus datos</h2></div>
  <div class="tarjeta plana lista-aj">
    ${item('importar', 'i-descargar', 'Traer mi historial', 'PDF, foto o Excel')}
    ${item('pegar', 'i-mas', 'Pegar un aviso del banco', '')}
    ${item('informe', 'i-grafica', 'Reporte del mes en PDF', '')}
    ${item('exportar', 'i-descargar', 'Descargar en Excel (CSV)', '')}
  </div>
  <div class="seccion"><h2>Cuenta</h2></div>
  <div class="tarjeta plana lista-aj">
    ${item('misLlaves', 'i-candado', 'Formas de entrar', cuentaSinCorreo() ? 'Face ID o huella' : '')}
    <button class="item" data-acc="ponerRecordatorios" aria-pressed="${conRecordatorios()}">${ic('i-campana')}<span class="cuerpo">Avisarme un día antes de cada cobro</span><span class="sw ${conRecordatorios() ? 'on' : ''}"></span></button>
    ${hayLlaves() ? `<button class="item" data-acc="ponerCandado" aria-pressed="${!!datosCandado()}">${ic('i-candado')}<span class="cuerpo">Pedir ${LLAVE} al abrir</span><span class="sw ${datosCandado() ? 'on' : ''}"></span></button>` : ''}
    <button class="item" data-acc="discreto" aria-pressed="${E.discreto}">${ic('i-ojo-no')}<span class="cuerpo">Ocultar cantidades</span><span class="sw ${E.discreto ? 'on' : ''}"></span></button>
    ${item('invitar', 'i-grupo', 'Invitar a alguien', '')}
    ${item('editarTema', 'i-ajustes', 'Apariencia', { auto: 'Automática', claro: 'Clara', oscuro: 'Oscura' }[aj.tema])}
    <button class="item" data-acc="cerrarSesion">${ic('i-candado')}<span class="cuerpo">Cerrar sesión</span></button>
    <button class="item" data-acc="borrarCuenta">${ic('i-papelera')}<span class="cuerpo" style="color:var(--critico)">Borrar mi cuenta y mis datos</span></button>
  </div>
  <p class="texto-3 peq centro" style="margin-top:22px">Mis Finanzas ${VERSION} · cada cuenta sólo ve sus propios movimientos. <a href="privacy.html" style="color:inherit">Privacidad</a></p>
  </div></div>`;
}

/* ── Hoja inferior ──────────────────────────────────────────────────────── */
let alCerrarHoja = null;
let cerrandoT;
function abrirHoja(html, alCerrar) {
  const h = $('#hoja'), otra = !h.hidden && !h.classList.contains('sale');
  clearTimeout(cerrandoT);
  h.classList.remove('sale'); $('#capa').classList.remove('sale');
  h.classList.toggle('sigue', otra);
  h.style.transform = '';
  h.innerHTML = `<div class="asa"></div>${html}`;
  h.hidden = false; $('#capa').hidden = false; h.scrollTop = 0;
  document.body.style.overflow = 'hidden';
  if (!otra) armarAtras();
  alCerrarHoja = alCerrar || null;
  ocultarTip();
}
function cerrarHoja() {
  const h = $('#hoja'), c = $('#capa');
  const fin = () => { h.hidden = true; c.hidden = true; h.classList.remove('sale'); c.classList.remove('sale'); h.style.transform = ''; };
  clearTimeout(cerrandoT);
  if (h.hidden || quieto()) fin();
  else { h.classList.add('sale'); c.classList.add('sale'); cerrandoT = setTimeout(fin, 210); }
  document.body.style.overflow = '';
  const f = alCerrarHoja; alCerrarHoja = null;
  if (f) f();
}
const cabHoja = (t) => `<div class="cab"><h3>${esc(t)}</h3><button class="icono-btn" data-acc="cerrar" aria-label="Cerrar">${ic('i-x')}</button></div>`;

function rejillaCats(lista, actual, acc, extra = '') {
  return `<div class="cats">${lista.map((c) => `<button class="${c === actual ? 'on' : ''}" style="--c:${CATS[c].c}" data-acc="${acc}" data-cat="${c}" ${extra}>
    <span class="cat-ic" style="--c:${CATS[c].c}">${ic('c-' + c)}</span>${esc(CATS[c].n)}</button>`).join('')}${acc === 'ponerCat' && lista === CATS_GASTO ? `<button data-acc="nuevaCat" ${extra}><span class="cat-ic" style="--c:var(--texto-3)">${ic('i-mas')}</span>Nueva</button><button data-acc="misCats"><span class="cat-ic" style="--c:var(--texto-3)">${ic('i-paleta')}</span>Renombrar</button>` : ''}</div>`;
}

/* Detalle de un movimiento */
function hojaDetalle(id) {
  id = String(id).split(/[#~]/)[0]; // una mensualidad o una parte abre su compra
  const m = E.movs.find((x) => x.id === id);
  if (!m) return;
  const cat = CATS[m.cat] || CATS.otros;
  const iguales = E.movs.filter((x) => x.k === m.k).length;
  const lista = m.tipo === 'deposito' ? CATS_INGRESO : CATS_GASTO;
  const todos = E.hojaTodos !== false;
  const tipoTxt = { compra: 'Compra', transferencia: 'Transferencia', deposito: 'Depósito', retiro: 'Retiro' }[m.tipo] || '';
  abrirHoja(`${cabHoja((m.credito ? 'Pago de crédito' : tipoTxt) + (m.manual ? ' a mano' : ''))}
    <div class="grande">
      <div class="cat-ic" style="--c:${cat.c}">${ic('c-' + m.cat)}</div>
      <div class="m num">${m.tipo === 'deposito' ? '+' : ''}${fmt2(m.msi ? m.msi.total : m.trozo ? m.trozo.total : m.m)}</div>
      <div class="n">${esc(m.nombre)}</div>
      ${m.parte != null ? `<div class="d">Tu parte de ${fmt2(m.bruto)}</div>` : ''}${m.dev ? `<div class="d">Te devolvieron ${fmt2(m.dev)}</div>` : ''}${m.efe ? `<div class="d">Sacaste ${fmt2(m.original)}; ${fmt2(m.efe)} ya los anotaste en qué</div>` : ''}
      <div class="d">${esc(fDiaLargo(m.f))}${m.h ? ` · ${m.h}` : ''}${m.tj ? ` · ${esc(nombreTarjeta(m.tj))}` : ''}</div>
      ${esGasto(m) ? (() => { const L = E.movs.filter((x) => x.f === m.f && esGasto(x)); return L.length > 1 ? `<button class="enlace peq" data-acc="verDia" data-f="${m.f}">Ese día gastaste ${fmt(suma(L))} en ${L.length} movimientos</button>` : ''; })() : ''}
      ${m.extra && m.extra.concepto ? `<div class="d">Concepto: ${esc(m.extra.concepto)}</div>` : ''}
      <div class="origen">${etiquetaOrigen(m)}</div>
      ${fuentesDe(m) ? `<div class="d peq">Lo avisó: ${esc(fuentesDe(m))}${m.extra && String(m.extra.fuentes || '').length > 1 ? ' · contado una vez' : ''}</div>` : ''}
      ${m.extra && m.extra.otro ? `<div class="d peq">También aparece como: ${esc(m.extra.otro)}</div>` : ''}
    </div>
    ${cbDe(m) ? `<p class="centro" style="margin:-6px 0 14px"><span class="pildora bien">${ic('i-chispa')}Cashback estimado: ${fmt2(cbDe(m))}</span></p>` : ''}
    ${bloqueConfirmar(m)}
    ${m.pt ? `<button class="btn primario ancho" data-acc="traerHistorial" data-tj="${esc(m.tj)}">Ver cada compra con su estado</button>` : m.credito ? bloqueEsCredito(m) : bloqueMsi(m)}
    ${m.pt ? '' : bloqueFactura(m)}
    ${esGasto(m) ? `<div class="hacer">${garantias().some((x) => x.m.id === m.id) ? `<button data-acc="garantia" data-id="${esc(m.id)}">${ic('c-compras')}<span>Devolver o garantía</span></button>` : ''}${m.parte == null && !m.trozo ? `<button data-acc="dividir" data-id="${esc(m.id)}">${ic('i-grupo')}<span>Dividir con alguien</span></button>` : ''}${m.parte == null && !m.msi ? `<button data-acc="partes" data-id="${esc(m.id)}">${ic('i-grafica')}<span>${m.trozo ? 'Cambiar las partes' : 'Separar en partes'}</span></button>` : ''}${!m.trozo && !m.msi && !m.manual ? `<button data-acc="devolucion" data-id="${esc(m.id)}">${ic('i-actualizar')}<span>${m.dev ? 'Cambiar devolución' : 'Me devolvieron'}</span></button><button data-acc="reclamar" data-id="${esc(m.id)}">${ic('i-alerta')}<span>${reclamos()[m.id] && reclamos()[m.id].e !== 'no' ? 'Ver reclamo' : 'Reclamar'}</span></button>` : ''}</div>` : ''}
    ${m.trozo ? `<h4>En qué se fue</h4><div class="pila alta">${m.trozo.partes.map((t) => `<i style="width:${((t.m / m.trozo.total) * 100).toFixed(1)}%;background:${CATS[t.cat].c}"></i>`).join('')}</div><div class="datos">${m.trozo.partes.map((t) => `<div><span><i class="pt" style="background:${CATS[t.cat].c}"></i>${esc(CATS[t.cat].n)}</span><b class="num">${fmt2(t.m)}</b></div>`).join('')}</div>` : ''}
    ${aFondo(m)}
    ${m.trozo ? '' : `<h4>Categoría</h4>
    ${rejillaCats(lista, m.cat, 'ponerCat', `data-id="${esc(m.id)}"`)}`}
    ${SUBS[m.cat] && !m.trozo && !m.credito ? `<h4>Exactamente qué</h4><div class="chips" style="flex-wrap:wrap;margin:0;padding:0">${SUBS[m.cat].map((x) => `<button class="chip ${m.sub === x ? 'on' : ''}" data-acc="ponerSub" data-id="${esc(m.id)}" data-v="${esc(x)}">${esc(cap(x))}</button>`).join('')}</div>` : ''}
    ${iguales > 1 && !m.trozo ? `<button class="interruptor" data-acc="alternarTodos" data-id="${esc(m.id)}">
      <span><b>Aplicar a los ${iguales} de ${esc(m.nombre)}</b><small>Y a los que lleguen después</small></span>
      <span class="sw ${todos ? 'on' : ''}"></span></button>` : ''}
    <h4>Nombre y nota</h4>
    <label class="campo"><span>Nombre para «${esc(bonito(m.k.slice(2)) || m.nombre)}»</span>
      <input id="nombreCom" value="${esc(E.aj.nombres[m.k] || '')}" placeholder="${esc(m.nombre)}" autocomplete="off"></label>
    <label class="campo"><span>Nota de este movimiento</span>
      <input id="notaMov" value="${esc(m.nota)}" placeholder="Ej. cena con amigos" autocomplete="off"></label>
    ${m.manual || m.revisar ? '' : `<details style="margin:2px 0 8px"><summary class="texto-2 peq" style="cursor:pointer;padding:6px 2px">El monto está mal o no es un gasto mío</summary>${campoMonto(m)}</details>`}
    <div class="texto-3 peq" style="margin:6px 2px 14px;font-family:ui-monospace,Menlo,Consolas,monospace;word-break:break-all">${esc(m.c)}</div>
    <div class="dos">
      <button class="btn" data-acc="fichaComercio" data-g="${esc(m.g)}">Ficha del comercio</button>
      ${m.manual ? `<button class="btn peligro" data-acc="borrarManual" data-id="${esc(m.id)}">${ic('i-papelera')}Borrar</button>` : '<button class="btn primario" data-acc="cerrar">Listo</button>'}
    </div>`, () => guardarTextosDetalle(m));
}

/* Un aviso que no se entendió del todo: se guarda igual y tú confirmas con un toque. */
function campoMonto(m) {
  return `<div style="display:flex;gap:8px;align-items:center;margin:4px 0 8px"><label class="campo" style="flex:1;margin:0"><input id="montoMov" inputmode="decimal" value="${m.bruto.toFixed(2)}" aria-label="Monto correcto" autocomplete="off"></label>
      <button class="btn primario" data-acc="corregirMonto" data-id="${esc(m.id)}">Guardar</button></div>
    <button class="btn ancho" data-acc="noEsMio" data-id="${esc(m.id)}">No contar este movimiento</button>`;
}
function bloqueConfirmar(m) {
  if (!m.revisar) return m.bruto !== m.original && !m.dev && !m.efe ? `<p class="texto-3 peq centro">El aviso decía ${fmt2(m.original)}; tú lo corregiste.</p>` : '';
  const motivo = m.extra.revisar === 'cobro' ? 'Apple Pay lo registró, pero el banco no lo ha avisado. Puede que el pago no haya pasado: revísalo en la app de tu banco.'
    : m.extra.revisar === 'tipo' ? 'El banco no dijo en qué fue. Si sólo moviste dinero entre tus cuentas, márcalo como que no cuenta.'
      : /^comercio$/.test(m.extra.revisar) ? 'El aviso no decía el comercio. Confirma el monto y, si quieres, ponle nombre abajo.'
        : 'El aviso venía con un diseño que no conocíamos. Toca lo que pagaste de verdad.';
  const correo = idCorreo(m);
  const ops = [...new Set([m.original, ...String(m.extra.montos || '').split('|').map(Number)])].filter((x) => x > 0);
  return `<div class="tarjeta" style="margin:4px 0 14px;box-shadow:inset 0 0 0 1.5px var(--aviso)">
    <b>${ic('i-alerta', 'style="width:16px;height:16px;vertical-align:-3px"')} ¿Es correcto este movimiento?</b>
    <p class="texto-2 peq" style="margin:6px 0 10px">${esc(motivo)}</p>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px">${ops.map((x) => `<button class="btn ${x === m.original ? 'primario' : ''}" data-acc="confirmarMonto" data-id="${esc(m.id)}" data-m="${x}">${fmt2(x)}</button>`).join('')}</div>
    <details><summary class="texto-2 peq" style="cursor:pointer">Otro monto o no contarlo</summary>${campoMonto(m)}</details>
    ${m.extra.texto || correo ? `<details style="margin-top:6px"><summary class="texto-2 peq" style="cursor:pointer">Ver lo que decía el aviso</summary><p class="texto-3 peq">${esc(m.extra.texto || '')}</p>${correo ? enlaceCorreo(correo) : ''}</details>` : ''}</div>`;
}
/* Los pagos del teléfono («a…») sólo tienen correo si después llegó uno. */
const idCorreo = (m) => (m.extra && m.extra.correo) || (/^a[0-9a-f]{32}$/.test(m.id) || m.manual || m.id.includes(':') ? '' : m.id.replace(/^([0-9a-f]{16})c$/, '$1'));
const enlaceCorreo = (id) => `<a class="enlace peq" target="_blank" rel="noopener" href="https://mail.google.com/mail/?authuser=${encodeURIComponent(E.usuario?.email || '')}#all/${encodeURIComponent(id)}">Abrir en Gmail</a>`;
function cambiarMonto(id, valor) {
  const m = E.movs.find((x) => x.id === id);
  const v = Math.round(parseFloat(String(valor).replace(/[$,\s]/g, '')) * 100) / 100;
  if (!m) return;
  if (!(v > 0)) { avisar('Escribe el monto'); return; }
  const antes = JSON.stringify(E.aj);
  const c = { ...(E.aj.cambios[id] || {}), ok: 1 };
  delete c.dev;
  if (v !== m.original) c.m = v; else delete c.m;
  E.aj.cambios[id] = c;
  guardarAjustes(); preparar(); cerrarHojaSinGuardar(); repintar();
  avisar(`${m.nombre}: ${fmt2(v)}`, () => { E.aj = JSON.parse(antes); guardarAjustes(); preparar(); repintar(); });
}
function ocultarMovimiento(id) {
  const antes = JSON.stringify(E.aj);
  E.aj.cambios[id] = { ...(E.aj.cambios[id] || {}), oculto: 1 };
  guardarAjustes(); preparar(); cerrarHojaSinGuardar(); repintar();
  avisar('Ya no se cuenta', () => { E.aj = JSON.parse(antes); guardarAjustes(); preparar(); repintar(); });
}
function ponerSubcategoria(id, sub) {
  const m = E.movs.find((x) => x.id === id);
  if (!m) return;
  const antes = JSON.stringify(E.aj);
  const todos = E.hojaTodos !== false && !m.manual;
  if (todos) { E.aj.subs[m.k] = sub; E.aj.reglas[m.k] = m.cat; E.aj.revisados[m.k] = 1; } else E.aj.cambios[id] = { ...(E.aj.cambios[id] || {}), cat: m.cat, sub };
  guardarTextosDetalle(m);
  guardarAjustes(); preparar(); cerrarHojaSinGuardar(); repintar();
  avisar(`${m.nombre} → ${cap(sub)}`, () => { E.aj = JSON.parse(antes); guardarAjustes(); preparar(); repintar(); });
}

/* ── Gasolina: cada cuánto cargas y si falta alguna carga ─────────────── */
function resumenGasolina() {
  const c = E.movs.filter((m) => m.sub === 'gasolina' && esGasto(m));
  if (c.length < 4) return null;
  const dias = [...new Set(c.map((m) => m.f))].slice(0, 16);
  const huecos = dias.slice(1).map((d, i) => difDias(fecha(d), fecha(dias[i])));
  const cada = Math.max(1, Math.round(mediana(huecos)));
  const hace = difDias(fecha(c[0].f), hoy());
  const k = mesDe(iso(hoy()));
  const mes = suma(c.filter((m) => mesDe(m.f) === k));
  const prom = [1, 2, 3, 4, 5, 6].reduce((a, i) => a + suma(c.filter((m) => mesDe(m.f) === mesMas(k, -i))), 0) / 6;
  return { ult: c[0], hace, cada, mes, prom, n: c.filter((m) => mesDe(m.f) === k).length, falta: hace > Math.max(10, cada * 1.8) && hace < 60 };
}
function tarjetaGasolina() {
  const g = resumenGasolina();
  if (!g) return '';
  return `<div class="seccion"><h2>Gasolina</h2><button class="enlace" data-acc="verGasolina">Ver todas</button></div>
  <div class="tarjeta" style="--c:${CATS.transporte.c}"><div class="mosaicos" style="margin:0">
      <div><div class="et texto-2 peq">Este mes</div><div class="va num" style="font-size:22px;font-weight:680">${fmt(g.mes)}</div><div class="texto-3 peq">${g.n} ${g.n === 1 ? 'carga' : 'cargas'} · promedio ${fmt(g.prom)}</div></div>
      <div><div class="et texto-2 peq">Última carga</div><div class="va num" style="font-size:22px;font-weight:680">${fmt(g.ult.m)}</div><div class="texto-3 peq">${g.hace === 0 ? 'hoy' : g.hace === 1 ? 'ayer' : `hace ${g.hace} días`} · sueles cargar cada ${g.cada}</div></div></div>
    ${g.falta ? `<p class="texto-2 peq" style="margin:12px 0 8px">No he visto ninguna carga en ${g.hace} días. Si pagaste en efectivo, con otra tarjeta o no te llegó el correo, agrégala.</p>` : ''}
    <button class="btn primario ancho" style="margin:12px 0 10px" data-acc="gasolina">${ic('i-buscar')}Más barata cerca de mí</button>
    <button class="btn ancho" data-acc="agregarGasolina">${ic('i-mas')}Agregar una carga</button></div>`;
}

function guardarTextosDetalle(m) {
  const n = $('#nombreCom'); const t = $('#notaMov');
  if (!n || !t) return;
  const nombre = n.value.trim(); const nota = t.value.trim();
  let cambio = false;
  if (nombre !== (E.aj.nombres[m.k] || '')) { if (nombre) E.aj.nombres[m.k] = nombre; else delete E.aj.nombres[m.k]; cambio = true; }
  if (nota !== (m.nota || '')) {
    const c = E.aj.cambios[m.id] || {};
    if (nota) c.nota = nota; else delete c.nota;
    if (Object.keys(c).length) E.aj.cambios[m.id] = c; else delete E.aj.cambios[m.id];
    cambio = true;
  }
  if (cambio) { guardarAjustes(); repintar(); }
}

function ponerCategoria(id, cat) {
  const m = E.movs.find((x) => x.id === id);
  if (!m) return;
  const antes = JSON.stringify(E.aj);
  const todos = E.hojaTodos !== false && E.movs.filter((x) => x.k === m.k).length > 1;
  if (todos) {
    E.aj.reglas[m.k] = cat;
    if (cat !== m.cat) delete E.aj.subs[m.k];
    E.aj.revisados[m.k] = 1;
    for (const x of E.movs) if (x.k === m.k && E.aj.cambios[x.id]) { delete E.aj.cambios[x.id].cat; if (!Object.keys(E.aj.cambios[x.id]).length) delete E.aj.cambios[x.id]; }
  } else {
    E.aj.cambios[id] = { ...(E.aj.cambios[id] || {}), cat };
  }
  guardarTextosDetalle(m);
  guardarAjustes();
  preparar();
  const n = todos ? E.movs.filter((x) => x.k === m.k).length : 1;
  cerrarHojaSinGuardar();
  repintar();
  avisar(`${n > 1 ? `${n} movimientos` : 'Movimiento'} → ${CATS[cat].n}`, () => { E.aj = JSON.parse(antes); guardarAjustes(); preparar(); repintar(); });
}
function cerrarHojaSinGuardar() { alCerrarHoja = null; cerrarHoja(); }

/* Revisar lo que clasificó la IA: lo nuevo desde la última revisión y lo dudoso. Todo es opcional. */
function gruposPorRevisar() {
  const desde = E.aj.revisado_en || 0;
  const g = new Map();
  for (const m of E.movs) {
    if (m.tipo !== 'compra' || m.pt || m.origen === 'tu' || E.aj.revisados[m.k]) continue;
    const d = E.dicc[m.k];
    const nuevo = d && Date.parse(d.creado) > desde;
    const dudoso = m.conf != null ? m.conf < 0.6 && m.sub !== 'persona' : m.cat === 'otros';
    if (!nuevo && !dudoso) continue;
    const x = g.get(m.k) || { k: m.k, total: 0, n: 0, ultimo: m.f, m, nuevo, dudoso };
    x.total += m.m; x.n += 1;
    g.set(m.k, x);
  }
  return [...g.values()].sort((a, b) => (b.dudoso - a.dudoso) || (b.total - a.total));
}

function etiquetaOrigen(m) {
  if (m.credito && m.origen === 'auto') return `${ic('i-check')}Pago de tu crédito`;
  if (m.pt) return `${ic('i-tarjeta')}${POR_TXT.pt}`;
  if (m.origen === 'tu') return `${ic('i-check')}Lo corregiste tú`;
  if (m.origen === 'auto') return `${ic('c-propias')}${POR_TXT[m.por] || POR_TXT.cuenta}`;
  if (m.origen === 'ia') return `${ic('i-chispa')}Clasificado por IA${m.conf != null ? ` · ${Math.round(m.conf * 100)} % segura` : ''}${m.sub ? ` · ${esc(m.sub)}` : ''}${m.esencial != null ? ` · ${m.esencial ? 'necesario' : 'gusto'}` : ''}`;
  if (m.tipo === 'transferencia') return `${ic('c-transferencias')}Transferencia: sólo tú sabes a quién`;
  return `${ic('i-regla')}Regla automática (la IA lo verá esta noche)`;
}

function hojaRevisar(i = 0) {
  const grupos = gruposPorRevisar();
  if (!grupos.length || i >= grupos.length) {
    E.aj.revisado_en = Date.now(); guardarAjustes();
    abrirHoja(`${cabHoja('Revisar')}${vacio('i-check', '¡Todo revisado!', 'La IA seguirá clasificando sola lo que llegue.')}<button class="btn primario ancho" data-acc="cerrar">Listo</button>`, () => repintar());
    return;
  }
  const x = grupos[i];
  const total = E.revTotal || grupos.length;
  const hechos = Math.min(E.revPos || 0, total - 1);
  abrirHoja(`${cabHoja('Revisar lo nuevo')}
    <div class="progreso"><i style="width:${((hechos / total) * 100).toFixed(1)}%"></i></div>
    <div class="texto-3 peq">${hechos + 1} de ${total} · ${x.dudoso ? 'la IA no está segura' : 'comercio nuevo'}</div>
    <div class="clasif"><div class="comercio">
      <div class="n">${esc(x.m.nombre)}</div>
      <div class="d">${x.n} ${x.n === 1 ? 'compra' : 'compras'} · <span class="num">${fmt(x.total)}</span> · última ${esc(fDia(x.ultimo))}</div>
      <div class="crudo">${esc(x.m.c)}</div>
      <div class="origen">${etiquetaOrigen(x.m)}</div>
    </div></div>
    <button class="btn primario ancho" style="margin:4px 0 14px" data-acc="revBien" data-k="${esc(x.k)}" data-i="${i}">${ic('i-check')}Está bien: ${esc(CATS[x.m.cat].n)}</button>
    <h4>O cámbialo</h4>
    ${rejillaCats(CATS_GASTO.filter((c) => c !== 'transferencias'), x.m.cat, 'revCat', `data-k="${esc(x.k)}" data-i="${i}"`)}
    <div class="dos" style="margin-top:14px"><button class="btn" data-acc="revBienTodo">Todo está bien</button><button class="btn" data-acc="cerrar">Después</button></div>`,
  () => repintar());
}

/* Agregar gasto a mano */
function hojaManual(pre) {
  if (!pre || pre.desc == null) pre = null;
  E.manualTipo = 'compra';
  abrirHoja(`${cabHoja('Agregar movimiento')}
    <div class="seg" style="margin-bottom:14px"><button class="on" data-acc="manualTipo" data-v="compra">Gasto</button><button data-acc="manualTipo" data-v="deposito">Ingreso</button></div>
    <label class="campo"><span>Monto</span><input id="manMonto" inputmode="decimal" value="${pre && pre.monto ? pre.monto : ''}" placeholder="$0.00" style="font-size:24px;font-weight:650;height:58px" autocomplete="off"></label>
    <label class="campo"><span>¿En qué?</span><input id="manDesc" value="${pre ? esc(pre.desc) : ''}" placeholder="Ej. tacos, propina, gasolina" autocomplete="off"></label>
    <div class="dos"><label class="campo"><span>Fecha</span><input id="manFecha" type="date" value="${iso(hoy())}" max="${iso(hoy())}"></label>
      <label class="campo"><span>Pagaste con</span><select id="manTj"><option value="EFECTIVO">Efectivo</option>${E.tarjetasVistas.filter((t) => t !== 'EFECTIVO').map((t) => `<option value="${esc(t)}" ${pre && pre.tj === t ? 'selected' : ''}>${esc(nombreTarjeta(t))}</option>`).join('')}${E.tarjetasVistas.some((t) => t !== 'EFECTIVO') ? '' : '<option value="TARJETA">Tarjeta</option>'}</select></label></div>
    <details id="manMeses" ${pre && pre.msi ? 'open' : ''}><summary class="texto-2 peq" style="cursor:pointer;padding:0 2px 10px">Fue a meses sin intereses</summary><label class="campo"><select id="manMsi" aria-label="Cuántos meses"><option value="1">No, de contado</option>${MSI.map((x) => `<option value="${x}" ${pre && pre.msi && x === 12 ? 'selected' : ''}>${x} meses</option>`).join('')}</select><div class="ayuda">Pon el precio total y el día en que la compraste.</div></label></details>
    <div id="manCats"><h4>Categoría</h4>${rejillaCats(CATS_GASTO.filter((c) => !['otros', 'propias', 'transferencias'].includes(c)), pre ? pre.cat : 'efectivo', 'manualCat')}</div>
    <button class="btn primario ancho" style="margin-top:18px" data-acc="guardarManual">Guardar</button>
    <button class="btn ancho liso" data-acc="pegar">Pegar un aviso del banco</button>`);
  E.manualCat = pre ? pre.cat : 'efectivo';
  setTimeout(() => $('#manMonto') && $('#manMonto').focus(), 250);
}

/* Pago e ingreso */
function hojaPago() {
  const aj = E.aj;
  abrirHoja(`${cabHoja('Tu dinero')}
    <label class="campo"><span>Lo que recibes en cada pago</span><input id="ajMonto" inputmode="decimal" value="${aj.pago_monto}" autocomplete="off"></label>
    <label class="campo"><span>Cada cuándo te pagan</span><select id="ajFrec">
      <option value="catorcenal" ${aj.frecuencia === 'catorcenal' ? 'selected' : ''}>Cada 14 días (mismo día de la semana)</option>
      <option value="quincenal" ${aj.frecuencia === 'quincenal' ? 'selected' : ''}>Cada quincena (día 15 y último)</option>
      <option value="mensual" ${aj.frecuencia === 'mensual' ? 'selected' : ''}>Una vez al mes</option></select></label>
    <label class="campo" id="campoRef"><span>Un día en que cobraste</span><input id="ajRef" type="date" value="${esc(aj.pago_ref)}"><div class="ayuda">Cualquier pago pasado sirve; de ahí se cuentan los 14 días.</div></label>
    <label class="campo" id="campoDia"><span>Día del mes en que cobras</span><input id="ajDia" inputmode="numeric" value="${aj.pago_dia || 1}"></label>
    <label class="campo"><span>Horas que trabajas a la semana</span><input id="ajHoras" inputmode="numeric" value="${+aj.horas_semana || 40}"><div class="ayuda">Para decirte cuántas horas de trabajo te cuesta cada gasto.</div></label>
    <label class="campo"><span>Meta de ahorro (% de cada pago)</span><input id="ajMeta" inputmode="numeric" value="${+aj.meta_ahorro || 0}"><div class="ayuda">Se aparta antes de calcular cuánto puedes gastar.</div></label>
    <button class="btn primario ancho" data-acc="guardarPago">Guardar</button>`);
  const sync = () => { const v = $('#ajFrec').value; $('#campoRef').hidden = v !== 'catorcenal'; $('#campoDia').hidden = v !== 'mensual'; };
  $('#ajFrec').addEventListener('change', sync); sync();
}

function hojaPresupuestos() {
  const p = E.aj.presupuestos;
  const mesK = mesDe(iso(hoy()));
  const prom = {};
  for (let i = 1; i <= 3; i++) {
    const k = mesMas(mesK, -i);
    for (const x of agrupar(gastos(k + '-01', mesMas(k, 1) + '-01'), 'cat')) prom[x.k] = (prom[x.k] || 0) + x.total / 3;
  }
  abrirHoja(`${cabHoja('Límites por mes')}
    <p class="texto-2 peq" style="margin-top:0">Pon cuánto quieres gastar al mes en cada categoría. Déjalo vacío para no tener límite. Abajo de cada una ves tu promedio de los últimos 3 meses.</p>
    ${CATS_GASTO.filter((c) => c !== 'propias').map((c) => `<label class="campo" style="display:flex;align-items:center;gap:12px">
      <span class="cat-ic chico" style="--c:${CATS[c].c};margin:0">${ic('c-' + c)}</span>
      <span style="flex:1;margin:0;font-size:15px;color:var(--texto)">${esc(CATS[c].n)}<div class="texto-3 peq" style="font-weight:500">promedio ${fmt(prom[c] || 0)}</div></span>
      <input data-pres="${c}" inputmode="numeric" value="${+p[c] || ''}" placeholder="Sin límite" style="width:120px;text-align:right"></label>`).join('')}
    <button class="btn primario ancho" data-acc="guardarPresupuestos">Guardar</button>`);
}

function hojaReglas() {
  const reglas = Object.entries(E.aj.reglas);
  const nombres = Object.fromEntries(E.movs.map((m) => [m.k, m.nombre]));
  abrirHoja(`${cabHoja('Lo que la app aprendió')}
    ${reglas.length ? `<p class="texto-2 peq" style="margin-top:0">Cada vez que llegue un movimiento de estos, va directo a su categoría.</p>
    <div class="tarjeta plana" style="box-shadow:none;background:var(--sup-2)">${reglas.sort((a, b) => (nombres[a[0]] || a[0]).localeCompare(nombres[b[0]] || b[0])).map(([k, c]) => `<div class="fila">
      <span class="cat-ic chico" style="--c:${(CATS[c] || CATS.otros).c}">${ic('c-' + c)}</span>
      <span class="cuerpo"><span class="t1">${esc(nombres[k] || bonito(k.slice(2)))}</span><span class="t2">${esc((CATS[c] || CATS.otros).n)}</span></span>
      <button class="icono-btn" style="box-shadow:none;background:none" data-acc="borrarRegla" data-k="${esc(k)}" aria-label="Olvidar">${ic('i-papelera')}</button></div>`).join('')}</div>`
    : vacio('i-regla', 'Aún no hay reglas', 'Cuando cambies la categoría de un comercio, aparecerá aquí.')}`);
}

function hojaTema() {
  abrirHoja(`${cabHoja('Apariencia')}
    <div class="seg">${[['auto', 'Automática'], ['claro', 'Clara'], ['oscuro', 'Oscura']].map(([v, n]) => `<button class="${E.aj.tema === v ? 'on' : ''}" data-acc="ponerTema" data-v="${v}">${n}</button>`).join('')}</div>
    <div style="height:10px"></div>`);
}

/* ── Sincronizar (lee tus correos en tandas hasta terminar) ─────────────── */
async function sincronizarAhora(primeraVez) {
  if (E.demo) { avisar('En el ejemplo ya está todo al día'); return; }
  if (!conCorreo() && E.telListo) { try { await cargarTodo(); repintar(); avisar('Al día'); } catch { avisar('Sin conexión'); } return; }
  if (E.sincronizando) return;
  if (!conCorreo()) { hojaConectarCorreo(); return; }
  E.sincronizando = true;
  E.progreso = { hechos: 0, total: 0 };
  repintar();
  const antes = E.datos.movs.length;
  try {
    for (let i = 0; i < 80; i++) {
      const r = await llamar('sincronizar');
      if (r.error === 'buzon') { await cargarTodo(); throw new Error('Tu correo no respondió. Lo intento otra vez más tarde.'); }
      if (r.error === 'reconectar') { E.perfil.gmail_conectado = false; throw new Error('Google pidió volver a dar permiso a tu Gmail.'); }
      E.progreso.hechos += r.revisados || 0;
      E.progreso.total = Math.max(E.progreso.total, E.progreso.hechos + (r.pendientes || 0));
      pintarProgreso();
      if (!r.pendientes) break;
    }
    // Bonche listo: la IA clasifica junto todo comercio que aún no está en el diccionario
    E.progreso.fase = 'ia';
    for (let i = 0; i < 12; i++) {
      const c = await llamar('sincronizar', { accion: 'clasificar' });
      E.progreso.ia = (E.progreso.ia || 0) + (c.clasificados || 0);
      pintarProgreso();
      if (!c.restantes || !c.clasificados) break;
    }
    await cargarTodo();
    const nuevos = E.datos.movs.length - antes;
    avisar(primeraVez && nuevos > 0 ? `Listo: ${nuevos.toLocaleString('es-MX')} movimientos` : nuevos > 0 ? `${nuevos} ${nuevos === 1 ? 'movimiento nuevo' : 'movimientos nuevos'}` : 'Ya estabas al día');
  } catch (e) {
    avisar(e.message || 'No se pudo actualizar.');
  } finally {
    E.sincronizando = false; E.progreso = null; repintar();
  }
}
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

function tarjetaProgreso() {
  const p = E.progreso;
  if (!p) return '';
  const pct = p.total ? Math.min(100, (p.hechos / p.total) * 100) : 4;
  return `<section class="tarjeta" id="progreso" style="margin-bottom:12px">
    <div class="etiqueta texto-2" style="font-weight:600;display:flex;gap:8px;align-items:center">${ic('i-actualizar', 'class="gira"')}${p.fase === 'ia' ? `La IA está clasificando los comercios nuevos…${p.ia ? ` (${p.ia})` : ''}` : 'Leyendo los avisos de tus bancos…'}</div>
    <div class="medidor"><i style="width:${pct.toFixed(1)}%"></i></div>
    <div class="medidor-pie"><span>${p.total ? `${p.hechos.toLocaleString('es-MX')} de ${p.total.toLocaleString('es-MX')}` : 'Buscando correos'}</span><span>la IA clasifica cada comercio</span></div>
  </section>`;
}
function pintarProgreso() {
  const el = $('#progreso');
  if (el) el.outerHTML = tarjetaProgreso();
}

function hojaConectarGmail() {
  abrirHoja(`${cabHoja('Conecta tu Gmail')}
    <p class="texto-2" style="margin-top:0">Mis Finanzas lee <b>sólo</b> los avisos de tus bancos y tarjetas (compras, pagos, corte, transferencias y retiros) y los pagos de tus créditos. Nunca envía ni borra correos.</p>
    <p class="texto-3 peq">Se hace <b>una sola vez</b>. Google mostrará «no ha verificado esta aplicación» porque es una app personal: toca <b>Configuración avanzada</b> → <b>Ir a…</b> y marca el permiso de Gmail. No se te vuelve a pedir.</p>
    <button class="btn primario ancho" data-acc="conectarGmailYa">Conectar Gmail</button>`);
}

function hojaInvitar() {
  abrirHoja(`${cabHoja('Invitar a alguien')}
    <p class="texto-2" style="margin-top:0">Cada quien entra con Google o con Face ID y sólo ve sus propios movimientos. Puede llenarse con Apple Pay, con los avisos de tus bancos que llegan a tu correo, o a mano.</p>
    <div class="campo"><input readonly value="${esc(URL_APP)}"></div>
    <div class="dos"><button class="btn" data-acc="copiarEnlace">Copiar enlace</button><button class="btn primario" data-acc="compartirEnlace">Compartir</button></div>`);
}

/* ── Guardar ajustes (en este dispositivo y en tu cuenta) ───────────────── */
function guardarAjustes() {
  E.aj.actualizado = Date.now();
  if (E.demo) return; // el ejemplo no guarda nada
  guardar('mf_aj', JSON.stringify(E.aj));
  programarSubida();
}
function programarSubida() {
  clearTimeout(E.subiendo);
  E.subiendo = setTimeout(async () => {
    const enviado = JSON.parse(JSON.stringify(E.aj));
    const { error } = await sb.from('perfiles').update({ ajustes: enviado }).eq('user_id', E.usuario.id);
    if (error) { if (navigator.onLine) avisar('No se guardaron tus ajustes en la nube; siguen en este dispositivo.'); return; }
    E.perfil.ajustes = enviado; guardarCopia(); subirAgenda();
  }, 1200);
}

/* ── Aviso flotante ─────────────────────────────────────────────────────── */
let avisoT = null;
function avisar(texto, deshacer, ms = 4000) {
  const a = $('#aviso');
  a.innerHTML = `<span>${esc(texto)}</span>${deshacer ? '<button data-acc="deshacer">Deshacer</button>' : ''}`;
  a.hidden = false;
  E.deshacer = deshacer || null;
  clearTimeout(avisoT);
  avisoT = setTimeout(() => { a.hidden = true; }, ms);
}

/* ── Pantallas especiales ───────────────────────────────────────────────── */
function pintarEsqueleto() {
  $('#app').innerHTML = `<div style="height:70px"></div><div class="esq" style="height:190px"></div>
    <div class="mosaicos"><div class="esq" style="height:96px"></div><div class="esq" style="height:96px"></div></div>
    <div class="esq" style="height:300px;margin-top:24px"></div>`;
}
function pantallaBloqueo(error) {
  $('#barra').hidden = true; $('#fab').hidden = true;
  $('#app').classList.add('sin-barra');
  const inv = leer('mf_invita');
  $('#app').innerHTML = `<div class="bloqueo portada">
    <div class="marca"><img src="icono.svg?v=47" alt="">Mis Finanzas</div>
    <h1>${inv ? 'Te invitaron a dividir gastos' : 'Sabe cuánto te queda antes de que lo gastes'}</h1>
    <p>${inv ? 'Entra para ver el grupo. Tus propios movimientos no los ve nadie más.' : 'Tus pagos se anotan solos y se resta lo que falta por cobrarse antes de tu próximo pago.'}</p>
    <div class="franja muestra" aria-hidden="true">${[34, 12, 58, 22, 40, 8, 74, 30, 18].map((v, i) => `<span class="d ${i === 8 ? 'hoy' : ''}"><i style="height:${v}%"></i></span>`).join('')}${[1, 2, 3, 4, 5].map((i) => `<span class="d fut">${i === 3 ? '<u></u>' : ''}<i style="height:32%"></i></span>`).join('')}<span class="cobro"><i>${ic('i-cartera')}</i></span></div>
    <ul class="promesas"><li>${ic('i-candado')}<span>Nunca pide la contraseña de tu banco</span></li><li>${ic('i-check')}<span>Un pago cuenta una sola vez, aunque avise por dos lados</span></li><li>${ic('i-descargar')}<span>Tus datos se descargan y se borran cuando quieras</span></li></ul>
    ${error ? `<p class="sube" role="alert" style="margin:0 0 14px">${esc(error)}</p>` : ''}
    <button class="btn primario ancho" data-acc="entrarGoogle">${ICONO_G}Entrar con Google</button>
    <div class="dos entradas"><button id="btnMs" class="btn" data-acc="entrarMs" hidden>${ICONO_MS}Outlook</button><button class="btn" data-acc="entrarOtro">${ic('i-correo')}<span>iCloud, Yahoo u otro</span></button></div>
    ${hayLlaves() ? `<button class="btn ancho" style="margin-top:10px" data-acc="formas">${ic('i-candado')}Entrar con ${LLAVE}</button>` : ''}
    <button id="btnCorreo" class="btn ancho" style="margin-top:10px" data-acc="correo" hidden>Entrar con un código por correo</button>
    <button class="btn ancho liso" style="margin-top:4px" data-acc="verDemo">Ver un ejemplo sin cuenta</button>
    <p class="texto-3 peq centro" style="margin-top:10px">El correo con el que entras es el que lee los avisos de tus bancos. Después puedes sumar más. <a href="privacy.html" style="color:inherit">Privacidad</a></p>
  </div>`;
  verFormas();
}
/* Primera vez: tres pasos, todos se pueden saltar. */
function pantallaBienvenida(paso) {
  E.bv = paso; $('#barra').hidden = true; $('#fab').hidden = true;
  const app = $('#app'), aj = E.aj;
  app.classList.add('sin-barra', 'entra');
  const via = (acc, icono, t, txt, listo) => `<button class="salida" data-acc="${acc}"><span class="cat-ic" style="--c:${listo ? 'var(--bien)' : 'var(--dato)'}">${ic(listo ? 'i-check' : icono)}</span><span><b>${t}</b><small>${txt}</small></span>${ic('i-der')}</button>`;
  app.innerHTML = `<div class="bloqueo bienvenida"><div class="sem-prog">${[1, 2].map((i) => `<i class="${i <= paso ? 'ya' : ''}"></i>`).join('')}</div>
    ${paso === 1 ? `<h1>¿Cuánto te pagan?</h1><p>Con esto calculo cuánto puedes gastar cada día hasta tu próximo pago.</p>
      <label class="precio"><span>$</span><input id="bvM" inputmode="decimal" value="${+aj.pago_monto ? (+aj.pago_monto).toLocaleString('es-MX') : ''}" placeholder="0" autocomplete="off" aria-label="Lo que recibes en cada pago"></label>
      <div class="seg" role="group" aria-label="Cada cuándo">${[['quincenal', 'Quincena'], ['catorcenal', '14 días'], ['mensual', 'Mes']].map(([v, n]) => `<button class="${aj.frecuencia === v ? 'on' : ''}" data-acc="bvFrec" data-v="${v}">${n}</button>`).join('')}</div>
      <div id="bvExtra" style="margin-top:14px">${extraFrec()}</div>
      <button class="btn primario ancho" data-acc="bvSigue">Continuar</button><button class="btn ancho liso" data-acc="bvSalta">Lo pongo después</button>`
    : `<h1>¿Cómo quieres anotar tus gastos?</h1><p>Elige una o varias. Si el mismo pago llega por dos lados, cuenta una vez.</p>
      ${via('conectarTel', 'i-tarjeta', esAndroid() ? 'Los avisos de tus bancos' : 'Apple Pay en tu iPhone', 'Al momento, con cualquier banco. No necesita tu correo.', E.telListo)}
      ${miGmail() && !conCorreo() ? via('conectarGmailYa', 'i-correo', `Leer a tus bancos en ${esc(miGmail())}`, 'El correo con el que entraste. Trae también tu historial.', false) : ''}
      ${via('conectarGmail', 'i-correo', miGmail() && !conCorreo() ? 'Otro correo' : 'Avisos en tu correo', miGmail() && !conCorreo() ? 'Outlook, iCloud, Yahoo…' : 'Encuentra tus tarjetas y tu historial solo.', conCorreo())}
      ${via('importar', 'i-sube', 'Tus estados de cuenta', 'PDF, foto o Excel, para empezar con tu historial.', E.movs.some((m) => m.extra && m.extra.lote))}
      ${via('bvManual', 'i-mas', 'A mano', 'Con el botón + en dos toques.')}
      <button class="btn primario ancho" style="margin-top:16px" data-acc="bvFin">Ir a mi pantalla</button>`}</div>`;
  if ($('#bvM')) acomodarPrecio($('#bvM'));
}
const extraFrec = () => (E.aj.frecuencia === 'catorcenal' ? `<label class="campo"><span>Un día en que cobraste</span><input id="bvRef" type="date" value="${esc(E.aj.pago_ref)}"></label>` : E.aj.frecuencia === 'mensual' ? `<label class="campo"><span>Día del mes en que cobras</span><input id="bvDia" inputmode="numeric" value="${E.aj.pago_dia || 1}"></label>` : '<p class="texto-3 peq" style="margin:0 2px 14px">El 15 y el último día del mes.</p>');
function terminarBienvenida() { E.bv = 0; E.aj.bienvenida = 1; guardarAjustes(); $('#barra').hidden = false; ir('inicio'); if (leer('mf_invita')) hojaUnirse(leer('mf_invita')); }
const ICONO_MS = '<svg viewBox="0 0 21 21" style="width:18px;height:18px;stroke:none"><path fill="#f25022" d="M0 0h10v10H0z"/><path fill="#7fba00" d="M11 0h10v10H11z"/><path fill="#00a4ef" d="M0 11h10v10H0z"/><path fill="#ffb900" d="M11 11h10v10H11z"/></svg>';
const ICONO_G = '<svg viewBox="0 0 48 48" style="width:20px;height:20px;stroke:none"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>';
function pintarCargando(texto) {
  $('#app').classList.add('sin-barra');
  $('#app').innerHTML = `<div class="bloqueo centro"><img class="logo" src="icono.svg?v=47" alt="" style="margin:0 auto 18px"><p>${esc(texto)}</p></div>`;
}
function pantallaError(e) {
  $('#app').innerHTML = `<div class="bloqueo">${vacio('i-alerta', 'No se pudieron cargar tus datos', e.message || 'Revisa tu conexión.')}
    <button class="btn primario ancho" data-acc="recargar">Reintentar</button></div>`;
}

function aplicarTema(t) {
  const r = document.documentElement;
  if (t === 'claro') r.dataset.theme = 'light';
  else if (t === 'oscuro') r.dataset.theme = 'dark';
  else delete r.dataset.theme;
}

function exportarCSV() {
  const filas = [['Fecha', 'Hora', 'Tipo', 'Comercio', 'Categoría', 'Subcategoría', 'Monto', 'Tarjeta', 'Nota', 'Texto original']];
  for (const m of E.movs) filas.push([m.f, m.h || '', m.tipo, m.nombre, (CATS[m.cat] || CATS.otros).n, cap(m.sub || ''), (m.tipo === 'deposito' ? m.m : -m.m).toFixed(2), nombreTarjeta(m.tj), m.nota || '', m.c]);
  const csv = '﻿' + filas.map((f) => f.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\r\n');
  compartirArchivo(csv, `mis-finanzas-${iso(hoy())}.csv`, 'text/csv');
}

/* ── Acciones (delegación de clics) ─────────────────────────────────────── */
const verLista = (d) => { Object.assign(E.f, { cat: d.cat, sub: d.sub || null, tj: null, k: null, g: null, q: '', tipo: d.cat === 'ingreso' ? 'ingresos' : 'gastos', desde: d.desde, hasta: d.hasta, limite: 120 }); ir('movimientos'); };
const ACC = {
  ...ACC_TARJETAS,
  ...ACC_CARTERA,
  ...ACC_LINEA,
  ...ACC_DINERO, ...ACC_DESG,
  ...ACC_GAS,
  ...ACC_SUPER,
  ...ACC_CREDITOS,
  ...ACC_EXTRAS,
  ...ACC_INFORME,
  ...ACC_ASESOR,
  ...ACC_EXPLORAR,
  ...ACC_FACTURAS, ...ACC_ROBOT,
  ...ACC_CONECTAR,
  ...ACC_PLAN,
  ...ACC_GRUPOS,
  ...ACC_ENTRAR,
  ...ACC_IMPORTAR,
  ...ACC_HISTORIAL, ...ACC_CLAVE, ...ACC_DESGLOSE,
  ...ACC_CORREO,
  discreto: () => { E.discreto = !E.discreto; guardar('mf_discreto', E.discreto ? '1' : null); repintar(); },
  verPend: () => { E.verPend = !E.verPend; repintar(); },
  noHist: () => { guardar('mf_no_hist', '1'); repintar(); avisar('Lo encuentras dentro de cada tarjeta'); },
  traerCortas: () => hojaHistorial((E.cortas || []).length === 1 ? E.cortas[0] : ''),
  noGmail: () => { guardar('mf_no_gmail', '1'); repintar(); avisar('Lo encuentras en tu cuenta'); },
  comoInstalar: () => abrirHoja(`${cabHoja('Ponla en tu pantalla de inicio')}<ol class="pasos"><li><div>Toca <b>Compartir</b> en Safari.</div></li><li><div>Elige <b>«Agregar a inicio»</b>.</div></li><li><div>Ábrela desde ahí y entra una vez con Google.</div></li></ol>`),
  verDemo: () => entrarDemo(),
  salirDemo: () => { sessionStorage.removeItem('mf_vista'); location.replace(location.pathname); },
  bvFrec: (d, b) => { E.aj.frecuencia = d.v; b.parentElement.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); $('#bvExtra').innerHTML = extraFrec(); },
  bvSigue: () => {
    const v = numero($('#bvM').value); if (!(v > 0)) { $('#bvM').focus(); avisar('Escribe cuánto recibes'); return; }
    E.aj.pago_monto = v;
    if ($('#bvRef')) E.aj.pago_ref = $('#bvRef').value || E.aj.pago_ref;
    if ($('#bvDia')) E.aj.pago_dia = Math.min(28, Math.max(1, numero($('#bvDia').value) || 1));
    guardarAjustes(); pantallaBienvenida(2);
  },
  bvSalta: () => pantallaBienvenida(2),
  bvManual: () => { terminarBienvenida(); hojaManual(); },
  bvFin: terminarBienvenida,
  irTarjetas: () => ir('tarjetas'),
  cerrar: () => cerrarHoja(),
  recargar: () => location.reload(),
  noLinea: () => { guardar('mf_no_linea', '1'); repintar(); avisar('Lo encuentras en tu cuenta'); },
  noTel: () => { guardar('mf_no_tel', '1'); repintar(); avisar('Lo encuentras en tu cuenta'); },
  noInstalar: () => { guardar('mf_no_instalar', '1'); repintar(); },
  sincronizar: () => { cerrarHojaSinGuardar(); sincronizarAhora(); revisarBeneficios(); },
  periodoInicio: (d) => { E.periodoInicio = d.v; repintar(); },
  detalle: (d) => { E.hojaTodos = true; hojaDetalle(d.id); },
  alternarTodos: (d, b) => { E.hojaTodos = !(E.hojaTodos !== false); b.querySelector('.sw').classList.toggle('on', E.hojaTodos); },
  ponerCat: (d) => ponerCategoria(d.id, d.cat),
  hoyTj: (d) => {
    E.hoyTj = d.tj || null; E.tjMes = null; vibrar(8);
    const x = (document.querySelector('.tj-f') || {}).scrollLeft || 0; ir('inicio', true);
    const f = document.querySelector('.tj-f'); if (f) { f.scrollLeft = x; const on = f.querySelector('.on'); if (on) on.scrollIntoView({ inline: 'nearest', block: 'nearest' }); }
  },
  verCategoria: (d, b) => { if (d.cat !== 'ingreso' && d.cat !== 'propias' && d.desde) { const R = [{ t: 'cat', k: d.cat }]; if (d.sub) R.push({ t: 'sub', k: d.sub }); abrirExplorar(R, d.desde, d.hasta || mesMas(mesDe(iso(hoy())), 1) + '-01', b); return; } verLista(d); },
  verComercio: (d) => { cerrarHojaSinGuardar(); Object.assign(E.f, { k: d.k || null, g: d.g || null, sub: null, cat: null, tj: null, q: '', tipo: 'todo', desde: null, hasta: null, todo: true, limite: 120 }); ir('movimientos'); },
  verTarjeta: (d) => { const R = rangoAnalisis(); Object.assign(E.f, { tj: d.tj, cat: null, sub: null, k: null, g: null, q: '', tipo: 'gastos', desde: R.desde, hasta: R.hasta, limite: 120 }); ir('movimientos'); },
  tipoMov: (d) => { E.f.tipo = d.v; E.f.cat = null; E.f.sub = null; trasFiltro(); },
  catMov: (d) => { E.f.cat = d.v || null; E.f.sub = null; trasFiltro(); },
  subMov: (d) => { E.f.sub = d.v || null; trasFiltro(); },
  verGasolina: () => { cerrarHojaSinGuardar(); Object.assign(E.f, { cat: 'transporte', sub: 'gasolina', tj: null, k: null, g: null, q: '', tipo: 'gastos', desde: null, hasta: null, todo: true, limite: 120 }); ir('movimientos'); },
  agregarGasolina: () => hojaManual({ desc: 'Gasolina', cat: 'transporte' }),
  confirmarMonto: (d) => cambiarMonto(d.id, d.m),
  corregirMonto: (d) => cambiarMonto(d.id, $('#montoMov').value),
  noEsMio: (d) => ocultarMovimiento(d.id),
  mostrarOcultos: () => { const antes = JSON.stringify(E.aj); for (const m of E.ocultos) { delete E.aj.cambios[m.id].oculto; if (!Object.keys(E.aj.cambios[m.id]).length) delete E.aj.cambios[m.id]; } guardarAjustes(); preparar(); repintar(); avisar('Ya cuentan otra vez', () => { E.aj = JSON.parse(antes); guardarAjustes(); preparar(); repintar(); }); },
  verPropias: (d) => { E.f = { ...E.f, tipo: 'todo', cat: 'propias', sub: '', mes: d.mes || E.f.mes }; repintar(); window.scrollTo(0, 0); },
  verSin: (d) => hojaSin(d.mes),
  sinSon: (d) => { E.aj.sinDestino = d.v; guardarAjustes(); preparar(); cerrarHoja(); repintar(); avisar(d.v === 'gasto' ? 'Los sumo como gasto' : 'No los sumo'); },
  irAlertas: () => { cerrarHojaSinGuardar(); ir('alertas'); }, atras: () => { atras(); },
  irAhorra: () => { guardar('mf_menu46', '1'); ir('dinero'); }, noMenu: () => { guardar('mf_menu46', '1'); repintar(); },
  filtros: hojaFiltros,
  pestGastos: (d) => { E.pestG = 1; if (d.v === 'lista') { ir('movimientos'); return; } E.an.vista = d.v; if (d.v === 'habitos' && E.an.rango === 'todo') E.an.rango = '6m'; if (E.vista === 'analisis') { repintar(); window.scrollTo(0, 0); } else ir('analisis'); },
  cuandoMov: (d) => { Object.assign(E.f, { todo: !!d.v, desde: null, hasta: null }); trasFiltro(); },
  quitaFiltro: (d) => { const V = { tipo: { tipo: 'gastos' }, cat: { cat: null, sub: null }, sub: { sub: null }, tj: { tj: null }, com: { k: null, g: null }, fecha: { desde: null, hasta: null, todo: false } }; Object.assign(E.f, d.k === 'todos' ? Object.assign({}, ...Object.values(V)) : V[d.k]); trasFiltro(); },
  porConfirmar: () => { const m = E.movs.find((x) => x.revisar); if (m) hojaDetalle(m.id); },
  ponerSub: (d) => ponerSubcategoria(d.id, d.v),
  tjMov: (d) => { E.f.tj = d.v || null; trasFiltro(); },
  mesMov: (d) => { E.f.mes = mesMas(E.f.mes, +d.d); E.f.limite = 120; repintar(); },

  masMovs: () => { E.f.limite += 200; repintar(); },
  limpiarQ: () => { E.f.q = ''; repintar(); },
  mesDia: (d) => { E.an.mesDia = mesMas(E.an.mesDia || mesDe(iso(hoy())), +d.d); repintar(); },
  verDia: (d) => hojaDia(d.f, d.tj),
  fichaComercio: (d) => { cerrarHojaSinGuardar(); hojaComercio(d.g); },
  mesCmp: (d) => { E.an.cmp = mesMas(E.an.cmp || mesDe(iso(hoy())), +d.d); repintar(); },
  rango: (d) => { E.an.rango = d.v; if (d.v === 'mes') E.an.mes = mesDe(iso(hoy())); repintar(); },
  mesAn: (d) => { E.an.mes = mesMas(E.an.mes || mesDe(iso(hoy())), +d.d); repintar(); },
  revisar: () => { E.revTotal = Math.max(1, gruposPorRevisar().length); E.revPos = 0; hojaRevisar(0); },
  revBien: (d) => { E.aj.revisados[d.k] = 1; guardarAjustes(); E.revPos = (E.revPos || 0) + 1; hojaRevisar(+d.i); },
  revCat: (d) => { E.aj.reglas[d.k] = d.cat; E.aj.revisados[d.k] = 1; guardarAjustes(); preparar(); E.revPos = (E.revPos || 0) + 1; hojaRevisar(+d.i); },
  revBienTodo: () => { for (const x of gruposPorRevisar()) E.aj.revisados[x.k] = 1; E.aj.revisado_en = Date.now(); guardarAjustes(); cerrarHoja(); avisar('Listo, todo revisado'); },
  editarPago: hojaPago,
  guardarPago: () => {
    const n = (s) => parseFloat(String(s).replace(/[$,\s]/g, '')) || 0;
    Object.assign(E.aj, { pago_monto: n($('#ajMonto').value), frecuencia: $('#ajFrec').value, pago_ref: $('#ajRef').value || E.aj.pago_ref, pago_dia: Math.min(28, Math.max(1, n($('#ajDia').value) || 1)), meta_ahorro: Math.min(90, Math.max(0, n($('#ajMeta').value))), horas_semana: Math.min(90, Math.max(1, n($('#ajHoras').value) || 40)) });
    guardarAjustes(); cerrarHoja(); repintar(); avisar('Guardado');
  },
  editarPresupuestos: hojaPresupuestos,
  guardarPresupuestos: () => {
    document.querySelectorAll('[data-pres]').forEach((i) => { const v = parseFloat(i.value.replace(/[$,\s]/g, '')); if (v > 0) E.aj.presupuestos[i.dataset.pres] = v; else delete E.aj.presupuestos[i.dataset.pres]; });
    guardarAjustes(); cerrarHoja(); repintar(); avisar('Límites guardados');
  },
  editarReglas: hojaReglas,
  borrarRegla: (d) => { delete E.aj.reglas[d.k]; delete E.aj.revisados[d.k]; guardarAjustes(); preparar(); hojaReglas(); },
  exportar: exportarCSV,
  editarTema: hojaTema,
  ponerTema: (d) => { E.aj.tema = d.v; guardar('mf_tema', d.v); aplicarTema(d.v); guardarAjustes(); cerrarHoja(); repintar(); },
  entrarGoogle: () => entrarConGoogle(false),
  conectarGmailYa: () => entrarConGoogle(true),
  revisarPase: () => revisarPase(),
  cancelarPase: () => { clearInterval(esperaT); guardar('mf_pareo', null); if (E.usuario) location.reload(); else pantallaBloqueo(); },
  cerrarVentana: () => { try { window.close(); } catch { /* nada */ } avisar('Toca la X de arriba para cerrar'); },
  conectarGmail: () => hojaConectarCorreo(),
  conectarSoloGmail: () => hojaConectarGmail(),
  invitar: () => hojaInvitar(),
  copiarEnlace: async () => { try { await navigator.clipboard.writeText(URL_APP); avisar('Enlace copiado'); } catch { avisar('No se pudo copiar'); } },
  compartirEnlace: async () => {
    try { await navigator.share({ title: 'Mis Finanzas', text: 'Mis gastos se anotan solos y me dice cuánto me queda antes del pago:', url: URL_APP }); }
    catch { ACC.copiarEnlace(); }
  },
  cerrarSesion: async () => {
    if (!confirm('¿Cerrar sesión en este dispositivo?')) return;
    await borrarLocal();
    await sb.auth.signOut();
    location.replace(location.pathname);
  },
  borrarCuenta: async () => {
    if (!confirm('Se borrarán para siempre tu cuenta, tus movimientos y el permiso a tu Gmail. No se puede deshacer. ¿Continuar?')) return;
    try { await llamar('borrar-cuenta'); } catch (e) { avisar(e.message); return; }
    await borrarLocal();
    await sb.auth.signOut();
    location.replace(location.pathname);
  },
  deshacer: () => { const f = E.deshacer; $('#aviso').hidden = true; if (f) f(); },
  manualTipo: (d, b) => {
    E.manualTipo = d.v;
    b.parentElement.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
    $('#manCats').hidden = $('#manMeses').hidden = d.v === 'deposito';
  },
  manualCat: (d, b) => { E.manualCat = d.cat; b.parentElement.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); },
  guardarManual: () => {
    const monto = parseFloat($('#manMonto').value.replace(/[$,\s]/g, ''));
    if (!(monto > 0)) { $('#manMonto').focus(); avisar('Escribe el monto'); return; }
    const desc = $('#manDesc').value.trim() || (E.manualTipo === 'deposito' ? 'Ingreso' : CATS[E.manualCat].n);
    const ahora = new Date();
    const meses = E.manualTipo === 'compra' ? +$('#manMsi').value : 1;
    if (meses > 1) E.aj.cambios['m' + ahora.getTime()] = { msi: meses };
    E.aj.manuales.push({ id: 'm' + ahora.getTime(), f: $('#manFecha').value || iso(hoy()), h: `${pad(ahora.getHours())}:${pad(ahora.getMinutes())}`, m: Math.round(monto * 100) / 100,
      tipo: E.manualTipo, c: desc.toUpperCase(), cat: E.manualTipo === 'deposito' ? 'ingreso' : E.manualCat, tj: $('#manTj').value });
    const k = claveDe({ tipo: E.manualTipo, c: desc.toUpperCase() });
    if (!E.aj.nombres[k]) E.aj.nombres[k] = desc;
    guardarAjustes(); preparar(); cerrarHoja(); repintar(); avisar('Agregado');
  },
  borrarManual: (d) => {
    const antes = JSON.stringify(E.aj);
    E.aj.manuales = E.aj.manuales.filter((m) => m.id !== d.id);
    guardarAjustes(); preparar(); cerrarHojaSinGuardar(); repintar();
    avisar('Borrado', () => { E.aj = JSON.parse(antes); guardarAjustes(); preparar(); repintar(); });
  },
};

const SOLO_CUENTA = new Set(['misLlaves', 'importar', 'traerHistorial', 'pegar', 'conectarTel', 'conectarGmail', 'conectarGmailYa', 'invitarGrupo', 'tengoInvitacion', 'invitar', 'cerrarSesion', 'borrarCuenta']);
document.addEventListener('click', (e) => {
  const nav = e.target.closest('[data-ir]');
  if (nav) {
    if (nav.closest('#barra') && nav.dataset.ir === 'movimientos') Object.assign(E.f, { cat: null, tj: null, k: null, g: null, sub: null, desde: null, hasta: null, todo: false, limite: 120 });
    if (nav.closest('.tarjeta, .seccion') && nav.dataset.ir === 'movimientos') Object.assign(E.f, { cat: null, tj: null, k: null, g: null, sub: null, q: '', desde: null, hasta: null, todo: false, tipo: 'todo', limite: 120 });
    cerrarHojaSinGuardar(); ir(nav.dataset.ir); return;
  }
  const b = e.target.closest('[data-acc]');
  if (b && E.demo && SOLO_CUENTA.has(b.dataset.acc)) { e.preventDefault(); avisar('Eso funciona con tu cuenta'); return; }
  if (b && ACC[b.dataset.acc]) { e.preventDefault(); ACC[b.dataset.acc](b.dataset, b, e); return; }
  if (!e.target.closest('[data-tip]')) ocultarTip();
});
document.addEventListener('input', (e) => {
  if (e.target.id === 'q') {
    E.f.q = e.target.value; E.f.limite = 120;
    clearTimeout(E.tq);
    E.tq = setTimeout(() => {
      const pos = e.target.selectionStart;
      repintar();
      const q = $('#q'); if (q) { q.focus(); q.setSelectionRange(pos, pos); }
    }, 180);
  }
});
document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.id === 'codigo') ACC.entrar(); });
$('#fab').addEventListener('click', () => hojaManual());
document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.id === 'asQ') { e.preventDefault(); preguntarAsesor(); }
  if (e.key === 'Escape' && !$('#hoja').hidden) cerrarHoja();
  if (e.key === 'Enter' && (e.target.id === 'alM' || e.target.id === 'alQ')) e.target.blur();
});

/* La tarjeta se inclina con el dedo o el ratón y la luz la sigue. */
let inclinada = null;
document.addEventListener('pointermove', (e) => {
  const p = e.target.closest && e.target.closest('.plastico');
  if (inclinada && inclinada !== p) { inclinada.classList.remove('viva'); inclinada = null; }
  if (!p || quieto()) return;
  const r = p.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
  inclinada = p; p.classList.add('viva');
  p.style.setProperty('--rx', `${((0.5 - y) * 14).toFixed(1)}deg`);
  p.style.setProperty('--ry', `${((x - 0.5) * 18).toFixed(1)}deg`);
  p.style.setProperty('--lx', `${(x * 100).toFixed(0)}%`);
  p.style.setProperty('--ly', `${(y * 100).toFixed(0)}%`);
}, { passive: true });
for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) document.addEventListener(ev, () => { if (inclinada) { inclinada.classList.remove('viva'); inclinada = null; } }, { passive: true });

/* La hoja se baja arrastrándola desde arriba, como en el sistema. */
(() => {
  const h = $('#hoja');
  let y0 = null, dy = 0, t0 = 0;
  h.addEventListener('touchstart', (e) => {
    const arriba = e.touches[0].clientY - h.getBoundingClientRect().top < 64;
    y0 = arriba && innerWidth < 980 && !e.target.closest('button, input, select, textarea') ? e.touches[0].clientY : null; dy = 0; t0 = Date.now();
  }, { passive: true });
  h.addEventListener('touchmove', (e) => {
    if (y0 == null) return;
    dy = Math.max(0, e.touches[0].clientY - y0);
    if (dy > 4) { e.preventDefault(); h.classList.add('arrastra'); h.style.transform = `translateY(${dy}px)`; }
  }, { passive: false });
  const soltar = () => {
    if (y0 == null) return;
    y0 = null; h.classList.remove('arrastra');
    if (dy > 110 || (dy > 40 && dy / (Date.now() - t0) > 0.6)) cerrarHoja(); else h.style.transform = '';
  };
  h.addEventListener('touchend', soltar); h.addEventListener('touchcancel', soltar);
})();
// Al volver a la app después de un rato, trae lo nuevo sin hacer nada.
document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState !== 'visible' || !E.datos || E.sincronizando || E.demo) return;
  // Si el teléfono acaba de avisar un pago, se trae ya; lo demás, cada 10 minutos.
  const quieta = $('#hoja').hidden || $('#hoja').classList.contains('sale');
  try {
    if (Date.now() - (E.ultimaCarga || 0) < 10 * 60 * 1000) {
      if (!E.telListo) return;
      const { data } = await sb.from('enlaces').select('ultimo').maybeSingle();
      if (!data || data.ultimo === E.telUltimo) return;
    }
    const antes = `${E.datos.generado}|${E.telUltimo}|${E.datos.movs.length}`;
    await Promise.all([cargarTodo(), cargarGrupos().catch(() => {})]);
    if (`${E.datos.generado}|${E.telUltimo}|${E.datos.movs.length}` !== antes && quieta) repintar();
  } catch { /* sin red */ }
});

/* La app instalada puede quedar abierta días: al volver revisa si hay versión nueva y se recarga,
   nunca con una hoja abierta, algo a medio escribir ni a media entrada con Google. */
const MI_V = (document.querySelector('script[src^="app.js"]').getAttribute('src').match(/v=(\d+)/) || [])[1];
let hayNueva = false, revisada = 0;
function ponerNueva() {
  if (!hayNueva || !$('#hoja').hidden || leer('mf_pareo') || E.sincronizando || /INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName)) return;
  if (Date.now() - (+sessionStorage.getItem('mf_recarga') || 0) < 120000) return; // sin bucles si la red aún da la vieja
  sessionStorage.setItem('mf_recarga', Date.now());
  location.reload();
}
async function revisarVersion() {
  if (document.visibilityState !== 'visible') return;
  if (!hayNueva && Date.now() - revisada > 60000) {
    revisada = Date.now();
    try { const v = (await (await fetch(`index.html?z=${Date.now()}`, { cache: 'no-store' })).text()).match(/app\.js\?v=(\d+)/); hayNueva = !!v && +v[1] > +MI_V; } catch { /* sin red */ }
  }
  ponerNueva();
}
document.addEventListener('visibilitychange', revisarVersion);
setInterval(revisarVersion, 30000);
setTimeout(revisarVersion, 1500);

E.ultimaCarga = Date.now();
iniciar();
