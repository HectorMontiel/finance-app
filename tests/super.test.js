const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), vm = require('vm'), path = require('path');
const lee = (f) => fs.readFileSync(path.join(__dirname, '../docs', f), 'utf8').replace("'use strict';", ''), datos = (f) => JSON.parse(lee('precios/' + f));
function cargar(hoyS = '2026-12-31') {
  const app = lee('app.js').split('\n').filter((l) => /^const (pad|iso|fecha|sumaDias|difDias|cap|esc|suma|esGasto) =/.test(l)).join('\n');
  const c = vm.createContext({ console, Intl, navigator: {} });
  vm.runInContext(`${app}\nconst hoy = () => fecha('${hoyS}'), E = { movs: [], aj: {} }, leer = () => null, guardarAjustes = () => {}, redondo = (v) => Math.round(v * 100) / 100;\n${lee('gasolina.js')} ${lee('super.js')} ${lee('dinero.js')}
    this.X = { E, buscarProd, juntarZonas, compararLista, nivelCadenas, veredictoP, cadenaDe, tusCadenas, sumarLista, lista, sucursal, preP, garantias, masHabiles };`, c);
  return c.X;
}
const plano = (x) => JSON.parse(JSON.stringify(x));
const S = (T, p) => ({ T: T.map((km, i) => ({ i, c: 'T' + i, n: 'T' + i, km })), pr: new Map(Object.entries(p)) });
test('la tienda a la que le faltan cosas no gana por eso', () => {
  const X = cargar(), s = S([1, 1, 1], { a: [[0, 10], [1, 12], [2, 11]], b: [[0, 100], [1, 90]], c: [[0, 50], [1, 50]] });
  const R = X.compararLista([['a', 1], ['b', 1], ['c', 1]], s);
  assert.equal(R.R[0].t.i, 1); assert.equal(R.R[0].total, 152); assert.equal(R.R.length, 2); // T2 sólo tiene una de tres
});
test('la cantidad cuenta, lo que no tiene precio se avisa y lejos cuesta', () => {
  const X = cargar(), s = S([1, 20], { a: [[0, 10], [1, 9]] });
  const R = X.compararLista([['a', 3], ['zz', 1]], s);
  assert.equal(R.sin, 1); assert.equal(R.R[0].t.i, 0); assert.equal(R.R[0].total, 30);
  assert.equal(X.compararLista([['zz', 1]], s).R.length, 0);
});
test('dos tiendas sólo si de verdad paga la vuelta', () => {
  const X = cargar(), P = (d) => ({ a: [[0, 10], [1, 10 + d]], b: [[0, 10], [1, 10 + d]], c: [[0, 10 + d], [1, 10]], d: [[0, 10 + d], [1, 10]] }), L = [['a', 1], ['b', 1], ['c', 1], ['d', 1]];
  assert.ok(X.compararLista(L, S([1, 1], P(100))).par); assert.equal(X.compararLista(L, S([1, 1], P(5))).par, null);
});
test('¿es buen precio?', () => {
  const X = cargar(), v = [38, 40, 41, 41, 42, 59].map((p, i) => [i, p]);
  assert.deepEqual([37, 40, 41, 55].map((p) => X.veredictoP(p, v).k), ['si', 'si', 'justo', 'no']);
});
test('la lista suma, resta y se vacía sola en cero', () => {
  const X = cargar();
  X.sumarLista('a', 1); X.sumarLista('a', 1); X.sumarLista('b', 1); assert.deepEqual(plano(X.lista()), [['a', 2], ['b', 1]]); X.sumarLista('b', -1); X.sumarLista('a', -1);
  assert.deepEqual(plano(X.lista()), [['a', 1]]);
});
test('reconoce la cadena por como la escribe el banco', () => {
  const X = cargar();
  assert.deepEqual(['WAL MART SUPERCENTER', 'BODEGA AURRERA 2214', 'SORIANA 293', 'FARM GUADALAJARA 12', 'OXXO GAS SUR', 'HEB LEON', 'WALMART EXPRESS'].map(X.cadenaDe), ['Walmart', 'Bodega Aurrera', 'Soriana Híper', 'Farmacia Guadalajara', null, 'H-E-B', 'Walmart']);
});
test('datos reales: busca bien, hay historia y las cadenas salen parejas', () => {
  const X = cargar(), P = datos('productos.json'), I = datos('indice.json'), H = datos('historia.json');
  assert.ok(P.length > 2500 && I.zonas.length > 50 && I.canasta.length >= 10); assert.equal(new Set(P.map((p) => p[0])).size, P.length);
  for (const [q, r] of [['leche', /^Leche Ultra/], ['huevos', /^Huevo/], ['paracetamol', /^Paracetamol$/], ['pollo', /Pollo/], ['jitomate', /^Jitomate/], ['licuadora', /Licuadora/], ['bimbo', /./], ['leche lala entera', /^Leche/], ['frijoles', /^Frijol/], ['pañales', /^Pañal/], ['coca cola', /Refresco/], ['tortillas', /^Tortilla/]]) { const R = X.buscarProd(q, P); assert.ok(R.length && r.test(R[0][1]), `${q}: ${R[0] && R[0][1]}`); }
  assert.equal(X.buscarProd('xqzt', P).length, 0);
  let n = 0; const min = [];
  for (const z of I.zonas.filter((z) => z[7] >= 30)) {
    const s = X.juntarZonas([datos(`z/${z[0]}.json`)], (z[3] + z[5]) / 2, (z[4] + z[6]) / 2, 60), R = X.compararLista(I.canasta.map((i) => [i, 1]), s);
    assert.ok(R.R.length, z[1]); assert.ok(R.R[0].total > 200 && R.R[0].total < 700, `${z[1]} ${R.R[0].total}`); n++;
    for (const c of X.nivelCadenas(s)) assert.ok(Math.abs(c.r) < 0.6, `${z[1]} ${c.c} ${c.r}`);
  }
  assert.ok(n > 20); assert.ok(Object.values(H.p).every((v) => v.length === H.meses.length));
});
test('garantías: 5 días hábiles si fue a distancia, 90 de garantía, y sólo productos', () => {
  const X = cargar(), m = (o) => ({ id: 'x', f: '2026-12-29', m: 900, tipo: 'compra', cat: 'compras', sub: 'electrónica', nombre: 'Tienda', c: 'TIENDA', dev: 0, ...o });
  assert.equal(X.masHabiles('2026-12-29', 5), '2027-01-05');
  const g = (o) => plano(X.garantias([m(o)], '2026-12-31'))[0];
  assert.equal(g({}).dev, ''); assert.equal(g({}).gar, '2027-03-29'); assert.equal(g({ nombre: 'Amazon' }).dev, '2027-01-05');
  assert.equal(g({ cat: 'comida', sub: 'restaurante' }), undefined); assert.equal(g({ dev: 900 }), undefined); assert.equal(g({ f: '2026-09-01' }), undefined); assert.equal(g({ m: 90 }), undefined);
  assert.equal(g({ cat: 'suscripciones', sub: 'streaming', nombre: 'Amazon Prime' }), undefined);
});
