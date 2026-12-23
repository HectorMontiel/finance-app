/* Mis Finanzas — tarjetas, cashback y asesor. Se carga antes que app.js: aquí sólo hay datos y funciones. */
'use strict';

/* ── Qué devuelve cada producto (se revisa a mano; «visto» = fecha de la fuente) ──────────────
   Los porcentajes de LikeU se comprobaron además con los avisos reales de compra (dic-2026). */
const PRODUCTOS = {
  likeu: { n: 'LikeU', banco: 'Santander', tipo: 'Crédito', color: 'rojo', santander: true,
    tasas: { farmacias: 6, restaurantes: 5, telecom: 4, super: 1 }, tope: 500, visto: 'mar 2026',
    nota: 'Tienes que estar inscrito al programa Cashback en la app de Santander. Gasolina, OXXO y entretenimiento no participan.' },
  debito: { n: 'Débito LikeU / Nómina', banco: 'Santander', tipo: 'Débito', color: 'grafito', santander: true,
    tasas: { farmacias: 3, restaurantes: 2, telecom: 1 }, tope: 500, visto: 'dic 2025',
    nota: 'Pide inscripción y usar la app de Santander al menos una vez al mes.' },
  santander: { n: 'Crédito', banco: 'Santander', tipo: 'Crédito', color: 'vino', santander: true, tasas: {}, nota: 'Elige el producto exacto para conocer sus beneficios.' },
  puntos: { n: 'Unique Rewards', banco: 'Santander', tipo: 'Crédito', color: 'noche', santander: true, tasas: {}, nota: 'Acumula puntos, no cashback.' },
  cuenta: { n: 'Cuenta', banco: 'Santander', tipo: 'Cuenta', color: 'plata', santander: true, tasas: {} },
  joy: { n: 'Joy', banco: 'Banamex', tipo: 'Crédito', color: 'mar', de: 'banamex', tasas: {}, nota: 'Pon aquí los porcentajes que te da tu tarjeta para que el asesor la compare.' },
  banamex: { n: 'Débito', banco: 'Banamex', tipo: 'Débito', color: 'plata', de: 'banamex', tasas: {}, nota: 'Pon aquí los porcentajes que te da tu tarjeta.' },
  bbvaazul: { n: 'Azul', banco: 'BBVA', tipo: 'Crédito', color: 'noche', de: 'bbva', tasas: {}, nota: 'Pon aquí los porcentajes que te da tu tarjeta para que el asesor la compare.' },
  bbva: { n: 'Débito', banco: 'BBVA', tipo: 'Débito', color: 'mar', de: 'bbva', tasas: {}, nota: 'Pon aquí los porcentajes que te da tu tarjeta.' },
  sinbanco: { n: 'Tarjeta', banco: 'Por identificar', tipo: 'Apple Pay', color: 'grafito', de: '', tasas: {}, nota: 'Se identifica sola con el primer aviso del banco.' },
  hsbc2now: { n: '2Now', banco: 'HSBC', tipo: 'Crédito', color: 'grafito', tasas: { todo: 2 }, visto: '2026',
    nota: 'Las fuentes no coinciden en el tope mensual: confírmalo con el banco.' },
  rappi: { n: 'RappiCard', banco: 'Rappi', tipo: 'Crédito', color: 'noche', tasas: { todo: 1 }, visto: '2026', nota: '3 % en compras dentro de la app de Rappi.' },
  nueva: { n: 'Tarjeta', banco: '', tipo: 'Crédito', color: 'mar', de: '', tasas: {}, nota: 'Sus beneficios se buscan solos.' },
  otra: { n: 'Otra tarjeta', banco: 'Otro banco', tipo: 'Crédito', color: 'mar', tasas: {}, nota: 'Los porcentajes los pusiste tú.' },
};
/* Con qué nombre se investiga cada producto. */
const BUSCA = { likeu: ['santander', 'LikeU'], debito: ['santander', 'Débito LikeU'], puntos: ['santander', 'Unique Rewards'], joy: ['banamex', 'Joy'], bbvaazul: ['bbva', 'Azul'], hsbc2now: ['hsbc', '2Now'], rappi: ['rappi', 'RappiCard'] };
const BANCOS_N = { santander: 'Santander', banamex: 'Banamex', bbva: 'BBVA', nu: 'Nu', hsbc: 'HSBC', banorte: 'Banorte', scotiabank: 'Scotiabank', amex: 'American Express', inbursa: 'Inbursa', hey: 'Hey Banco', stori: 'Stori', klar: 'Klar', plata: 'Plata', rappi: 'Rappi', mercadopago: 'Mercado Pago', invex: 'INVEX', uala: 'Ualá', afirme: 'Afirme', banregio: 'Banregio', didi: 'DiDi', liverpool: 'Liverpool', falabella: 'Falabella' };
const claveProd = (b, n) => `${b}|${n.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()}`;
const COLORES = { rojo: 'Rojo', vino: 'Vino', noche: 'Noche', grafito: 'Grafito', mar: 'Mar', bosque: 'Bosque', plata: 'Plata' };

/* Giros: cómo clasifica un banco la compra, y qué categoría nuestra le toca. */
const GIROS = {
  restaurantes: { n: 'Restaurantes', ic: 'c-comida', q: /restaur|cena|comida|comer|taco|sushi|pizza|hambur|bar\b|antro|caf[eé]|starbucks|desayun|mcdonald|helado|postre/i },
  farmacias: { n: 'Farmacia', ic: 'c-salud', q: /farmac|medicin|medicament|pastilla|guadalajara|similares|benavides/i },
  super: { n: 'Súper', ic: 'c-super', q: /s[uú]per(?!\s*m[oó]vil)|despensa|mandado|costco|walmart|soriana|chedraui|heb\b|la comer|sam'?s/i },
  gasolina: { n: 'Gasolina', ic: 'c-transporte', q: /gasolin|gasolinera|tanque|cargar gas/i },
  telecom: { n: 'Internet y teléfono', ic: 'c-servicios', q: /internet|tel[eé]fon|telcel|telmex|izzi|totalplay|megacable|celular.*plan|plan.*celular|recarga|at&t|movistar/i },
  cine: { n: 'Cine', ic: 'c-entretenimiento', q: /\bcine|cin[eé]polis|cinemex|pel[ií]cula/i },
  linea: { n: 'Compras en línea', ic: 'c-compras', q: /en l[ií]nea|amazon|mercado libre|shein|temu|internet.*compra/i },
  departamental: { n: 'Tienda departamental', ic: 'c-compras', q: /liverpool|palacio|sears|suburbia|coppel|ropa|zapato|tenis/i },
  viajes: { n: 'Viajes', ic: 'c-viajes', q: /vuelo|hotel|viaj|avi[oó]n|airbnb|hosped/i },
  conveniencia: { n: 'OXXO y tienditas', ic: 'c-super', q: /oxxo|7.?eleven|seven|tiendita|abarrote|conveniencia/i },
  entretenimiento: { n: 'Conciertos y eventos', ic: 'c-entretenimiento', q: /concierto|evento|boleto|ticketmaster|partido|videojuego/i },
  salud: { n: 'Médico', ic: 'c-salud', q: /doctor|m[eé]dico|dentista|hospital|laborator|an[aá]lisis/i },
  otros: { n: 'Otra cosa', ic: 'i-tarjeta', q: null },
};
/* Promociones con fecha: se dejan de mostrar solas al vencer. */
const PROMOS = [
  { giro: 'cine', prods: ['likeu', 'santander', 'puntos'], tasa: 5, dias: [1, 2, 3, 4, 5], hasta: '2027-08-26', txt: '5 % de cashback en Cinépolis en línea, de lunes a viernes' },
];

function giroDe(m) {
  const s = m.sub || '';
  if (m.cat === 'comida') return 'restaurantes';
  if (m.cat === 'salud') return s === 'farmacia' ? 'farmacias' : 'salud';
  if (m.cat === 'super') return s === 'conveniencia' || s === 'mercado o tienda local' ? 'conveniencia' : 'super';
  if (m.cat === 'transporte') return s === 'gasolina' ? 'gasolina' : 'otros';
  if (m.cat === 'servicios') return s === 'teléfono e internet' ? 'telecom' : 'otros';
  if (m.cat === 'entretenimiento') return s === 'cine' ? 'cine' : 'entretenimiento';
  if (m.cat === 'compras') return s === 'tienda en línea' ? 'linea' : s === 'departamental' ? 'departamental' : 'otros';
  return m.cat === 'viajes' ? 'viajes' : 'otros';
}

/* ── Datos de cada tarjeta ──────────────────────────────────────────────── */
const cbDe = (m) => (m.tipo === 'compra' && m.extra && +m.extra.cb) || 0;
const sumaCb = (arr) => Math.round(arr.reduce((a, m) => a + cbDe(m), 0) * 100) / 100;

function productoDe(tj) {
  const guardado = (E.aj.plasticos || {})[tj];
  if (guardado && PRODUCTOS[guardado.prod]) return guardado.prod;
  const ms = E.movs.filter((m) => m.tj === tj);
  if (ms.some((m) => m.fmt === 'U')) return 'puntos';
  // De otro banco: lo dice el aviso. Los correos de Santander no llevan banco.
  const ficha = ((E.perfil && E.perfil.tarjetas_banco) || {})[tj];
  const banco = (ficha && ficha.banco) || (ms.find((m) => m.extra && m.extra.banco) || { extra: {} }).extra.banco;
  const deSantander = ms.some((m) => !m.manual && (!m.extra || !m.extra.banco) && String((m.extra && m.extra.fuentes) || 'C').includes('C'));
  // El nombre que da el aviso manda: «Joy», «Azul»… Uno que no conozco es una tarjeta nueva, no se confunde con otra.
  const propio = ficha && ficha.n && !['Crédito', 'Débito'].includes(ficha.n) ? ficha.n : '';
  if (!deSantander && banco === 'banamex') return ficha && ficha.tipo === 'debito' ? 'banamex' : propio && propio !== 'Joy' ? 'nueva' : 'joy';
  if (!deSantander && banco === 'bbva') return ficha && ficha.tipo === 'debito' ? 'bbva' : propio && propio !== 'Azul' ? 'nueva' : 'bbvaazul';
  if (!deSantander && banco && banco !== 'santander') return 'nueva';
  if (!deSantander && !banco && ms.length && !/^\d+$/.test(tj)) return 'sinbanco';
  const compras = ms.filter((m) => m.tipo === 'compra');
  if (compras.length < ms.length / 2) return 'cuenta';
  // Se reconoce por lo que devuelve en farmacias y restaurantes (6/5 % crédito, 3/2 % débito).
  const tasas = compras.filter((m) => cbDe(m) && ['restaurantes', 'farmacias'].includes(giroDe(m))).map((m) => (100 * cbDe(m)) / m.original);
  if (tasas.length) return mediana(tasas) >= 4 ? 'likeu' : 'debito';
  return 'santander';
}
function fichaTarjeta(tj) {
  const mia = (E.aj.externas || []).find((x) => x.id === tj);
  const cfg = mia || (E.aj.plasticos || {})[tj] || {};
  const prod = mia ? (PRODUCTOS[mia.prod] ? mia.prod : 'otra') : productoDe(tj);
  const ficha = (!mia && ((E.perfil && E.perfil.tarjetas_banco) || {})[tj]) || {};
  let p = PRODUCTOS[prod];
  const bk = ficha.banco || (prod === 'nueva' && ((E.movs.find((m) => m.tj === tj && m.extra && m.extra.banco) || { extra: {} }).extra.banco)) || '';
  if (prod === 'nueva') p = { ...p, banco: BANCOS_N[bk] || 'Otro banco', n: ficha.n || 'Tarjeta', tipo: ficha.tipo === 'debito' ? 'Débito' : 'Crédito' };
  // Beneficios investigados: los comprobados en la página del banco corrigen la tabla; los demás sólo la completan.
  const busca = BUSCA[prod] || (prod === 'nueva' && bk && ficha.n && !['Crédito', 'Débito'].includes(ficha.n) ? [bk, ficha.n] : null);
  const ben = busca ? (E.benef || {})[claveProd(...busca)] : null;
  if (ben && ben.estado !== 'sin_datos') {
    const of = (ben.fuentes || []).some((f) => f.oficial), t = ben.tasas || {};
    p = { ...p, tasas: of ? { ...p.tasas, ...t } : { ...t, ...p.tasas }, tope: ben.tope || p.tope, visto: Object.keys(t).length && ben.visto ? fDia(ben.visto.slice(0, 10)) : p.visto };
  }
  return { tj, prod, p, ben, busca, ad: !!ficha.ad, externa: !!mia, tipo: ficha.ad ? `${p.tipo} adicional` : p.tipo, banco: (mia && mia.banco) || p.banco,
    nombre: mia ? mia.n : E.aj.tarjetas[tj] || (/^\d+$/.test(tj) ? p.n : tj), corto: mia ? mia.n : /^\d+$/.test(tj) ? `${E.aj.tarjetas[tj] || p.n} ·${tj}` : E.aj.tarjetas[tj] || tj,
    color: COLORES[cfg.color] ? cfg.color : p.color, tasas: cfg.tasas || p.tasas, tope: p.tope || 0 };
}
/* Con movimientos en los últimos 6 meses, la más usada primero; luego las de otros bancos. */
function misTarjetas() {
  const desde = iso(sumaDias(hoy(), -183));
  const n = {};
  for (const m of E.movs) if (m.tj && m.tj !== 'EFECTIVO' && m.f >= desde && esGasto(m)) n[m.tj] = (n[m.tj] || 0) + 1;
  const vivas = Object.keys(n).sort((a, b) => n[b] - n[a]);
  const cuentas = vivas.filter((t) => productoDe(t) === 'cuenta');
  return [...vivas.filter((t) => !cuentas.includes(t)), ...(E.aj.externas || []).map((x) => x.id), ...cuentas].map(fichaTarjeta);
}
const tarjetasViejas = () => { const v = new Set(misTarjetas().map((x) => x.tj)); return E.tarjetasVistas.filter((t) => t !== 'EFECTIVO' && !v.has(t)); };

/* ── Motor del asesor: porcentaje que de verdad te da cada tarjeta ──────── */
function tasaReal(F, giro) {
  const base = F.tasas[giro] ?? F.tasas.todo ?? 0;
  const desde = iso(sumaDias(hoy(), -365));
  const c = F.externa ? [] : E.movs.filter((m) => m.tj === F.tj && m.tipo === 'compra' && m.f >= desde && giroDe(m) === giro);
  const con = c.filter((m) => cbDe(m));
  let tasa = base, por = base ? 'publicado' : 'nada';
  if (con.length >= 3) { tasa = Math.round(mediana(con.map((m) => (100 * cbDe(m)) / m.original)) * 10) / 10; por = 'tuyo'; }
  else if (base && c.length >= 5 && !con.length) { tasa = 0; por = 'nunca'; }
  return { tasa, por, base, n: c.length, con: con.length };
}
/* Promociones investigadas que siguen vigentes. */
const promosDe = (F) => ((F.ben && F.ben.promos) || []).filter((p) => !p.hasta || p.hasta >= iso(hoy()));
function promoDe(F, giro) {
  const h = hoy();
  const b = promosDe(F).filter((p) => p.tasa && (p.giro === giro || p.giro === 'todo')).sort((x, y) => y.tasa - x.tasa)[0];
  if (b) return { ...b, txt: b.texto };
  return PROMOS.find((p) => p.giro === giro && p.prods.includes(F.prod) && p.hasta >= iso(h) && p.dias.includes(h.getDay()));
}
// El programa paga hasta un tope al mes (desde julio de 2025): lo que lo pasa no se cuenta como tuyo.
const cbDelMes = (tj, k = mesDe(iso(hoy()))) => {
  const v = sumaCb(E.movs.filter((m) => m.tj === tj && mesDe(m.f) === k)), t = PRODUCTOS[productoDe(tj)].tope;
  return t && k >= '2025-07' ? Math.min(v, t) : v;
};
function cbEntre(desdeMes, hastaMes, tj) {
  const pares = new Set(E.movs.filter((m) => cbDe(m) && mesDe(m.f) >= desdeMes && mesDe(m.f) <= hastaMes && (!tj || m.tj === tj)).map((m) => m.tj + '|' + mesDe(m.f)));
  return Math.round([...pares].reduce((a, p) => a + cbDelMes(...p.split('|')), 0) * 100) / 100;
}

function recomendar(giro, monto) {
  return misTarjetas().filter((F) => F.prod !== 'cuenta').map((F) => {
    const r = tasaReal(F, giro), promo = promoDe(F, giro);
    const tasa = Math.max(r.tasa, promo ? promo.tasa : 0);
    const libre = F.tope ? Math.max(0, F.tope - cbDelMes(F.tj)) : Infinity;
    return { F, ...r, promo: promo && promo.tasa >= r.tasa ? promo : null, tasa: libre > 0 ? tasa : 0, llena: tasa > 0 && libre <= 0,
      gana: monto ? Math.round(Math.min((monto * tasa) / 100, libre) * 100) / 100 : null };
  }).sort((a, b) => (monto ? b.gana - a.gana : 0) || b.tasa - a.tasa);
}
function porque(r, giro) {
  const g = GIROS[giro].n.toLowerCase();
  if (r.llena) return `Ya llegaste al tope de ${fmt(r.F.tope)} de este mes.`;
  if (r.promo) return `${r.promo.txt}.${r.promo.hasta ? ` Vigente hasta el ${fDia(r.promo.hasta)} de ${r.promo.hasta.slice(0, 4)}.` : ''}`;
  if (r.por === 'tuyo') return `Lo comprobé en tus compras: ${r.con} de ${r.n} en ${g} trajeron cashback en el último año.`;
  if (r.por === 'nunca') return `El programa anuncia ${r.base} %, pero ninguna de tus ${r.n} compras en ${g} trajo aviso de cashback.`;
  if (r.por === 'publicado') return r.F.externa ? `Según los porcentajes de tu ${r.F.nombre}.` : `Según los beneficios publicados (${r.F.p.visto}); aún no tengo compras tuyas suficientes para comprobarlo.`;
  const otra = promosDe(r.F).find((p) => p.giro === giro);
  if (otra) return `No da cashback, pero sí: ${otra.texto}.`;
  return `No da cashback en ${g}.`;
}
/* Compras que habrían dado cashback con otra de tus tarjetas */
function cashbackPerdido(desde) {
  const F = misTarjetas().filter((x) => x.prod !== 'cuenta'), tasas = {};
  const t = (f, g) => (tasas[f.tj + g] ??= tasaReal(f, g).tasa);
  let total = 0, n = 0;
  for (const m of E.movs) {
    if (m.f < desde || m.tipo !== 'compra' || cbDe(m) || !esGasto(m)) continue;
    const g = giroDe(m), mejor = Math.max(0, ...F.filter((f) => f.tj !== m.tj).map((f) => t(f, g)));
    const propia = F.find((f) => f.tj === m.tj);
    if (mejor > (propia ? t(propia, g) : 0)) { total += (m.m * mejor) / 100; n++; }
  }
  return { total, n };
}

/* ── El plástico ────────────────────────────────────────────────────────── */
function titular() {
  const n = String((E.usuario && E.usuario.user_metadata && (E.usuario.user_metadata.full_name || E.usuario.user_metadata.name)) || (E.perfil && E.perfil.nombre) || '').trim();
  return n.toUpperCase().slice(0, 26);
}
function plastico(F, { mini = false } = {}) {
  const k = mesDe(iso(hoy()));
  const ben = Object.entries(F.tasas).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, 4);
  const c = !F.externa && cicloTarjeta(F.tj);
  return `<div class="plastico p-${F.color} ${mini ? 'mini' : ''}" data-tj="${esc(F.tj)}">
    <div class="giro3d">
      <div class="cara frente">
        <i class="ondas"></i><i class="brillo"></i>
        <div class="fila-p"><b class="banco">${esc(F.banco)}</b><span class="prod">${esc(F.nombre)}</span></div>
        <div class="fila-p"><svg class="chip-t" viewBox="0 0 44 34"><rect x="1" y="1" width="42" height="32" rx="7"/><path d="M1 12h13v10H1M43 12H30v10h13M14 6v22M30 6v22M14 6q8-6 16 0M14 28q8 6 16 0"/></svg>
          <svg class="aire" viewBox="0 0 24 24"><path d="M7 8.5a7 7 0 0 1 0 7M11 6a12 12 0 0 1 0 12M15 3.5a17 17 0 0 1 0 17"/></svg></div>
        <div class="numero num">${F.externa || !/^\d+$/.test(F.tj) ? '••••  ••••  ••••  ••••' : `••••  ••••  ••••  ${esc(F.tj)}`}</div>
        <div class="fila-p abajo-p"><span>${esc(titular())}</span><span>${esc(F.tipo)}</span></div>
      </div>
      ${mini ? '' : `<div class="cara reverso"><i class="banda"></i>
        <div class="rev-t">${ben.length ? 'Te devuelve' : 'Beneficios'}</div>
        ${ben.length ? `<div class="rev-b">${ben.map(([g, v]) => `<span><b>${v} %</b>${esc(g === 'todo' ? 'en todo' : (GIROS[g] || {}).n || g)}</span>`).join('')}</div>` : `<p>${esc((F.ben && (promosDe(F)[0] || {}).texto) || (F.ben && (F.ben.ventajas || [])[0]) || F.p.nota || 'Sin cashback en compras.')}</p>`}
        <div class="rev-p">${c ? `Corta el ${esc(fDia(c.corte))}` : F.tope ? `Tope de ${fmt(F.tope)} al mes · llevas ${fmt2(cbDelMes(F.tj, k))}` : ''}</div></div>`}
    </div></div>`;
}

/* ── Pantalla «Tarjetas» ────────────────────────────────────────────────── */
function vistaTarjetas() {
  const T = misTarjetas();
  if (!T.length) return `<header class="encabezado"><h1>Tarjetas</h1></header>${vacio('i-tarjeta', 'Aún no hay tarjetas', 'Aparecen solas con el primer aviso de tu banco o de Apple Pay')}`;
  if (!T.some((x) => x.tj === E.tj)) E.tj = T[0].tj;
  const viejas = tarjetasViejas();
  return `<header class="encabezado"><div><h1>Tarjetas</h1><div class="sub">Toca la tarjeta para voltearla</div></div>
      <button class="icono-btn" data-acc="agregarExterna" aria-label="Agregar una tarjeta de otro banco">${ic('i-mas')}</button></header>
    <div class="carrusel" id="carrusel" tabindex="0" aria-label="Tus tarjetas">${T.map((F) => `<button class="lugar ${F.tj === E.tj ? 'on' : ''}" data-acc="tocarTarjeta" data-tj="${esc(F.tj)}" aria-label="${esc(F.corto)}">${plastico(F)}</button>`).join('')}</div>
    <div class="puntos" id="puntos">${T.map((F) => `<i class="${F.tj === E.tj ? 'on' : ''}"></i>`).join('')}</div>
    <button class="asesor-btn" data-acc="asesor"><span class="ic">${ic('i-chispa')}</span><span><b>¿Con cuál pago?</b><small>Dime qué vas a comprar y te digo la que más te devuelve</small></span>${ic('i-der')}</button>
    <div id="panelTj">${panelTarjeta(E.tj)}</div>
    ${viejas.length ? `<details class="viejas"><summary>Tarjetas anteriores (${viejas.length})</summary><div class="tarjeta plana">${viejas.map((t) => { const F = fichaTarjeta(t), ms = E.movs.filter((m) => m.tj === t); return `<button class="fila" data-acc="movsTarjeta" data-tj="${esc(t)}" data-todo="1"><span class="mini-p p-${F.color}"></span><span class="cuerpo"><span class="t1">${esc(F.corto)}</span><span class="t2">último uso: ${esc(fDia(ms[0].f))} ${ms[0].f.slice(0, 4)}</span></span><span class="monto num">${fmt(suma(ms.filter(esGasto)))}</span></button>`; }).join('')}</div></details>` : ''}`;
}

function panelTarjeta(tj) {
  const F = fichaTarjeta(tj);
  const editar = `<button class="btn ancho" data-acc="editarTarjeta" data-tj="${esc(tj)}">${ic('i-ajustes')}Diseño, nombre y beneficios</button>`;
  if (F.externa) return `<div class="tarjeta"><b>${esc(F.nombre)}</b><p class="texto-2 peq" style="margin:6px 0 12px">La agregaste a mano, así que no sumo lo que gastas con ella. Conecta Apple Pay y tus pagos aparecerán solos en su propia tarjeta. El asesor ya la toma en cuenta.</p><button class="btn primario ancho" style="margin-bottom:8px" data-acc="conectarTel">Conectar Apple Pay</button>${editar}</div>`;
  const kHoy = mesDe(iso(hoy())), k = E.tjMes && E.tjMes <= kHoy ? E.tjMes : kHoy;
  const ms = E.movs.filter((m) => m.tj === tj && esGasto(m) && mesDe(m.f) === k);
  const cb = cbDelMes(tj, k), g = suma(ms), pasado = sumaCb(E.movs.filter((m) => m.tj === tj && mesDe(m.f) === k)) > cb, hayCb = E.movs.some((m) => m.tj === tj && cbDe(m)) || F.tope > 0;
  const cats = agrupar(ms, 'cat').slice(0, 5);
  const meses = [5, 4, 3, 2, 1, 0].map((i) => mesMas(kHoy, -i));
  const serie = meses.map((x) => ({ x, v: cbDelMes(tj, x) })), maxCb = Math.max(1, ...serie.map((s) => s.v));
  const anio = cbEntre(kHoy.slice(0, 4) + '-01', kHoy, tj);
  const frac = F.tope ? Math.min(1, cb / F.tope) : 0;
  const perd = cashbackPerdido(iso(sumaDias(hoy(), -90)));
  return `<div class="navmes"><button class="icono-btn" data-acc="tjMes" data-d="-1" aria-label="Mes anterior">${ic('i-izq')}</button><b>${esc(cap(fMes(k)))}</b><button class="icono-btn" data-acc="tjMes" data-d="1" aria-label="Mes siguiente" ${k >= kHoy ? 'disabled style="opacity:.3"' : ''}>${ic('i-der')}</button></div>
    <div class="dos-paneles">
      <button class="tarjeta panel-g" data-acc="movsTarjeta" data-tj="${esc(tj)}"><span class="et">${F.prod === 'cuenta' ? 'Salió de esta cuenta' : 'Gastaste'}</span><span class="cifra-t num" data-cuenta>${fmt(g)}</span><span class="de">${ms.length} ${ms.length === 1 ? 'movimiento' : 'movimientos'} ${ic('i-der')}</span></button>
      ${hayCb ? `<div class="tarjeta panel-g cb"><span class="et">Cashback estimado</span><span class="cifra-t num" data-cuenta>${fmt2(cb)}</span>
        ${F.tope ? `<span class="tope"><i style="width:${(frac * 100).toFixed(1)}%"></i></span><span class="de">${pasado ? `llegaste al tope de ${fmt(F.tope)}` : `de ${fmt(F.tope)} al mes`}</span>` : `<span class="de">${g ? ((100 * cb) / g).toFixed(1) : 0} % de lo gastado</span>`}</div>`
    : `<div class="tarjeta panel-g"><span class="et">Cashback</span><span class="cifra-t">No da</span><span class="de">en esta tarjeta</span></div>`}
    </div>
    ${hayCb ? `<div class="seccion"><h2>Tu cashback</h2><span class="texto-3 peq">${fmt2(anio)} en ${kHoy.slice(0, 4)}</span></div>
    <div class="tarjeta"><div class="barras-cb" role="img" aria-label="Cashback por mes: ${esc(serie.map((s) => `${fMes(s.x)} ${fmt2(s.v)}`).join(', '))}">${serie.map((s) => `<button data-acc="tjMesA" data-k="${s.x}" class="${s.x === k ? 'on' : ''}"><small class="num">${s.v ? fmt(s.v) : '–'}</small><i style="height:${Math.max(3, (s.v / maxCb) * 84).toFixed(0)}px"></i><span>${MESES[+s.x.slice(5) - 1]}</span></button>`).join('')}</div>
      ${perd.n && perd.total >= 1 ? `<p class="texto-2 peq" style="margin:12px 0 0">En 90 días hiciste ${perd.n} ${perd.n === 1 ? 'compra' : 'compras'} con otra tarjeta que te devolvía menos: dejaste ir unos <b>${fmt(perd.total)}</b>.</p>` : ''}
      <p class="texto-3 peq" style="margin:10px 0 0">Es lo que anuncia cada aviso de compra («podría darte hasta…»). Santander lo confirma y lo abona al mes siguiente.</p></div>` : ''}
    ${bloqueBeneficios(F)}
    ${cats.length ? `<div class="seccion"><h2>En qué la usas</h2></div><div class="tarjeta plana">${cats.map((c) => { const C = CATS[c.k] || CATS.otros; const v = c.total; return `<button class="cat-fila" data-acc="movsTarjeta" data-tj="${esc(tj)}" data-cat="${esc(c.k)}" style="--c:${C.c}"><span class="cat-ic chico">${ic('c-' + c.k)}</span><span class="cuerpo"><span class="arriba"><b>${esc(C.n)}</b><span class="monto num">${fmt(v)}</span></span><span class="barrita"><i style="width:${g ? ((100 * v) / g).toFixed(1) : 0}%"></i></span></span></button>`; }).join('')}</div>` : ''}
    ${ms.length ? `<div class="seccion"><h2>Últimos con esta tarjeta</h2><button class="enlace" data-acc="movsTarjeta" data-tj="${esc(tj)}">Ver todos</button></div><div class="tarjeta plana">${ms.slice(0, 5).map(filaMov).join('')}</div>` : `<div class="tarjeta" style="margin-top:12px">${vacio('i-tarjeta', 'Sin movimientos este mes', '')}</div>`}
    <div style="margin-top:14px">${editar}</div>`;
}

function bloqueBeneficios(F) {
  const b = F.ben;
  if (!F.busca) return '';
  if (!b || !b.visto) return b && b.estado === 'sin_datos' ? '' : `<div class="seccion"><h2>Beneficios</h2></div><div class="tarjeta"><p class="texto-2 peq" style="margin:0">${ic('i-chispa')} Estoy buscando qué te da esta tarjeta. Aparecerá aquí solo.</p></div>`;
  const P = promosDe(F), T = Object.entries(b.tasas || {}).sort((x, y) => y[1] - x[1]), f = (b.fuentes || [])[0];
  if (!P.length && !T.length && !(b.ventajas || []).length) return '';
  let sitio = ''; try { sitio = new URL(f.url).hostname.replace(/^www\./, ''); } catch { /* sin fuente */ }
  return `<div class="seccion"><h2>Beneficios</h2>${b.sin_cashback ? '<span class="texto-3 peq">sin cashback publicado</span>' : ''}</div>
    <div class="tarjeta benef">${T.map(([g, v]) => `<div><b>${v} %</b><span>de cashback ${g === 'todo' ? 'en todo' : `en ${esc(((GIROS[g] || {}).n || g).toLowerCase())}`}</span></div>`).join('')}
      ${P.map((p) => `<div>${ic('i-chispa')}<span>${esc(p.texto)}${p.hasta ? `<small>Hasta el ${esc(fDiaLargo(p.hasta))}</small>` : ''}</span></div>`).join('')}
      ${(b.ventajas || []).map((v) => `<div>${ic('i-check')}<span>${esc(v)}</span></div>`).join('')}
      <p class="texto-3 peq">${sitio ? `Comprobado en <a href="${esc(f.url)}" target="_blank" rel="noopener noreferrer">${esc(sitio)}</a> ${esc(haceCuanto(b.visto))}. ` : ''}Se revisa solo cada semana.</p></div>`;
}
/* Pide lo que falte o ya esté viejo. El servidor decide; aquí sólo viaja el nombre del producto. */
async function revisarBeneficios() {
  if (E.demo) return;
  const n = [...new Map(misTarjetas().filter((F) => F.busca).map((F) => [F.busca.join(), { banco: F.busca[0], n: F.busca[1] }])).values()];
  if (!n.length) return;
  try {
    const r = await llamar('beneficios', { prods: n });
    for (let i = 0; r.buscando && i < 8; i++) { // la búsqueda tarda cerca de un minuto; se pinta al llegar
      await new Promise((s) => setTimeout(s, 15000));
      if (document.visibilityState !== 'visible') continue;
      await cargarBeneficios();
      if (E.vista === 'tarjetas' && $('#panelTj') && $('#hoja').hidden) pintarPanel();
      if (!Object.values(E.benef).some((b) => b.estado === 'buscando' || b.estado === 'nuevo')) break;
    }
  } catch { /* se intenta la próxima vez */ }
}
async function cargarBeneficios() {
  const { data } = await sb.from('beneficios').select('prod,tasas,tope,promos,ventajas,sin_cashback,fuentes,estado,visto');
  if (data) E.benef = Object.fromEntries(data.map((b) => [b.prod, b]));
}

/* Al deslizar, sólo cambia el panel: el carrusel no se vuelve a pintar. */
function elegirTarjeta(tj) {
  if (tj === E.tj || !$('#panelTj')) return;
  E.tj = tj;
  document.querySelectorAll('#carrusel .lugar').forEach((b, i) => {
    const on = b.dataset.tj === tj;
    b.classList.toggle('on', on);
    if (!on) b.querySelector('.plastico').classList.remove('volteada');
    const p = $('#puntos').children[i]; if (p) p.classList.toggle('on', on);
  });
  pintarPanel();
}
function pintarPanel() {
  const p = $('#panelTj');
  p.innerHTML = panelTarjeta(E.tj);
  p.classList.remove('cambia'); void p.offsetWidth; p.classList.add('cambia');
  contarCifras(p);
}
function prepararCarrusel() {
  const c = $('#carrusel');
  if (!c) return;
  const on = c.querySelector('.lugar.on');
  if (on) c.scrollLeft = on.offsetLeft - (c.clientWidth - on.offsetWidth) / 2;
  let t;
  c.addEventListener('scroll', () => {
    clearTimeout(t);
    t = setTimeout(() => {
      const medio = c.scrollLeft + c.clientWidth / 2;
      const cerca = [...c.children].sort((a, b) => Math.abs(a.offsetLeft + a.offsetWidth / 2 - medio) - Math.abs(b.offsetLeft + b.offsetWidth / 2 - medio))[0];
      if (cerca) elegirTarjeta(cerca.dataset.tj);
    }, 90);
  }, { passive: true });
}

/* Inicio: tus tarjetas en chico */
function seccionTarjetas() {
  const T = misTarjetas().filter((F) => !F.externa).slice(0, 4);
  if (!T.length) return '';
  const k = mesDe(iso(hoy()));
  return `<div class="seccion"><h2>Tus tarjetas</h2><button class="enlace" data-ir="tarjetas">Ver todo</button></div>
    <div class="minis">${T.map((F) => { const ms = E.movs.filter((m) => m.tj === F.tj && esGasto(m) && mesDe(m.f) === k), cb = cbDelMes(F.tj, k); return `<button data-acc="abrirTarjeta" data-tj="${esc(F.tj)}" aria-label="${esc(F.corto)}">${plastico(F, { mini: true })}<span class="num">${fmt(suma(ms))}</span><small>${cb ? `+${fmt2(cb)} cashback` : 'este mes'}</small></button>`; }).join('')}</div>`;
}

/* ── Editar diseño y beneficios ─────────────────────────────────────────── */
function hojaTarjeta(tj) {
  const F = fichaTarjeta(tj), c = (E.aj.cortes || {})[tj] || {};
  E.edTj = { tj, color: F.color, prod: F.prod };
  const prods = Object.entries(PRODUCTOS).filter(([k, p]) => (F.externa ? p.de !== '' : F.p.santander ? p.santander : !p.santander && p.de !== '') || k === F.prod);
  abrirHoja(`${cabHoja(F.externa ? 'Tarjeta de otro banco' : `Tarjeta ·${tj}`)}
    <div id="edPrevia" class="previa">${plastico(F, { mini: true })}</div>
    <h4>Color</h4><div class="colores">${Object.entries(COLORES).map(([k, n]) => `<button class="p-${k} ${k === F.color ? 'on' : ''}" data-acc="edColor" data-v="${k}" aria-label="${n}"></button>`).join('')}</div>
    <h4>Datos</h4>
    <label class="campo"><span>Nombre</span><input id="edNombre" value="${esc(F.externa ? F.nombre : E.aj.tarjetas[tj] || '')}" placeholder="${esc(F.p.n)}" maxlength="24" autocomplete="off"></label>
    ${F.externa ? `<label class="campo"><span>Banco</span><input id="edBanco" value="${esc(F.banco)}" maxlength="16" autocomplete="off"></label>` : ''}
    <label class="campo"><span>Qué tarjeta es</span><select id="edProd">${prods.map(([k, p]) => `<option value="${k}" ${k === F.prod ? 'selected' : ''}>${esc(p.santander ? p.n : `${p.banco} ${p.n}`)}</option>`).join('')}</select></label>
    ${F.externa ? '' : `<div class="dos"><label class="campo"><span>Día de corte</span><input id="edCorte" inputmode="numeric" value="${esc(c.corte || '')}" placeholder="débito: vacío"></label><label class="campo"><span>Pagas a los … días</span><input id="edPago" inputmode="numeric" value="${esc(c.pago || '')}" placeholder="20"></label></div>`}
    <details ${F.externa ? 'open' : ''}><summary class="texto-2 peq" style="cursor:pointer;padding:6px 2px">Porcentajes de cashback</summary>
      <p class="texto-3 peq">${esc(F.p.nota || '')} Si tu banco los cambió, corrígelos aquí.</p>
      <div class="dos">${[['todo', { n: 'En todo' }], ...Object.entries(GIROS).filter(([k]) => ['restaurantes', 'farmacias', 'super', 'telecom', 'gasolina', 'linea', 'viajes'].includes(k))].map(([k, g]) => `<label class="campo"><span>${esc(g.n)} (%)</span><input data-tasa="${k}" inputmode="decimal" value="${esc(F.tasas[k] || '')}" placeholder="0"></label>`).join('')}</div></details>
    <button class="btn primario ancho" data-acc="guardarTarjeta">Guardar</button>
    ${F.externa ? `<button class="btn ancho peligro" style="margin-top:8px" data-acc="borrarExterna" data-tj="${esc(tj)}">Quitar esta tarjeta</button>` : ''}`);
}
function guardarTarjeta() {
  const { tj, color, prod: antes } = E.edTj, prod = $('#edProd').value;
  const tasas = {};
  document.querySelectorAll('[data-tasa]').forEach((i) => { const v = parseFloat(i.value.replace(',', '.')); if (v > 0 && v <= 30) tasas[i.dataset.tasa] = v; });
  // Si cambiaste de producto se usan los suyos, salvo que también hayas tocado los porcentajes.
  const previas = fichaTarjeta(tj).tasas;
  const tocadas = JSON.stringify(Object.entries(tasas).sort()) !== JSON.stringify(Object.entries(previas).filter(([k]) => document.querySelector(`[data-tasa="${k}"]`)).sort());
  const cfg = { prod, color: prod !== antes && color === PRODUCTOS[antes].color ? PRODUCTOS[prod].color : color };
  if (tocadas) cfg.tasas = tasas;
  else if (prod === antes) { const g = (E.aj.externas || []).find((x) => x.id === tj) || (E.aj.plasticos || {})[tj]; if (g && g.tasas) cfg.tasas = g.tasas; }
  const nombre = $('#edNombre').value.trim();
  const externa = (E.aj.externas || []).find((x) => x.id === tj);
  if (externa) { delete externa.tasas; delete externa.nueva; Object.assign(externa, cfg, { n: nombre || PRODUCTOS[prod].n, banco: $('#edBanco').value.trim().replace(/^Otro banco$/, '') || PRODUCTOS[prod].banco }); }
  else {
    E.aj.plasticos = { ...(E.aj.plasticos || {}), [tj]: cfg };
    if (nombre) E.aj.tarjetas[tj] = nombre; else delete E.aj.tarjetas[tj];
    E.aj.cortes = E.aj.cortes || {};
    const corte = Math.min(28, Math.max(0, parseInt($('#edCorte').value, 10) || 0));
    if (corte) E.aj.cortes[tj] = { corte, pago: Math.min(60, Math.max(1, parseInt($('#edPago').value, 10) || 20)) }; else delete E.aj.cortes[tj];
  }
  guardarAjustes(); cerrarHojaSinGuardar(); repintar(); avisar('Tarjeta guardada');
}

/* ── Asesor ─────────────────────────────────────────────────────────────── */
const GIROS_RAPIDOS = ['restaurantes', 'super', 'farmacias', 'gasolina', 'telecom', 'cine', 'linea', 'viajes'];
function hojaAsesor() {
  E.as = { giro: null, monto: 0 };
  abrirHoja(`${cabHoja('¿Con cuál pago?')}
    <div class="pregunta"><input id="asQ" placeholder="Ej. cena de $800, medicinas, tenis…" maxlength="200" enterkeyhint="send" autocomplete="off" aria-label="Qué vas a comprar"><button data-acc="asPreguntar" aria-label="Preguntar">${ic('i-der')}</button></div>
    <div class="giros">${GIROS_RAPIDOS.map((g) => `<button data-acc="asGiro" data-g="${g}">${ic(GIROS[g].ic)}<span>${esc(GIROS[g].n)}</span></button>`).join('')}</div>
    <div id="asR"><p class="texto-3 peq centro" style="margin:18px 8px">Comparo tus tarjetas con lo que te han devuelto de verdad y con sus beneficios publicados.</p></div>`);
}
/* Primero tus propios comercios («Costco» → súper); luego palabras. */
function giroDeTexto(q) {
  const t = q.toLowerCase().replace(/[^a-záéíóúñü0-9 ]/g, ' ');
  for (const p of t.split(/\s+/).filter((x) => x.length > 3)) {
    const m = E.movs.find((x) => x.tipo === 'compra' && x.cat !== 'otros' && x.g.split(/\s+/).includes(p));
    if (m && giroDe(m) !== 'otros') return giroDe(m);
  }
  const g = Object.entries(GIROS).find(([, x]) => x.q && x.q.test(q));
  return g ? g[0] : null;
}
const montoDeTexto = (q) => { const m = q.match(/\$\s*([\d,]+(?:\.\d+)?)|\b(\d[\d,]*(?:\.\d+)?)\s*(?:pesos|mxn|varos)\b|\bde\s+(\d[\d,]{2,}(?:\.\d+)?)\b/i); return m ? parseFloat((m[1] || m[2] || m[3]).replace(/,/g, '')) || 0 : 0; };

function pintarRespuesta(giro, monto) {
  const R = recomendar(giro, monto), a = R[0];
  const caja = $('#asR');
  if (!caja) return;
  document.querySelectorAll('.giros button').forEach((b) => b.classList.toggle('on', b.dataset.g === giro));
  if (!a) { caja.innerHTML = vacio('i-tarjeta', 'Aún no tengo tarjetas que comparar', ''); return; }
  const hay = a.tasa > 0;
  const resto = R.slice(1).filter((r) => r.F.prod !== 'santander' || r.tasa > 0 || R.length < 4).slice(0, 4);
  caja.innerHTML = `<div class="respuesta"><div class="previa">${plastico(a.F, { mini: true })}</div>
      <div class="veredicto"><small>${esc(GIROS[giro].n)}${monto ? ` · ${fmt(monto)}` : ''}</small>
      <b>${hay ? `Paga con tu ${esc(a.F.nombre)}` : 'Con cualquiera da igual'}</b>
      ${hay ? `<span class="pct">${a.tasa} %${monto ? ` <em>≈ ${fmt2(a.gana)} de regreso</em>` : ' de cashback'}</span>` : ''}
      <p>${esc(hay || a.llena || a.por === 'nunca' ? porque(a, giro) : `Ninguna de tus tarjetas devuelve en ${GIROS[giro].n.toLowerCase()}. Usa la que cierre más tarde para tener más días para pagar.`)}</p></div></div>
    <div id="asIA"></div>
    ${resto.length ? `<h4>Tus otras tarjetas</h4><div class="tarjeta plana comparadas">${resto.map((r) => `<div class="fila"><span class="mini-p p-${r.F.color}"></span><span class="cuerpo"><span class="t1">${esc(r.F.corto)}</span><span class="t2" style="white-space:normal">${esc(r.F.prod === 'santander' ? 'Dime qué tarjeta es para conocer sus beneficios' : porque(r, giro))}</span></span>${r.F.prod === 'santander' ? `<button class="enlace peq" data-acc="editarTarjeta" data-tj="${esc(r.F.tj)}">Decirle</button>` : `<span class="monto num">${r.tasa} %</span>`}</div>`).join('')}</div>` : ''}`;
}
async function preguntarAsesor() {
  const q = $('#asQ').value.trim();
  if (!q) { $('#asQ').focus(); return; }
  $('#asQ').blur();
  const giro = giroDeTexto(q), monto = montoDeTexto(q), turno = (E.asTurno = (E.asTurno || 0) + 1);
  if (giro) pintarRespuesta(giro, monto); else $('#asR').innerHTML = '<div id="asIA"></div>';
  $('#asIA').innerHTML = '<div class="burbuja pensando"><i></i><i></i><i></i></div>';
  let r = { ia: false };
  try {
    // Sólo viajan la pregunta y la tabla de beneficios: ni movimientos, ni gastos, ni números de tarjeta.
    const T = misTarjetas().filter((F) => F.prod !== 'cuenta');
    const nombre = (F) => `${F.p.banco} ${F.p.n}`;
    r = await llamar('asesor', { pregunta: q,
      tarjetas: T.map((F) => `${nombre(F)} (${F.tipo}): ${Object.keys(GIROS).map((g) => [g, tasaReal(F, g).tasa]).filter(([, t]) => t).map(([g, t]) => `${g} ${t}%`).join(', ') || 'sin cashback conocido'}${F.tope ? `; tope ${F.tope} pesos al mes` : ''}`),
      mejor: Object.fromEntries(Object.keys(GIROS).map((g) => { const a = recomendar(g, 0)[0]; return [g, a && a.tasa > 0 ? `${nombre(a.F)}, ${a.tasa}%${a.promo ? ` (${a.promo.txt})` : ''}` : 'ninguna']; })) });
  } catch { /* sin red: basta con lo de la app */ }
  if (turno !== E.asTurno || !$('#asR')) return;
  if (!giro) pintarRespuesta((r.ia && r.giro) || 'otros', monto);
  const c = $('#asIA');
  if (c) c.innerHTML = r.ia ? `<div class="burbuja">${ic('i-chispa')}<p>${esc(r.consejo)}</p></div>` : r.limite ? '<p class="texto-3 peq centro">Ya usaste las preguntas con IA de hoy; la comparación sigue funcionando.</p>' : '';
}

/* ── Acciones ───────────────────────────────────────────────────────────── */
const ACC_TARJETAS = {
  tocarTarjeta: (d, b) => {
    if (d.tj !== E.tj) { b.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' }); return; }
    b.querySelector('.plastico').classList.toggle('volteada');
  },
  abrirTarjeta: (d) => { E.tj = d.tj; E.tjMes = null; ir('tarjetas'); },
  tjMes: (d) => { const h = mesDe(iso(hoy())), k = mesMas(E.tjMes || h, +d.d); E.tjMes = k > h ? h : k; pintarPanel(); },
  tjMesA: (d) => { E.tjMes = d.k; pintarPanel(); },
  movsTarjeta: (d) => { const k = E.tjMes || mesDe(iso(hoy())); Object.assign(E.f, { tj: d.tj, cat: d.cat || null, sub: null, k: null, g: null, q: '', tipo: 'gastos', desde: d.todo ? null : k + '-01', hasta: d.todo ? null : mesMas(k, 1) + '-01', todo: !!d.todo, limite: 120 }); ir('movimientos'); },
  editarTarjeta: (d) => hojaTarjeta(d.tj),
  guardarTarjeta,
  edColor: (d, b) => { E.edTj.color = d.v; b.parentElement.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); const p = document.querySelector('#edPrevia .plastico'); p.className = p.className.replace(/p-\w+/, 'p-' + d.v); },
  agregarExterna: () => { const id = 'x' + Date.now(); E.aj.externas = [...(E.aj.externas || []), { id, n: 'Mi tarjeta', prod: 'otra', banco: 'Otro banco', color: 'mar', nueva: 1 }]; hojaTarjeta(id); alCerrarHoja = () => { const x = E.aj.externas.find((y) => y.id === id); if (x && x.nueva) E.aj.externas = E.aj.externas.filter((y) => y.id !== id); }; },
  borrarExterna: (d) => { const antes = JSON.stringify(E.aj); E.aj.externas = E.aj.externas.filter((x) => x.id !== d.tj); guardarAjustes(); cerrarHojaSinGuardar(); repintar(); avisar('Tarjeta quitada', () => { E.aj = JSON.parse(antes); guardarAjustes(); repintar(); }); },
  asesor: hojaAsesor,
  asGiro: (d) => { E.asTurno = (E.asTurno || 0) + 1; pintarRespuesta(d.g, montoDeTexto($('#asQ').value)); },
  asPreguntar: preguntarAsesor,
};
