const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), vm = require('vm'), path = require('path');
const lee = (f) => fs.readFileSync(path.join(__dirname, '../docs', f), 'utf8').replace("'use strict';", '');
/* Los archivos reales con una app mínima alrededor. */
function cargar(hoyS = '2026-12-31') {
  const app = lee('app.js').split('\n').filter((l) => /^const (pad|iso|fecha|sumaDias|difDias|MESES|MESES_L|DIAS|DIAS_L|fDia|fDiaLargo|fMes|cap|esc|fmtMX2?|suma|minutosDe|mesDe|esGasto) =/.test(l)).join('\n');
  const c = vm.createContext({ console, Intl, localStorage: {}, navigator: {} });
  vm.runInContext(`${app}
    const hoy = () => fecha('${hoyS}'), redondo = (v) => Math.round(v * 100) / 100, E = { movs: [], aj: {} }, CATS = {}, ACC = {};
    const leer = () => null, mediana = (x) => { const s = [...x].sort((a, b) => a - b), i = s.length >> 1; return s.length ? (s.length % 2 ? s[i] : (s[i - 1] + s[i]) / 2) : 0; };
    const totalMov = (m) => m.m, BANCOS_N = { bbva: 'BBVA' }, fichaBanco = () => ({ banco: 'bbva' }), guardarAjustes = () => {}, fmt = (v) => '$' + Math.round(v);
    const gastos = (a, b) => E.movs.filter((m) => esGasto(m) && m.f >= a && (!b || m.f < b));
    ${lee('informe.js').split('/* En el teléfono')[0]}
    ${lee('gasolina.js')} ${lee('dinero.js')}
    this.X = { E, dobles, hallazgos, estadoReclamo, suscripciones, proyectar, plazoTj, cartaReclamo, opcionesGas, celdaGas, celdasCerca, distKm, notaCompra };`, c);
  return c.X;
}
let n = 0;
const mov = (o) => ({ id: `m${++n}`, f: '2026-12-20', h: '10:00', m: 200, tipo: 'compra', cat: 'compras', nombre: 'Tienda', g: 'tienda', c: 'TIENDA', tj: '1234', dev: 0, ...o });
test('cobro doble: sólo mismo lugar, monto, tarjeta y menos de 30 minutos', () => {
  const X = cargar(), si = [mov({}), mov({ h: '10:12' })];
  assert.equal(X.dobles(si, '2026-10-01').length, 1);
  assert.equal(X.dobles([mov({}), mov({ h: '11:12' })], '2026-10-01').length, 0);
  assert.equal(X.dobles([mov({}), mov({ h: '10:12', tj: '9999' })], '2026-10-01').length, 0);
  assert.equal(X.dobles([mov({ cat: 'apuestas' }), mov({ cat: 'apuestas', h: '10:01' })], '2026-10-01').length, 0);
  assert.equal(X.dobles([mov({}), mov({ h: '10:12', dev: 200 })], '2026-10-01').length, 0);
  assert.equal(X.dobles([mov({ h: null }), mov({ h: null })], '2026-10-01').length, 0);
});
test('una suscripción cancelada que vuelve a cobrar se ofrece para reclamar, y una vez decidido no se repite', () => {
  const X = cargar(), s = (f, m) => mov({ f, m, cat: 'suscripciones', g: 'tele', nombre: 'Tele' });
  X.E.movs = [s('2026-12-15', 229), s('2026-11-15', 199), s('2026-10-15', 199)];
  let S = X.suscripciones()[0]; assert.equal(S.mes, 229); assert.equal(S.subio, 30); assert.ok(S.viva && S.fija);
  assert.equal(X.hallazgos().length, 0);
  X.E.aj.bajas = { tele: '2026-11-20' };
  const H = X.hallazgos(); assert.equal(H.length, 1); assert.equal(H[0].t, 'baja');
  X.E.aj.reclamos = { [H[0].m.id]: { e: 'no' } }; assert.equal(X.hallazgos().length, 0);
});
test('comisiones del banco sí; un comercio parecido no', () => {
  const X = cargar(); X.E.movs = [mov({ c: 'COMISION POR RETIRO BBVA' }), mov({ c: 'LA COMISARIA', m: 201 }), mov({ c: 'INTERESTATAL BUS', m: 202 }), mov({ c: 'INTERESES DEL PERIODO', m: 203 })];
  assert.equal(X.hallazgos().length, 2);
});
test('plazos del reclamo: 90 días para pedirlo y 45 para que contesten', () => {
  const X = cargar(), r = { f: '2026-12-01', m: 100, t: 'noes' }, e = (o, h) => X.estadoReclamo('z', { ...r, ...o }, h);
  assert.equal(e({}, '2026-12-31').e, 'por'); assert.equal(e({}, '2026-12-31').vence, '2027-03-01'); assert.equal(e({}, '2027-03-02').e, 'tarde');
  assert.equal(e({ env: '2026-12-31' }, '2027-02-14').e, 'enviado'); assert.equal(e({ env: '2026-12-31' }, '2027-02-15').e, 'sinresp');
  X.E.movs = [mov({ id: 'z', dev: 100 })]; assert.equal(e({ env: '2026-12-31' }, '2027-01-05').e, 'gane');
});
test('la carta es un PDF válido y nunca lleva un número completo', () => {
  const X = cargar(), p = X.cartaReclamo({ t: 'doble', f: '2026-12-20', m: 849, n: 'Zapatería (León)', tj: '4152313012345678' }, 'ANA', '2026-12-31'), pos = +p.match(/startxref\n(\d+)/)[1];
  assert.ok(p.startsWith('%PDF-1.4')); assert.equal(p.slice(pos, pos + 4), 'xref'); assert.ok(p.includes('5678')); assert.ok(p.includes('20 de diciembre de 2026')); assert.ok(!p.includes('41523130'));
  fs.writeFileSync(path.join(require('os').tmpdir(), 'prueba-carta.pdf'), p, 'latin1');
});
test('liquidez: encuentra el día más apretado', () => {
  const X = cargar(), dias = ['2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04'];
  const R = X.proyectar({ saldo: 1000, dias, entra: [{ f: '2027-01-04', monto: 5000 }], sale: [{ f: '2027-01-02', monto: 700 }], diario: 100 });
  assert.equal(R.min.f, '2027-01-03'); assert.equal(R.min.v, 0); assert.equal(R.D[3].v, 4900);
  // Corte el 10: comprando el 10 entra en ese corte; el 11 ya es del siguiente.
  assert.equal(X.plazoTj(10, 20, '2026-12-10'), '2026-12-30'); assert.equal(X.plazoTj(10, 20, '2026-12-11'), '2027-01-30');
});
test('gasolina: descuenta el viaje, no propone precios imposibles ni lejanos', () => {
  const X = cargar(), e = (id, r, d) => ({ id, n: 'E' + id, lat: 19.4 + d, lon: -99.1, r });
  const L = [e(1, 24, 0.002), e(2, 24, 0.004), e(3, 24, 0.006), e(4, 23.9, 0.008), e(5, 21.5, 0.012), e(6, 21.4, 0.05), e(7, 12, 0.003), e(8, 20.6, 0.5)];
  const R = X.opcionesGas(L, 19.4, -99.1, 'r', 30);
  assert.equal(R.lista[0].id, 5); assert.ok(!R.lista.some((x) => x.id === 7 || x.id === 8));
  assert.ok(R.lista[0].ahorro > 60 && R.lista[0].ahorro < 75); assert.equal(X.opcionesGas([], 19.4, -99.1, 'r', 30).lista.length, 0);
  assert.equal(X.celdaGas(19.4326, -99.1332), 1094 * 10000 + 808); assert.equal(new Set(X.celdasCerca(19.43, -99.13)).size, 9);
});
test('nota de cada compra', () => {
  const X = cargar(), c = (f, m) => mov({ f, m, g: 'cafe' });
  X.E.movs = [c('2026-12-31', 150), c('2026-12-20', 80), c('2026-11-20', 80), c('2026-11-10', 80)];
  assert.match(X.notaCompra(X.E.movs[0]), /\$70 más.*2\.ª vez en el mes, llevas \$230/); assert.equal(X.notaCompra(X.E.movs[3]), 'Primera vez aquí');
});
