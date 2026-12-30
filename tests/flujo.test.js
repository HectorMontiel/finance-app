const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), vm = require('vm');
/* ¿Salió de verdad o sólo cambió de lugar? Escenarios inventados de cualquier banco. */
const lee = (f) => fs.readFileSync(__dirname + '/../docs/' + f, 'utf8');
const c = vm.createContext({ console });
vm.runInContext(`${lee('plan.js').match(/const redondo = .*/)[0]}
const pad = (n) => String(n).padStart(2, '0'), iso = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()), fecha = (s) => new Date(s.slice(0, 10) + 'T12:00:00'), sumaDias = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
${lee('importar.js').match(/const sinAc = .*/)[0]}
${lee('app.js').match(/function normComercio[\s\S]*?\n}/)[0]}
${lee('flujo.js')}`, c);
const S = vm.runInContext('sinSalir', c), YO = ['Ana María López Soto'], HOY = '2026-12-23';
let n = 0;
const mov = (tipo, m, x = {}) => ({ id: `m${++n}`, f: '2026-12-10', h: '', tipo, m, c: tipo === 'transferencia' ? 'TRANSFERENCIA' : tipo === 'deposito' ? 'DEPÓSITO' : 'TIENDA', tj: '6081', fmt: 'O', extra: { banco: 'banorte' }, ...x });
const T = { 6081: { banco: 'banorte', tipo: 'debito' }, PLATA: { banco: 'plata', tipo: 'credito', visto: '2026-12-01' }, NU: { banco: 'nu', tipo: 'credito', num: '2891', visto: '2026-12-22', pagos: [{ f: '2026-12-10', m: 339 }] } };
const por = (B, t = T, y = YO) => { const r = S(B, t, y, HOY); return B.map((m) => r.por.get(m.id) || ''); };

test('nómina en Banorte que se manda a Plata y Nu: nada es gasto', () => {
  assert.deepEqual(por([mov('deposito', 4208.32), mov('transferencia', 4208), mov('transferencia', 339)]), ['', 'sin', 'pago']);
});
test('si no tienes otra cuenta, un envío sin destino sí es gasto', () => {
  assert.deepEqual(por([mov('transferencia', 4208)], { 6081: T[6081] }), ['']);
});
test('a una persona es gasto; a tu nombre, a tu tarjeta o apartado, no', () => {
  const t = (cc, x = {}) => por([mov('transferencia', 500, { c: cc, ...x })])[0];
  assert.equal(t('LUIS PEREZ'), ''); assert.equal(t('TALLER RUIZ'), ''); assert.equal(t('BBVA MEXICO ·1234'), '');
  assert.equal(t('ANA LOPEZ SOTO'), 'nombre'); assert.equal(t('MARIA LOPEZ'), 'nombre'); assert.equal(t('CARMEN LOPEZ SOTO'), '', 'tu hermana no eres tú'); assert.equal(t('ANA TORRES'), '');
  assert.equal(t('LO QUE SEA', { extra: { yo: '1' } }), 'nombre');
  assert.equal(t('NU MEXICO ·2891'), 'tarjeta'); assert.equal(t('CUENTA ·2891', { extra: { dest: '2891' } }), 'tarjeta');
  for (const x of ['ENTRE MIS CUENTAS', 'TRASPASO A CUENTA PROPIA', 'SPEI A CUENTAS PROPIAS']) assert.equal(t(x), 'dice', x);
  for (const x of ['TRASPASO A INVERSION', 'APERTURA DE PAGARE', 'ABONO A TU APARTADO', 'TRASPASO A MI CAJITA']) assert.equal(t(x), 'ahorro', x);
});
test('pagar la tarjeta no es gasto; pagar con ella, sí', () => {
  const t = (cc) => por([mov('compra', 500, { c: cc })])[0];
  for (const x of ['PAGO TARJETA DE CREDITO', 'PAGO DE TARJETA CRED BANAMEX', 'PAGO TDC', 'PAGO A SU TARJETA', 'ABONO A TARJETA DE CREDITO']) assert.equal(t(x), 'pago', x);
  for (const x of ['PAGO CON TARJETA OXXO', 'TARJETAS Y REGALOS', 'COMISION PAGO TARJETA DE CREDITO', 'INVERSIONES DEL NORTE SA', 'PAGO DE SERVICIOS', 'CAJITA FELIZ', 'PAGO CFE']) assert.equal(t(x), '', x);
});
test('el pago confirmado escoge el envío correcto y uno solo', () => {
  const p = { ...T, 6081: T[6081] };
  assert.deepEqual(por([mov('transferencia', 339, { c: 'LUIS PEREZ' }), mov('transferencia', 339, { c: 'NU MEXICO ·7777' })], p), ['', 'pago']);
  assert.deepEqual(por([mov('transferencia', 339, { c: 'NU MEXICO ·7777' }), mov('transferencia', 900, { c: 'NU MEXICO ·7777', f: '2026-11-02' })], p), ['pago', 'tarjeta'], 'esa CLABE ya se sabe tuya');
  assert.deepEqual(por([mov('transferencia', 339, { c: 'LUIS PEREZ', f: '2026-12-01' })], p), ['']);
  assert.deepEqual(por([mov('transferencia', 339, { c: 'LUIS PEREZ' }), mov('transferencia', 339, { c: 'LUIS PEREZ' })], p), ['', '']);
});
test('salió de una cuenta y entró en otra tuya', () => {
  const U = { ...T, 6657: { banco: 'banamex', tipo: 'debito' } }, e = { tj: '6657', extra: { banco: 'banamex' } };
  assert.deepEqual(por([mov('transferencia', 700), mov('deposito', 700, e)], U), ['par', 'par']);
  assert.deepEqual(por([mov('transferencia', 700, { c: 'BANAMEX ·9090' }), mov('deposito', 700, { ...e, c: 'BANORTE ·1111' })], U), ['par', 'par']);
  assert.deepEqual(por([mov('transferencia', 700, { c: 'LUIS PEREZ' }), mov('deposito', 700, e)], U), ['', ''], 'a una persona, aunque coincida el monto');
  assert.deepEqual(por([mov('transferencia', 700, { c: 'HSBC ·9090' }), mov('deposito', 700, { ...e, c: 'BBVA ·1111' })], U), ['', '']);
  assert.deepEqual(por([mov('transferencia', 700, { c: 'BANAMEX ·9090' }), mov('deposito', 700, { ...e, f: '2026-12-14' })], U), ['', '']);
  assert.deepEqual(por([mov('retiro', 700, { c: 'RETIRO BANAMEX', ...e }), mov('deposito', 700)], U), ['par', 'par']);
  assert.deepEqual(por([mov('retiro', 700, { c: 'RETIRO EN CAJERO', ...e }), mov('deposito', 700)], U), ['', '']);
});
test('mandas y recibes de la misma cuenta', () => {
  assert.deepEqual(por([mov('transferencia', 700, { c: 'BBVA ·9090' }), mov('deposito', 100, { c: 'BBVA MEXICO ·9090', f: '2026-10-01' }), mov('transferencia', 5, { c: 'BBVA ·9091' })]), ['cuenta', 'cuenta', '']);
});
test('una devolución baja el gasto y no es ingreso', () => {
  const g = mov('compra', 899, { c: 'ZAPATERIA MODELO', f: '2026-12-01' }), g2 = mov('compra', 300, { c: 'ZAPATERIA MODELO', f: '2026-12-02' }), r = (d) => { const x = S([g, g2, d], T, YO, HOY); return [x.por.get(d.id) || '', x.dev.get(g.id) || 0, x.dev.get(g2.id) || 0]; };
  assert.deepEqual(r(mov('deposito', 899, { c: 'DEVOLUCION ZAPATERIA MODELO' })), ['devolucion', 899, 0]);
  assert.deepEqual(r(mov('deposito', 100, { c: 'DEVOLUCION ZAPATERIA MODELO' })), ['devolucion', 0, 100]);
  assert.deepEqual(r(mov('deposito', 899, { c: 'DEVOLUCION' })), ['devolucion', 899, 0]);
  assert.deepEqual(r(mov('deposito', 899, { c: 'NOMINA EMPRESA' })), ['', 0, 0]);
  const k = mov('compra', 250, { tj: 'NU', c: 'AMAZON MX' }), a = mov('deposito', 250, { tj: 'NU', c: 'AMAZON MX' }), p = mov('deposito', 250, { tj: 'NU', c: 'PAGO RECIBIDO, GRACIAS' }), x = S([k, a], T, YO, HOY), z = S([k, p], T, YO, HOY);
  assert.deepEqual([x.por.get(a.id), x.dev.get(k.id)], ['credito', 250]); assert.deepEqual([z.por.get(p.id), z.dev.get(k.id)], ['credito', undefined]);
});
test('lo que anotas en efectivo sale del retiro que ya contó', () => {
  const r1 = mov('retiro', 500, { c: 'RETIRO EN CAJERO', f: '2026-12-01' }), e = (m, f) => mov('compra', m, { tj: 'EFECTIVO', manual: true, f }), v = (...G) => { const x = S([r1, ...G], T, YO, HOY); return x.efe.get(r1.id) || 0; };
  assert.equal(v(e(120, '2026-12-03')), 120); assert.equal(v(e(400, '2026-12-03'), e(300, '2026-12-04')), 500, 'nunca más de lo que sacaste'); assert.equal(v(e(120, '2026-11-20')), 0); assert.equal(v(e(120, '2027-01-20')), 0);
});
test('mil combinaciones al azar: nunca se toca una compra y lo que sale es lo que entra', () => {
  let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, U = { ...T, 6657: { banco: 'banamex', tipo: 'debito' } };
  for (let i = 0; i < 1000; i++) {
    const B = Array.from({ length: 12 }, () => { const t = ['transferencia', 'deposito', 'compra', 'retiro'][Math.floor(r() * 4)], tj = r() < 0.5 ? '6081' : '6657'; return mov(t, 100 * (1 + Math.floor(r() * 6)), { tj, f: `2026-12-${String(1 + Math.floor(r() * 20)).padStart(2, '0')}`, c: t === 'compra' ? 'TIENDA' : t === 'retiro' ? 'RETIRO EN CAJERO' : r() < 0.5 ? 'TRANSFERENCIA' : 'LUIS PEREZ', extra: { banco: tj === '6081' ? 'banorte' : 'banamex' } }); });
    const x = S(B, U, YO, HOY); for (const m of B) { if (m.tipo === 'compra' || m.tipo === 'retiro' || (m.c === 'LUIS PEREZ' && m.tipo === 'transferencia')) assert.ok(!x.por.has(m.id)); }
    const pares = B.filter((m) => x.por.get(m.id) === 'par'), sale = pares.filter((m) => m.tipo === 'transferencia').reduce((a, m) => a + m.m, 0), entra = pares.filter((m) => m.tipo === 'deposito').reduce((a, m) => a + m.m, 0); assert.equal(sale, entra);
  }
});
test('lo que pagas a una tarjeta que no avisa sus compras cuenta como gasto, y se quita al llegar el detalle', () => {
  const W = vm.runInContext('comprasSinVer', c), B = { 7788: { banco: 'bbva', tipo: 'credito' }, 5555: { banco: 'nu', tipo: 'debito' } }, ve = (L, t = B, p = (m) => m.tipo === 'transferencia') => W(L, t, p).map((x) => [x.tj, x.m]);
  const pago = (m, f = '2026-12-15', x = {}) => mov('transferencia', m, { c: 'BBVA MEXICO ·7788', f, ...x }), com = (m, f, x = {}) => mov('compra', m, { tj: '7788', f, ...x });
  assert.deepEqual(ve([pago(550)]), [['7788', 550]]);
  assert.deepEqual(ve([com(648, '2026-12-01'), pago(656)]), [], 'ya se veía esa compra; lo demás son centavos');
  assert.deepEqual(ve([com(200, '2026-12-01'), pago(500), pago(300, '2026-12-20')]), [['7788', 300], ['7788', 300]], 'una compra no tapa dos pagos');
  assert.deepEqual(ve([com(10, '2026-12-01', { fmt: 'X' }), pago(500)]), [], 'con su estado de cuenta no se supone nada');
  assert.deepEqual(ve([pago(500, '2026-12-15', { c: 'NU MEXICO ·5555' })]), [], 'a una cuenta de débito es dinero tuyo');
  assert.deepEqual(ve([pago(500)], B, () => false), [], 'si dijiste que fue gasto, no se suma otra vez');
  const P = { NU: { banco: 'nu', tipo: 'credito', pagos: [{ f: '2026-12-15', m: 339 }], pagado: { f: '2026-12-15', m: 339 } } };
  assert.deepEqual(ve([], P), [['NU', 339]]); assert.deepEqual(ve([mov('transferencia', 339, { c: 'X', f: '2026-12-14' })], P, () => false), []);
});
