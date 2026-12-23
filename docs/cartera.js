/* Mis Finanzas — la cartera: cómo se ven, se ordenan y se personalizan las tarjetas. Se carga antes que app.js. */
'use strict';

/* ── Apariencia ─────────────────────────────────────────────────────────── */
const DISENOS = { liso: 'Liso', ondas: 'Ondas', bruma: 'Bruma', rayos: 'Rayos', lineas: 'Líneas', prisma: 'Prisma', cristal: 'Cristal', relieve: 'Relieve', puntos: 'Puntos', foto: 'Tu foto' };
const ACABADOS = { brillo: ['Brillante', 'La luz sigue tu dedo'], mate: ['Mate', 'Sin reflejos'], metal: ['Metal', 'Cepillado'], holo: ['Holográfico', 'Cambia al moverla'] };
const MUESTRA = { titular: 'Tu nombre', mes: 'Lo gastado este mes', corte: 'Días para el corte', nada: 'Nada' };
const DISENO_DE = { santander: 'ondas', banamex: 'bruma', bbva: 'prisma', nu: 'cristal', hsbc: 'prisma', rappi: 'rayos', amex: 'relieve', plata: 'lineas', klar: 'bruma', stori: 'puntos', mercadopago: 'ondas' };
const esMio = (c) => /^#[0-9a-f]{6}$/i.test(c || '');
/* Con un color claro las letras van oscuras: se mide, no se adivina. */
function esClaro(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.3;
}
const claseColor = (c) => (esMio(c) ? `p-mio${esClaro(c) ? ' clara' : ''}` : `p-${c}${c === 'nieve' || c === 'sol' ? ' clara' : ''}`);
const estiloColor = (c) => (esMio(c) ? `style="--mio:${c}"` : '');
const miniP = (F) => `<span class="mini-p ${claseColor(F.color)}" ${estiloColor(F.color)}></span>`;

/* La foto se queda en el teléfono: nunca sube a tu cuenta. */
const claveFoto = (tj) => `mf_foto_${E.usuario ? E.usuario.id : 'demo'}_${tj}`;
const fotoDe = (tj) => { const f = leer(claveFoto(tj)); return f && /^data:image\/(jpeg|webp|png);base64,[A-Za-z0-9+/=]+$/.test(f) ? f : ''; };
const disenoDe = (F, cfg) => { const d = DISENOS[cfg.dis] ? cfg.dis : DISENO_DE[Object.keys(BANCOS_N).find((k) => BANCOS_N[k] === F.banco)] || 'ondas'; return d === 'foto' && !fotoDe(F.tj) ? 'ondas' : d; };

function datoTarjeta(F) {
  if (F.ver === 'nada') return '';
  if (F.ver === 'mes') return `${fmt(suma(gastos(mesDe(iso(hoy())) + '-01').filter((m) => m.tj === F.tj)))} este mes`;
  if (F.ver === 'corte') { const c = cicloTarjeta(F.tj); return c ? `Corta en ${difDias(hoy(), fecha(c.corte))} días` : ''; }
  return titular();
}
function plastico(F, { mini = false } = {}) {
  const k = mesDe(iso(hoy())), foto = F.dis === 'foto' ? fotoDe(F.tj) : '';
  const ben = Object.entries(F.tasas).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, 4);
  const c = !F.externa && cicloTarjeta(F.tj), num = /^\d+$/.test(F.tj) && !F.externa ? F.tj : '';
  return `<div class="plastico ${claseColor(F.color)} d-${F.dis} a-${F.aca} ${mini ? 'mini' : ''}" ${estiloColor(F.color)} data-tj="${esc(F.tj)}">
    <div class="giro3d">
      <div class="cara frente">
        <i class="trama" ${foto ? `style="background-image:linear-gradient(180deg,rgba(0,0,0,.28),rgba(0,0,0,.05) 45%,rgba(0,0,0,.5)),url(${foto})"` : ''}></i><i class="brillo"></i><i class="filo"></i>
        <div class="fila-p"><b class="banco">${esc(F.banco)}</b><span class="prod">${esc(F.nombre)}</span></div>
        <div class="chip-t"><i><svg viewBox="0 0 42 32"><path d="M0 11h12M0 21h12M42 11H30M42 21H30M12 32V9q0-4 4-4h10q4 0 4 4v14q0 4-4 4h-4v5M21 5V0"/></svg></i><svg class="aire" viewBox="0 0 24 24"><path d="M5 9.5a5 5 0 0 1 0 5M9 7a10 10 0 0 1 0 10M13 4.500a15 15 0 0 1 0 15"/></svg></div>
        <div class="pie-p"><div><span class="numero num"><em>••••</em>${esc(num)}</span><small class="num">${esc(datoTarjeta(F))}</small></div>
          <div class="der"><small>${esc(F.tipo)}</small></div></div>
      </div>
      ${mini ? '' : `<div class="cara reverso"><i class="banda"></i>
        <div class="rev-t">${ben.length ? 'Te devuelve' : 'Beneficios'}</div>
        ${ben.length ? `<div class="rev-b">${ben.map(([g, v]) => `<span><b>${v} %</b>${esc(g === 'todo' ? 'en todo' : (GIROS[g] || {}).n || g)}</span>`).join('')}</div>` : `<p>${esc((F.ben && (promosDe(F)[0] || {}).texto) || (F.ben && (F.ben.ventajas || [])[0]) || F.p.nota || 'Sin cashback en compras.')}</p>`}
        <div class="rev-p">${c ? `Corta el ${esc(fDia(c.corte))}` : F.tope ? `Tope de ${fmt(F.tope)} al mes · llevas ${fmt2(cbDelMes(F.tj, k))}` : ''}</div></div>`}
    </div></div>`;
}

/* ── Pantalla «Tarjetas» ────────────────────────────────────────────────── */
function vistaTarjetas() {
  const T = misTarjetas(), fuera = Object.keys(E.aj.tjFuera || {}).length;
  const nC = creditos().length, seg = `<div class="seg seg-tj">${[['', 'Tarjetas'], ['1', `Créditos${nC ? ` · ${nC}` : ''}`]].map(([v, n]) => `<button class="${(E.verCr ? '1' : '') === v ? 'on' : ''}" aria-pressed="${(E.verCr ? '1' : '') === v}" data-acc="verCreditos" data-v="${v}">${n}</button>`).join('')}</div>`;
  if (E.verCr) return `<header class="encabezado"><h1>Créditos</h1></header>${seg}${vistaCreditos()}`;
  if (!T.length) return `<header class="encabezado"><h1>Tarjetas</h1></header>${seg}${vacio('i-tarjeta', 'Aún no hay tarjetas', 'Aparecen solas con el primer aviso de tu banco o de tu teléfono')}<button class="btn ancho" data-acc="agregarExterna">${ic('i-mas')}Agregar una a mano</button>${fuera ? '<button class="btn ancho liso" data-acc="organizar">Ver las que quité</button>' : ''}`;
  if (E.ordenar) return vistaOrdenar(T);
  if (!T.some((x) => x.tj === E.tj)) E.tj = T[0].tj;
  const viejas = tarjetasViejas();
  return `<header class="encabezado"><div><h1>Tarjetas</h1><div class="sub">Mantén apretada una para moverla o quitarla</div></div></header>${seg}
    <div class="carrusel" id="carrusel" tabindex="0" aria-label="Tus tarjetas">${T.map((F, i) => `<button class="lugar ${F.tj === E.tj ? 'on' : ''}" style="--i:${Math.min(i, 5)}" data-acc="tocarTarjeta" data-tj="${esc(F.tj)}" aria-label="${esc(F.corto)}: voltear">${plastico(F)}</button>`).join('')}
      <button class="lugar nueva-t" data-acc="agregarExterna" aria-label="Agregar una tarjeta a mano">${ic('i-mas')}<span>Agregar</span></button></div>
    <div class="puntos" id="puntos">${T.map((F) => `<i class="${F.tj === E.tj ? 'on' : ''}"></i>`).join('')}</div>
    <div class="acc-tj">${[['editarTarjeta', 'i-paleta', 'Personalizar'], ['voltearTj', 'i-voltear', 'Beneficios'], ['cobrarTj', 'i-chispa', 'Usarla en'], ['ordenarTj', 'i-orden', 'Ordenar']].map(([a, i, n]) => `<button data-acc="${a}"><span>${ic(i)}</span>${n}</button>`).join('')}</div>
    <div id="panelTj">${panelTarjeta(E.tj)}</div>
    ${viejas.length ? `<details class="viejas"><summary>Tarjetas anteriores (${viejas.length})</summary><div class="tarjeta plana">${viejas.map((t) => { const F = fichaTarjeta(t), ms = E.movs.filter((m) => m.tj === t); return `<button class="fila" data-acc="movsTarjeta" data-tj="${esc(t)}" data-todo="1">${miniP(F)}<span class="cuerpo"><span class="t1">${esc(F.corto)}</span><span class="t2">último uso: ${esc(fDia(ms[0].f))} ${ms[0].f.slice(0, 4)}</span></span><span class="monto num">${fmt(suma(ms.filter(esGasto)))}</span></button>`; }).join('')}</div></details>` : ''}`;
}

/* ── Conectada con lo demás: corte, límite, cargos fijos, meses y asesor ── */
function bloqueCorte(F) {
  if (F.prod === 'cuenta' || /débito/i.test(F.tipo) || F.externa) return '';
  const c = cicloTarjeta(F.tj), lim = +(E.aj.limites || {})[F.tj] || 0;
  if (!c) return `<button class="tarjeta dato corte-falta" data-acc="editarTarjeta" data-tj="${esc(F.tj)}" data-t="datos"><span class="cat-ic" style="--c:var(--dato)">${ic('i-calendario')}</span><span><b>¿Qué día corta?</b><small>Te digo cuándo comprar para tener más días y cuánto vas a pagar</small></span>${ic('i-der')}</button>`;
  const fin = fecha(c.corte), ini = new Date(fin.getFullYear(), fin.getMonth() - 1, fin.getDate()), faltan = difDias(hoy(), fin), pc = Math.min(100, Math.max(2, (difDias(ini, hoy()) / difDias(ini, fin)) * 100));
  const debe = c.enCurso + (c.pagoPasado ? 0 : c.aPagar), uso = lim ? Math.round((100 * debe) / lim) : 0, tras = sumaDias(sumaDias(fin, 0), +((E.aj.cortes[F.tj] || {}).pago) || 20);
  return `<div class="tarjeta corte"><div class="corte-a"><div><small>En este corte</small><b class="num" data-cuenta>${fmt(c.enCurso)}</b></div><div><small>${c.aPagar > 0 && !c.pagoPasado ? `Paga antes del ${esc(fDia(c.fechaPago))}` : 'Lo pagarás el'}</small><b class="num">${c.aPagar > 0 && !c.pagoPasado ? fmt(c.aPagar) : esc(fDia(iso(tras)))}</b></div></div>
    <div class="linea-c"><i style="width:${pc.toFixed(1)}%"></i><em style="left:${pc.toFixed(1)}%"></em></div>
    <div class="corte-p"><span>${esc(fDia(iso(ini)))}</span><span>${faltan ? `corta en ${faltan} ${faltan === 1 ? 'día' : 'días'}` : 'corta hoy'}</span><span>${esc(fDia(c.corte))}</span></div>
    ${lim ? `<div class="limite"><span class="tope"><i style="width:${Math.min(100, uso)}%;${uso > 80 ? 'background:var(--critico)' : uso > 50 ? 'background:var(--aviso)' : ''}"></i></span><span class="texto-2 peq">Usas ${uso} % de tu línea; te quedan unos ${fmt(Math.max(0, lim - debe))}, según lo que está anotado aquí</span></div>` : ''}
    ${faltan <= 5 ? `<p class="texto-2 peq" style="margin:10px 0 0">Si puedes esperar al ${esc(fDia(iso(sumaDias(fin, 1))))}, esa compra se paga un mes después.</p>` : ''}</div>`;
}
/* En qué giros ésta es la que más devuelve de todas las tuyas. */
const mejorEn = (F) => Object.keys(GIROS).filter((g) => { const a = recomendar(g, 0)[0]; return a && a.tasa > 0 && a.F.tj === F.tj; }).map((g) => ({ g, tasa: recomendar(g, 0)[0].tasa })).sort((a, b) => b.tasa - a.tasa);
function bloqueUsala(F) {
  const M = mejorEn(F).slice(0, 4);
  if (!M.length) return '';
  return `<div class="seccion" id="usala"><h2>Úsala para</h2><span class="texto-3 peq">la que más te devuelve</span></div><div class="usala">${M.map((x) => `<button data-acc="usarEn" data-g="${x.g}"><span class="cat-ic chico">${ic(GIROS[x.g].ic)}</span><b>${esc(GIROS[x.g].n)}</b><small>${x.tasa} %</small></button>`).join('')}</div>`;
}
function bloqueCargos(F) {
  const R = recurrentes().filter((r) => r.g && (E.movs.find((m) => m.g === r.g) || {}).tj === F.tj), M = planesMsi().filter((p) => p.tj === F.tj);
  if (!R.length && !M.length) return '';
  const alMes = suma(R.map((r) => ({ m: r.monto }))) + suma(M.map((p) => ({ m: p.cuota })));
  return `<div class="seccion"><h2>Se cobra aquí cada mes</h2><span class="monto num">${fmt(alMes)}</span></div><div class="tarjeta plana">
    ${R.map((r) => `<button class="fila" data-acc="hojaCargo" data-g="${esc(r.g)}"><span class="cat-ic" style="--c:${(CATS[r.cat] || CATS.otros).c}">${ic('c-' + r.cat)}</span><span class="cuerpo"><span class="t1">${esc(r.nombre)}</span><span class="t2">Cerca del día ${r.dia}${r.ya ? ' · ya llegó este mes' : ''}</span></span><span class="monto num">${fmt(r.monto)}</span></button>`).join('')}
    ${M.map((p) => `<button class="fila" data-acc="detalle" data-id="${esc(p.id)}"><span class="cat-ic" style="--c:${(CATS[p.cat] || CATS.otros).c}">${ic('c-' + p.cat)}</span><span class="cuerpo"><span class="t1">${esc(p.nombre)}</span><span class="t2">Van ${p.van} de ${p.n} pagos · faltan ${fmt(p.falta)}</span></span><span class="monto num">${fmt(p.cuota)}</span></button>`).join('')}</div>
    <p class="texto-3 peq" style="margin:8px 4px 0">Si cambias o cancelas esta tarjeta, éstos son los cargos que hay que mover.</p>`;
}

/* ── El carrusel: cada tarjeta gira según qué tan lejos está del centro ─── */
function prepararCarrusel() {
  const c = $('#carrusel');
  if (!c) return;
  const on = c.querySelector('.lugar.on');
  if (on) c.scrollLeft = on.offsetLeft - (c.clientWidth - on.offsetWidth) / 2;
  let t, cuadro = 0;
  const L = [...c.children], fijo = quieto();
  const acomodar = () => {
    cuadro = 0;
    const medio = c.scrollLeft + c.clientWidth / 2;
    if (!fijo) for (const x of L) x.style.setProperty('--d', Math.max(-1.4, Math.min(1.4, (x.offsetLeft + x.offsetWidth / 2 - medio) / x.offsetWidth)).toFixed(3));
    return medio;
  };
  acomodar();
  c.addEventListener('scroll', () => {
    if (!cuadro) cuadro = requestAnimationFrame(acomodar);
    clearTimeout(t);
    t = setTimeout(() => {
      const medio = c.scrollLeft + c.clientWidth / 2;
      const cerca = L.filter((x) => x.dataset.tj).sort((a, b) => Math.abs(a.offsetLeft + a.offsetWidth / 2 - medio) - Math.abs(b.offsetLeft + b.offsetWidth / 2 - medio))[0];
      if (cerca) elegirTarjeta(cerca.dataset.tj);
    }, 80);
  }, { passive: true });
}

/* ── Mantener apretada: tiemblan, se mueven y se quitan, como los íconos ── */
const vibrar = (n) => { try { if (navigator.vibrate) navigator.vibrate(n); } catch { /* no todos vibran */ } };
function entrarOrden() {
  E.ordenar = true; vibrar(18); cerrarHojaSinGuardar();
  if (E.vista === 'tarjetas') repintar(); else ir('tarjetas');
}
function vistaOrdenar(T) {
  const fuera = Object.keys(E.aj.tjFuera || {}).map(fichaTarjeta);
  return `<header class="encabezado"><div><h1>Ordenar</h1><div class="sub">Arrastra para mover. Toca para personalizar</div></div><button class="btn primario chico" data-acc="salirOrden">Listo</button></header>
    <div class="ordenar" id="ordenar">${T.map((F, i) => `<div class="pieza" data-tj="${esc(F.tj)}" style="--i:${i % 3}"><button class="agarre" data-acc="editarTarjeta" data-tj="${esc(F.tj)}" aria-label="${esc(F.corto)}: tocar para personalizar, flechas para mover">${plastico(F, { mini: true })}<b>${esc(F.corto)}</b></button>
      <button class="menos" data-acc="${F.externa ? 'borrarExterna' : 'quitarTarjeta'}" data-tj="${esc(F.tj)}" aria-label="Quitar ${esc(F.corto)}"><i></i></button></div>`).join('')}
      <button class="pieza nueva-t" data-acc="agregarExterna">${ic('i-mas')}<span>Agregar</span></button></div>
    ${fuera.length ? `<div class="seccion"><h2>Quitadas</h2></div><div class="tarjeta plana">${fuera.map((F) => `<div class="fila">${miniP(F)}<span class="cuerpo"><span class="t1">${esc(F.corto)}</span><span class="t2">${tjFuera(F.tj) === 2 ? 'Sus gastos no se cuentan' : 'Sus gastos sí se cuentan'}</span></span><button class="btn chico" data-acc="ponerTarjeta" data-tj="${esc(F.tj)}">Poner</button></div>`).join('')}</div>` : ''}`;
}
function guardarOrden() {
  const c = $('#ordenar'); if (!c) return;
  E.aj.ordenTj = [...c.querySelectorAll('.pieza[data-tj]')].map((x) => x.dataset.tj);
  guardarAjustes();
}
/* Mueve los demás alrededor de la que llevas en el dedo: a ella no se le toca, para no soltarla. */
function acomodarPieza(p, antes) {
  const P = [...$('#ordenar').querySelectorAll('.pieza')], de = P.map((x) => x.getBoundingClientRect());
  const i = P.indexOf(p), j = antes ? P.indexOf(antes) : P.length - 1;
  if (j > i) P.slice(i + 1, j).forEach((x) => p.before(x)); else P.slice(j, i).reverse().forEach((x) => p.after(x));
  if (quieto()) return;
  P.forEach((x, i) => { if (x === p && x.classList.contains('lleva')) return; const a = x.getBoundingClientRect(), dx = de[i].left - a.left, dy = de[i].top - a.top; if (dx || dy) x.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2,.8,.2,1)' }); });
}
(() => {
  let T = null, x0 = 0, y0 = 0, ap = null, comer = 0, S = null;
  const suelta = () => { clearTimeout(T); T = null; if (ap) ap.classList.remove('aprieta'); ap = null; };
  document.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    const p = e.target.closest('#ordenar .pieza[data-tj]');
    if (p) { if (!e.target.closest('.menos')) S = { p, id: e.pointerId, x: e.clientX, y: e.clientY, va: false }; return; }
    const l = e.target.closest('.carrusel .lugar[data-tj], .minis > button[data-tj]');
    if (!l || E.ordenar) return;
    x0 = e.clientX; y0 = e.clientY; ap = l; l.classList.add('aprieta');
    T = setTimeout(() => { comer = Date.now(); suelta(); entrarOrden(); }, 480);
  });
  document.addEventListener('pointermove', (e) => {
    if (T && Math.hypot(e.clientX - x0, e.clientY - y0) > 9) suelta();
    if (!S || e.pointerId !== S.id) return;
    if (!S.va) {
      if (Math.hypot(e.clientX - S.x, e.clientY - S.y) < 7) return;
      const r = S.p.getBoundingClientRect(), s = S.p.cloneNode(true);
      // La que viaja es una copia sobre todo lo demás; la original marca el hueco.
      Object.assign(s.style, { position: 'fixed', left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, margin: 0 });
      s.classList.add('vuela'); s.removeAttribute('data-tj'); document.body.append(s);
      S.va = true; S.s = s; S.r = r; S.p.classList.add('lleva'); vibrar(10);
    }
    S.s.style.transform = `translate(${e.clientX - S.x}px,${e.clientY - S.y}px) scale(1.07) rotate(${Math.max(-5, Math.min(5, (e.clientX - S.x) / 28))}deg)`;
    if (e.clientY < 90) scrollBy(0, -9); else if (e.clientY > innerHeight - 110) scrollBy(0, 9);
    const otra = [...document.querySelectorAll('#ordenar .pieza[data-tj]')].find((x) => { if (x === S.p) return false; const r = x.getBoundingClientRect(); return e.clientX > r.left + r.width * 0.2 && e.clientX < r.right - r.width * 0.2 && e.clientY > r.top + r.height * 0.15 && e.clientY < r.bottom - r.height * 0.15; });
    if (otra && Date.now() - (S.t || 0) > 200) {
      S.t = Date.now();
      const despues = S.p.compareDocumentPosition(otra) & Node.DOCUMENT_POSITION_FOLLOWING;
      acomodarPieza(S.p, despues ? otra.nextElementSibling : otra); vibrar(6);
    }
  });
  const fin = (e) => {
    suelta();
    if (!S || e.pointerId !== S.id) return;
    const { p, s, va } = S; S = null;
    if (!va) return;
    comer = Date.now(); guardarOrden();
    const a = p.getBoundingClientRect(), b = s.getBoundingClientRect(), ya = () => { s.remove(); p.classList.remove('lleva'); };
    if (quieto()) return ya();
    s.animate([{ transform: s.style.transform }, { transform: `translate(${a.left - parseFloat(s.style.left)}px,${a.top - parseFloat(s.style.top)}px)` }], { duration: b.width ? 220 : 0, easing: 'cubic-bezier(.2,.9,.3,1.15)', fill: 'forwards' });
    setTimeout(ya, 225);
  };
  document.addEventListener('pointerup', fin); document.addEventListener('pointercancel', fin);
  // Lo que se arrastró o se mantuvo apretado no cuenta también como toque.
  document.addEventListener('click', (e) => { if (Date.now() - comer < 400) { e.stopPropagation(); e.preventDefault(); } }, true);
  document.addEventListener('contextmenu', (e) => { if (e.target.closest('.lugar, .minis > button, .pieza')) e.preventDefault(); });
  document.addEventListener('touchmove', (e) => { if (S && S.va) e.preventDefault(); }, { passive: false });
  document.addEventListener('keydown', (e) => {
    const p = e.target.closest && e.target.closest('#ordenar .pieza[data-tj]');
    if (!p || !/^Arrow/.test(e.key)) { if (e.key === 'Escape' && E.ordenar && $('#hoja').hidden) ACC.salirOrden(); return; }
    e.preventDefault();
    const L = [...document.querySelectorAll('#ordenar .pieza[data-tj]')], i = L.indexOf(p), j = i + ({ ArrowLeft: -1, ArrowUp: -2, ArrowRight: 1, ArrowDown: 2 }[e.key]);
    if (j < 0 || j >= L.length) return;
    acomodarPieza(p, j > i ? L[j].nextElementSibling : L[j]); guardarOrden(); p.querySelector('.agarre').focus();
  });
})();

/* ── Estudio: la tarjeta arriba, todo lo demás a un toque ───────────────── */
const cfgDe = (tj) => (E.aj.externas || []).find((x) => x.id === tj) || crea(crea(E.aj, 'plasticos', {}), tj, {});
const PESTANAS = [['color', 'Color'], ['dis', 'Diseño'], ['aca', 'Acabado'], ['ver', 'Muestra'], ['datos', 'Datos']];
function hojaTarjeta(tj, t = 'color') {
  const F = fichaTarjeta(tj);
  E.edTj = { tj, t, prod: F.prod, antes: JSON.stringify(E.aj) };
  abrirHoja(`${cabHoja(F.corto)}<div id="edPrevia" class="previa grande-t">${plastico(F)}</div>
    <div class="seg" role="group" aria-label="Qué cambiar">${PESTANAS.map(([k, n]) => `<button class="${k === t ? 'on' : ''}" data-acc="edPest" data-v="${k}">${n}</button>`).join('')}</div>
    <div id="edPanel"></div>`, () => { const e = E.edTj; E.edTj = null; if (e && JSON.stringify(E.aj) !== e.antes) guardarAjustes(); repintar(); });
  pintarPest();
}
function pintarPest() {
  const { tj, t } = E.edTj, F = fichaTarjeta(tj), muestra = (o) => plastico({ ...F, ...o }, { mini: true });
  document.querySelectorAll('#hoja .seg [data-acc="edPest"]').forEach((b) => b.classList.toggle('on', b.dataset.v === t));
  const p = $('#edPanel');
  if (t === 'color') p.innerHTML = `<div class="colores">${Object.entries(COLORES).map(([k, n]) => `<button class="${claseColor(k)} ${k === F.color ? 'on' : ''}" data-acc="edPon" data-k="color" data-v="${k}" aria-label="${n}" aria-pressed="${k === F.color}"></button>`).join('')}
      <button class="libre ${esMio(F.color) ? 'on' : ''}" data-acc="edMio" aria-label="Mezclar tu color" aria-pressed="${esMio(F.color)}">${ic('i-mas')}</button></div>
      ${esMio(F.color) ? mezclador(F.color) : ''}
      <button class="btn ancho" style="margin-top:16px" data-acc="edAzar">${ic('i-chispa')}Sorpréndeme</button>`;
  else if (t === 'dis') p.innerHTML = `<div class="muestrario">${Object.entries(DISENOS).map(([k, n]) => (k === 'foto' ? `<label class="${F.dis === 'foto' ? 'on' : ''}">${fotoDe(tj) ? muestra({ dis: 'foto' }) : `<span class="pon-foto">${ic('i-mas')}</span>`}<span>${n}</span><input type="file" id="edFoto" accept="image/*" hidden></label>` : `<button class="${k === F.dis ? 'on' : ''}" data-acc="edPon" data-k="dis" data-v="${k}">${muestra({ dis: k })}<span>${n}</span></button>`)).join('')}</div><p class="texto-3 peq centro">Tu foto se queda en este teléfono.</p>`;
  else if (t === 'aca') p.innerHTML = `<div class="muestrario dos-c">${Object.entries(ACABADOS).map(([k, [n, s]]) => `<button class="${k === F.aca ? 'on' : ''}" data-acc="edPon" data-k="aca" data-v="${k}">${muestra({ aca: k })}<span>${n}</span><small>${s}</small></button>`).join('')}</div>`;
  else if (t === 'ver') p.innerHTML = `<div class="tarjeta plana lisa">${Object.entries(MUESTRA).map(([k, n]) => `<button class="fila" data-acc="edPon" data-k="ver" data-v="${k}" aria-pressed="${k === F.ver}"><span class="cuerpo"><span class="t1">${n}</span></span>${k === F.ver ? ic('i-check', 'class="marca"') : ''}</button>`).join('')}</div>${cicloTarjeta(tj) || F.externa ? '' : '<p class="texto-3 peq">Para ver los días del corte, pon primero tu día de corte en «Datos».</p>'}`;
  else p.innerHTML = datosTarjeta(F);
}
function repintarPrevia(salto = true) {
  const F = fichaTarjeta(E.edTj.tj), c = $('#edPrevia');
  if (!c) return;
  c.innerHTML = plastico(F);
  if (salto && !quieto()) c.firstElementChild.animate([{ transform: 'scale(.96) rotate(-1deg)' }, { transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.3,1.5,.5,1)' });
}
function datosTarjeta(F) {
  const tj = F.tj, c = (E.aj.cortes || {})[tj] || {};
  const prods = Object.entries(PRODUCTOS).filter(([k, p]) => (F.externa ? p.de !== '' : F.p.santander ? p.santander : !p.santander && p.de !== '') || k === F.prod);
  return `<label class="campo"><span>Nombre</span><input id="edNombre" value="${esc(F.externa ? F.nombre : E.aj.tarjetas[tj] || '')}" placeholder="${esc(F.p.n)}" maxlength="24" autocomplete="off"></label>
    ${F.externa ? `<label class="campo"><span>Banco</span><input id="edBanco" value="${esc(F.banco)}" maxlength="16" autocomplete="off"></label>` : ''}
    <label class="campo"><span>Qué tarjeta es</span><select id="edProd">${prods.map(([k, p]) => `<option value="${k}" ${k === F.prod ? 'selected' : ''}>${esc(p.santander ? p.n : `${p.banco} ${p.n}`)}</option>`).join('')}</select></label>
    ${F.externa ? '' : `<div class="dos"><label class="campo"><span>Día de corte</span><input id="edCorte" inputmode="numeric" value="${esc(c.corte || '')}" placeholder="débito: vacío"></label><label class="campo"><span>Pagas a los … días</span><input id="edPago" inputmode="numeric" value="${esc(c.pago || '')}" placeholder="20"></label></div>
    <label class="campo"><span>Límite de crédito (opcional)</span><input id="edLim" inputmode="decimal" value="${esc((E.aj.limites || {})[tj] || '')}" placeholder="$0" autocomplete="off"></label>`}
    <details ${F.externa ? 'open' : ''}><summary class="texto-2 peq" style="cursor:pointer;padding:6px 2px">Porcentajes de cashback</summary>
      <p class="texto-3 peq">${esc(F.p.nota || '')} Si tu banco los cambió, corrígelos aquí.</p>
      <div class="dos">${[['todo', { n: 'En todo' }], ...Object.entries(GIROS).filter(([k]) => ['restaurantes', 'farmacias', 'super', 'telecom', 'gasolina', 'linea', 'viajes'].includes(k))].map(([k, g]) => `<label class="campo"><span>${esc(g.n)} (%)</span><input data-tasa="${k}" inputmode="decimal" value="${esc(F.tasas[k] || '')}" placeholder="0"></label>`).join('')}</div></details>
    <button class="btn primario ancho" data-acc="guardarTarjeta">Guardar</button>
    <button class="btn ancho liso peligro" data-acc="${F.externa ? 'borrarExterna' : 'quitarTarjeta'}" data-tj="${esc(tj)}">Quitar esta tarjeta</button>`;
}
function guardarTarjeta() {
  const { tj, prod: antes } = E.edTj, prod = $('#edProd').value, cfg = cfgDe(tj), tasas = {};
  document.querySelectorAll('[data-tasa]').forEach((i) => { const v = parseFloat(i.value.replace(',', '.')); if (v > 0 && v <= 30) tasas[i.dataset.tasa] = v; });
  // Si cambiaste de producto se usan los suyos, salvo que también hayas tocado los porcentajes.
  const previas = fichaTarjeta(tj).tasas, orden = (o) => JSON.stringify(Object.entries(o).sort());
  const tocadas = orden(tasas) !== orden(Object.fromEntries(Object.entries(previas).filter(([k]) => document.querySelector(`[data-tasa="${k}"]`))));
  if (tocadas) cfg.tasas = tasas; else if (prod !== antes) delete cfg.tasas;
  if (prod !== antes && cfg.color === PRODUCTOS[antes].color) delete cfg.color;
  cfg.prod = prod;
  const nombre = $('#edNombre').value.trim();
  if ($('#edBanco')) { delete cfg.nueva; Object.assign(cfg, { n: nombre || PRODUCTOS[prod].n, banco: $('#edBanco').value.trim().replace(/^Otro banco$/, '') || PRODUCTOS[prod].banco }); }
  else {
    if (nombre) E.aj.tarjetas[tj] = nombre; else delete E.aj.tarjetas[tj];
    const corte = Math.min(28, Math.max(0, parseInt($('#edCorte').value, 10) || 0)), lim = numero($('#edLim').value);
    crea(E.aj, 'cortes', {}); crea(E.aj, 'limites', {});
    if (corte) E.aj.cortes[tj] = { corte, pago: Math.min(60, Math.max(1, parseInt($('#edPago').value, 10) || 20)) }; else delete E.aj.cortes[tj];
    if (lim > 0) E.aj.limites[tj] = lim; else delete E.aj.limites[tj];
  }
  guardarAjustes(); cerrarHojaSinGuardar(); repintar(); avisar('Tarjeta guardada');
}
/* La foto se recorta al tamaño de una tarjeta y se guarda chica. */
async function ponerFoto(archivo) {
  try {
    const img = await aImagen(archivo);
    const c = document.createElement('canvas'), k = Math.max(640 / img.naturalWidth, 404 / img.naturalHeight);
    c.width = 640; c.height = 404;
    c.getContext('2d').drawImage(img, (640 - img.naturalWidth * k) / 2, (404 - img.naturalHeight * k) / 2, img.naturalWidth * k, img.naturalHeight * k);
    localStorage.setItem(claveFoto(E.edTj.tj), c.toDataURL('image/jpeg', 0.72));
    cfgDe(E.edTj.tj).dis = 'foto'; repintarPrevia(); pintarPest();
  } catch { avisar('No se pudo usar esa imagen. Prueba con otra.'); }
}
/* Reguladores propios: el selector del iPhone se cerraba al mover un control. Aquí sólo cambia la tarjeta de arriba. */
const aHex = (h, s, l) => { const a = (s / 100) * Math.min(l / 100, 1 - l / 100), f = (n) => { const k = (n + h / 30) % 12; return Math.round(255 * (l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0'); }; return `#${f(0)}${f(8)}${f(4)}`; };
function aHsl(c) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255), M = Math.max(r, g, b), m = Math.min(r, g, b), d = M - m, l = (M + m) / 2;
  const h = !d ? 0 : M === r ? ((g - b) / d + 6) % 6 : M === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [Math.round(h * 60), Math.round(d ? (100 * d) / (1 - Math.abs(2 * l - 1)) : 0), Math.round(l * 100)];
}
function mezclador(color) {
  const v = E.edTj.hsl && aHex(...E.edTj.hsl) === color ? E.edTj.hsl : (E.edTj.hsl = aHsl(color));
  return `<div class="mezcla" id="mezcla" style="--h:${v[0]};--s:${v[1]}%;--l:${v[2]}%">${[['Color', 0, 359, 'h'], ['Intensidad', 0, 100, 's'], ['Claridad', 8, 92, 'l']].map(([n, a, b, k], i) => `<label><span>${n}</span><input type="range" class="r-${k}" data-hsl="${i}" min="${a}" max="${b}" value="${v[i]}"></label>`).join('')}</div>`;
}
document.addEventListener('input', (e) => {
  const i = e.target.dataset && e.target.dataset.hsl;
  if (i == null || !E.edTj) return;
  const v = E.edTj.hsl; v[+i] = +e.target.value;
  $('#mezcla').style.cssText = `--h:${v[0]};--s:${v[1]}%;--l:${v[2]}%`;
  cfgDe(E.edTj.tj).color = aHex(...v); repintarPrevia(false);
});
document.addEventListener('change', (e) => {
  if (e.target.id === 'edFoto' && e.target.files[0]) ponerFoto(e.target.files[0]);
});

const alAzar = (L) => L[Math.floor(Math.random() * L.length)];
const ACC_CARTERA = {
  editarTarjeta: (d) => hojaTarjeta(d.tj || E.tj, d.t),
  guardarTarjeta,
  edPest: (d) => { E.edTj.t = d.v; pintarPest(); },
  edPon: (d) => { cfgDe(E.edTj.tj)[d.k] = d.v; vibrar(8); repintarPrevia(); pintarPest(); },
  edMio: () => { const F = fichaTarjeta(E.edTj.tj); if (!esMio(F.color)) cfgDe(E.edTj.tj).color = aHex(...(E.edTj.hsl || [258, 85, 55])); vibrar(8); repintarPrevia(); pintarPest(); },
  edAzar: () => { Object.assign(cfgDe(E.edTj.tj), { color: alAzar(Object.keys(COLORES)), dis: alAzar(Object.keys(DISENOS).filter((k) => k !== 'foto')), aca: alAzar(Object.keys(ACABADOS)) }); vibrar(12); repintarPrevia(); pintarPest(); },
  voltearTj: () => { const p = document.querySelector('#carrusel .lugar.on .plastico'); if (p) p.classList.toggle('volteada'); },
  ordenarTj: entrarOrden,
  salirOrden: () => { guardarOrden(); E.ordenar = false; repintar(); },
  usarEn: (d) => { hojaAsesor(); ACC.asGiro(d); },
  cobrarTj: () => { const u = $('#usala'); if (u) u.scrollIntoView({ behavior: quieto() ? 'auto' : 'smooth', block: 'center' }); else hojaAsesor(); },
};
