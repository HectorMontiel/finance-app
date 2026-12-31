/* Mis Finanzas — la gasolina más barata cerca de ti. El precio lo publica la Comisión Nacional de Energía; tu lugar exacto
   no sale del teléfono: sólo se pide el cuadro de ~11 km donde estás. Se carga antes que app.js. */
'use strict';

const celdaGas = (lat, lon) => Math.floor((lat + 90) * 10) * 10000 + Math.floor((lon + 180) * 10);
const celdasCerca = (lat, lon) => [-1, 0, 1].flatMap((a) => [-1, 0, 1].map((b) => celdaGas(lat, lon) + a * 10000 + b));
function distKm(a, b, c, d) { const r = Math.PI / 180, x = (d - b) * r * Math.cos(((a + c) / 2) * r), y = (c - a) * r; return Math.sqrt(x * x + y * y) * 6371; }
/* Qué conviene de verdad: el litro barato menos la gasolina que gastas en ir. Se compara con lo normal de tu zona. */
function opcionesGas(L, lat, lon, tipo, litros, rinde = 11, tope = 8) {
  const T = L.filter((x) => +x[tipo] > 0).map((x) => ({ id: x.id, n: x.n, lat: +x.lat, lon: +x.lon, precio: +x[tipo], km: distKm(lat, lon, +x.lat, +x.lon) * 1.3 })).sort((a, b) => a.km - b.km);
  const med = (v) => { const s = [...v].sort((a, b) => a - b), i = s.length >> 1; return s.length ? (s.length % 2 ? s[i] : (s[i - 1] + s[i]) / 2) : 0; };
  const cerca = T.filter((x) => x.km <= tope), zona = med(cerca.map((x) => x.precio));
  // Un precio muy por debajo de su zona casi siempre es uno viejo que nadie actualizó.
  const buenas = cerca.filter((x) => x.precio >= zona * 0.85), normal = med(buenas.slice(0, 8).map((x) => x.precio));
  const lista = buenas.map((x) => ({ ...x, ahorro: (normal - x.precio) * litros - (2 * x.km * x.precio) / rinde })).sort((a, b) => b.ahorro - a.ahorro);
  return { normal, lista, n: buenas.length };
}
const CIUDADES = { 'Ciudad de México': [19.4, -99.16], Guadalajara: [20.67, -103.35], Monterrey: [25.67, -100.31], Puebla: [19.04, -98.2], Tijuana: [32.51, -117.02], León: [21.12, -101.68], Toluca: [19.29, -99.65], Querétaro: [20.59, -100.39], Mérida: [20.97, -89.62], 'San Luis Potosí': [22.15, -100.98], Aguascalientes: [21.88, -102.29], Hermosillo: [29.09, -110.96], Saltillo: [25.42, -101], Mexicali: [32.62, -115.45], Culiacán: [24.8, -107.39], Chihuahua: [28.64, -106.08], 'Ciudad Juárez': [31.69, -106.42], Morelia: [19.7, -101.19], Cancún: [21.16, -86.85], Veracruz: [19.18, -96.14], Xalapa: [19.53, -96.92], Torreón: [25.54, -103.41], Cuernavaca: [18.92, -99.23], Oaxaca: [17.07, -96.72], 'Tuxtla Gutiérrez': [16.75, -93.12], Villahermosa: [17.99, -92.93], Pachuca: [20.1, -98.75], Tampico: [22.25, -97.86], Durango: [24.02, -104.66], Acapulco: [16.86, -99.88], Tepic: [21.5, -104.89], Colima: [19.24, -103.73], 'La Paz': [24.14, -110.31], Zacatecas: [22.77, -102.58], Tlaxcala: [19.32, -98.24], Campeche: [19.84, -90.53] };
const TIPOS_GAS = { r: 'Magna', p: 'Premium', d: 'Diésel' };
const lugarGas = () => { try { return JSON.parse(leer('mf_gas') || 'null'); } catch { return null; } };
/* Tu carga típica: lo que sueles pagar entre el precio normal. */
function cargaTipica(precio) {
  const c = E.movs.filter((m) => m.sub === 'gasolina' && esGasto(m) && m.m >= 100).slice(0, 12);
  return { litros: c.length >= 3 ? Math.max(5, Math.round(mediana(c.map((m) => m.m)) / precio)) : 30, veces: c.length >= 3 ? E.movs.filter((m) => m.sub === 'gasolina' && esGasto(m) && m.f >= iso(sumaDias(hoy(), -90))).length / 3 : 0, mia: c.length >= 3 };
}
async function traerGas(lat, lon) {
  if (E.demo) return Array.from({ length: 14 }, (_, i) => ({ id: i, n: `Estación de ejemplo ${i + 1}`, lat: lat + Math.sin(i * 2.4) * 0.006 * (1 + i / 3), lon: lon + Math.cos(i * 2.4) * 0.006 * (1 + i / 3), r: [23.99, 23.95, 23.89, 22.49, 23.99, 23.75, 24.1, 21.99, 23.99, 23.6, 23.9, 22.95, 23.99, 24.2][i], p: 26 + (i % 5) / 3, d: 26.5 + (i % 4) / 4, visto: new Date().toISOString() }));
  const { data, error } = await sb.from('gasolineras').select('id,n,lat,lon,r,p,d,visto').in('celda', celdasCerca(lat, lon)).limit(1000);
  if (error) throw error;
  return data;
}
function hojaGas() {
  if (!lugarGas()) {
    abrirHoja(`${cabHoja('Gasolina más barata')}<p class="texto-2">Comparo las gasolineras cerca de ti y descuento lo que gastas en llegar.</p>
      <button class="btn primario ancho" data-acc="gasAqui">${ic('i-buscar')}Buscar cerca de mí</button>
      <label class="campo" style="margin-top:16px"><span>O elige tu ciudad</span><select id="gasCd"><option value="">Elegir…</option>${Object.keys(CIUDADES).sort().map((c) => `<option>${esc(c)}</option>`).join('')}</select></label>
      <p class="texto-3 peq">Tu lugar exacto se queda en tu teléfono.</p>`);
    $('#gasCd').onchange = (e) => { const c = CIUDADES[e.target.value]; if (c) { guardar('mf_gas', JSON.stringify({ lat: c[0], lon: c[1], n: e.target.value })); hojaGas(); } };
    return;
  }
  abrirHoja(`${cabHoja('Gasolina más barata')}<div id="gasR"><p class="texto-3 centro" style="margin:30px 0">Buscando precios…</p></div>`);
  pintarGas();
}
async function pintarGas() {
  const G = lugarGas(); if (!G) return;
  try {
    if (!E.gas || E.gas.k !== celdaGas(G.lat, G.lon)) E.gas = { k: celdaGas(G.lat, G.lon), L: await traerGas(G.lat, G.lon) };
  } catch { const c = $('#gasR'); if (c) c.innerHTML = `${vacio('i-alerta', 'No pude traer los precios', 'Revisa tu internet e intenta otra vez')}<button class="btn ancho" data-acc="gasolina">Intentar otra vez</button>`; return; }
  const c = $('#gasR'); if (!c) return;
  const tipo = E.aj.gasTipo || 'r', R = opcionesGas(E.gas.L, G.lat, G.lon, tipo, 30), T = cargaTipica(R.normal || 24), O = opcionesGas(E.gas.L, G.lat, G.lon, tipo, T.litros), mejor = O.lista[0];
  const zona = `<div class="seg" role="group" aria-label="Tipo de gasolina">${Object.entries(TIPOS_GAS).map(([k, n]) => `<button class="${k === tipo ? 'on' : ''}" data-acc="gasTipo" data-v="${k}">${n}</button>`).join('')}</div>`;
  const pie = `<button class="enlace mas-p" data-acc="gasOtro">${G.n ? `Estás viendo ${esc(G.n)} · cambiar` : 'Cambiar de lugar'}</button>
    <p class="texto-3 peq">Precios que cada gasolinera reporta a la Comisión Nacional de Energía${E.gas.L[0] ? `, copiados ${esc(haceCuanto(E.gas.L.reduce((a, x) => (x.visto > a ? x.visto : a), '')))}` : ''}. Alguno puede haber cambiado: confírmalo al llegar.</p>`;
  if (!O.lista.length) { c.innerHTML = zona + vacio('c-transporte', 'No encontré gasolineras cerca', 'Prueba con otro lugar') + pie; return; }
  const mes = mejor.ahorro > 0 ? mejor.ahorro * T.veces : 0;
  if (T.mia && !G.n && !E.demo) guardar('mf_gas_ahorro', JSON.stringify({ v: Math.round(mes), f: iso(hoy()) }));
  c.innerHTML = `${zona}
    <div class="dictamen ${mejor.ahorro >= 5 ? 'si' : ''}"><b>${mejor.ahorro >= 5 ? `Ahorras ${fmt(mejor.ahorro)} por carga` : 'Carga en la que te quede de paso'}</b>
    <p>${mejor.ahorro >= 5 ? `En ${T.litros} litros, contra ${fmt2(O.normal)} que es lo normal en tu zona${mes >= 10 ? `. Serían unos ${fmt(mes)} al mes` : ''}.` : `Aquí casi todas cobran ${fmt2(O.normal)}; moverte te cuesta más de lo que ahorras.`}</p></div>
    <div class="tarjeta plana lisa">${O.lista.slice(0, 6).map((x) => `<a class="fila" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${x.lat},${x.lon}"><span class="cat-ic" style="--c:${x.ahorro >= 5 ? 'var(--bien)' : 'var(--texto-3)'}">${ic('c-transporte')}</span>
      <span class="cuerpo"><span class="t1">${esc(bonito(x.n))}</span><span class="t2">a ${x.km < 1 ? 'menos de 1' : x.km.toFixed(1).replace('.', ',')} km · ${x.ahorro >= 5 ? `ahorras ${fmt(x.ahorro)}` : 'casi igual'}</span></span><span class="monto num">${fmt2(x.precio)}<small>litro</small></span></a>`).join('')}</div>
    ${T.mia ? '' : '<p class="texto-3 peq">Supuse 30 litros. Con tres cargas tuyas registradas uso las tuyas.</p>'}${pie}`;
}
const ahorroGas = () => { try { const x = JSON.parse(leer('mf_gas_ahorro') || 'null'); return x && x.f >= iso(sumaDias(hoy(), -30)) ? x.v : 0; } catch { return 0; } };
const ACC_GAS = {
  gasolina: hojaGas,
  gasTipo: (d) => { E.aj.gasTipo = d.v; guardarAjustes(); pintarGas(); },
  gasOtro: () => { guardar('mf_gas', null); E.gas = null; hojaGas(); },
  gasAqui: (d, b) => {
    if (!navigator.geolocation) { avisar('Este navegador no da tu ubicación. Elige tu ciudad.'); return; }
    if (b) b.disabled = true;
    navigator.geolocation.getCurrentPosition((p) => { guardar('mf_gas', JSON.stringify({ lat: +p.coords.latitude.toFixed(4), lon: +p.coords.longitude.toFixed(4) })); if ($('#gasCd')) hojaGas(); else if (E.vista === 'super') repintar(); },
      () => { if (b) b.disabled = false; avisar('Sin permiso de ubicación. Elige tu ciudad.'); }, { timeout: 12000, maximumAge: 300000 });
  },
};
