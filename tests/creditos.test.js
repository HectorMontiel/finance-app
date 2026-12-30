const test = require('node:test'), assert = require('node:assert'), vm = require('node:vm'), fs = require('node:fs'), path = require('node:path');
const lee = (f) => fs.readFileSync(path.join(__dirname, '../docs', f), 'utf8').replace("'use strict';", ''), nada = () => {};
/* Todo inventado. */
const correo = (x = {}) => `El pago de tu crédito de auto fue exitoso. Importe pagado: $ ${x.m || '4,321.09'} DETALLES DE OPERACIÓN Número de crédito: 00112233445566779999 Tipo de crédito: AUTO Cuenta de retiro: ******1111 Número de recibo: ${x.v || 21} de 072 Fecha: ${x.f || '01 de octubre de 2026'} Hora: 18:33:07 h Folio: 123456`;
test('correo: pago de un crédito de auto', async () => {
  const { leerCredito: L, juntarCreditos: J, subCredito: S } = await import('../supabase/functions/_comun/creditos.ts'), de = 'BBVA <clientes@bbva.mx>', a = 'El pago de tu crédito de auto fue exitoso.';
  const x = L(de, a, correo(), '2026-10-01T18:40:00');
  assert.deepEqual(x, { banco: 'bbva', tipo: 'automotriz', num: '9999', f: '2026-10-01', van: 21, de: 72, pago: { f: '2026-10-01', h: '18:33', m: 4321.09 } });
  assert.equal(L('BBVA <x@malo.com>', a, correo(), '2026-10-01'), null);
  assert.equal(L(de, 'Tienes un crédito personal preaprobado', 'Solicita tu préstamo personal por $50,000.00 hoy', '2026-10-01'), null);
  assert.equal(L(de, 'Pago de tu tarjeta de crédito exitoso', 'Importe pagado: $ 100.00', '2026-10-01'), null);
  assert.equal(L(de, 'El pago de tu crédito de auto fue rechazado', correo(), '2026-10-01'), null);
  assert.equal(L('a@bbva.mx', 'Tu contratación fue exitosa.', 'Tu contratación de CRÉDITO AUTOMOTRIZ fue exitosa Fecha y hora: 31 DE DICIEMBRE DEL 2024 10:56', '2024-12-31T11:00:00').tipo, 'automotriz');
  assert.equal(L('Infonavit <avisos@infonavit.org.mx>', 'Recibimos tu pago de mensualidad', 'Recibimos tu pago. Monto: $3,210.00 Fecha: 05/11/2026', '2026-11-05T09:00:00').tipo, 'hipotecario');
  assert.deepEqual(L('Banorte <a@banorte.com>', 'Pago aplicado a tu crédito hipotecario', 'Pago aplicado. Monto del pago: $12,345.67 Mensualidad 14 de 240 Fecha: 2026-11-03', '2026-11-03T09:00:00').de, 240);
  const y = L(de, a, correo({ v: 22, f: '31 de octubre de 2026' }), '2026-10-31T18:00:00'), C = J(J({}, [y, x]), [x]), k = Object.keys(C);
  assert.equal(k.length, 1); assert.equal(C[k[0]].pagos.length, 2); assert.equal(C[k[0]].van, 22);
  assert.equal(S('PROCREDIT - FINANZIA, S. A. DE C. V'), 'crédito de auto'); assert.equal(S('OXXO'), ''); assert.equal(S('KUESKI PAY AMAZON'), ''); assert.equal(S('PAGO TARJETA DE CREDITO'), '');
});
const c = vm.createContext({ console, document: { addEventListener: nada, querySelector: () => null }, E: { aj: {}, movs: [], tarjetasVistas: [], perfil: {} }, setTimeout, clearTimeout, structuredClone });
const app = lee('app.js'), saca = (re) => app.match(re)[0];
vm.runInContext(`const pad = (n) => String(n).padStart(2, '0'), iso = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()), fecha = (s) => new Date(s.slice(0, 10) + 'T12:00:00'), redondo = (n) => Math.round(n * 100) / 100, crea = (o, k, v) => o[k] || (o[k] = v), sumaDias = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; }, difDias = (a, b) => Math.round((b - a) / 864e5), numero = Number, mesDe = (f) => f.slice(0, 7), mesMas = (k, n) => { const [y, m] = k.split('-').map(Number), d = new Date(y, m - 1 + n, 1); return d.getFullYear() + '-' + pad(d.getMonth() + 1); }, REC = [], recurrentes = () => REC, bonito = (s) => s, normComercio = (s) => s, idNuevo = () => 'n' + Math.random();
  const hoy = () => fecha('2026-12-23'); const sinAc = (s) => String(s).normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').toLowerCase();
  const diaEn = (k, d) => { const [y, m] = k.split('-').map(Number); return k + '-' + pad(Math.min(d, new Date(y, m, 0).getDate())); }; const BANCOS_N = { bbva: 'BBVA', banorte: 'Banorte' };${lee('importar.js').replace(/const sinAc = .*\n/, '')}${lee('estado.js').replace(/await import\([^)]*\)/, 'null')}${lee('lector.js')}${lee('linea.js')}${lee('creditos.js')}`, c);
const js = (s) => vm.runInContext(s, c);
test('app: reconoce a quien cobra y no confunde tarjetas ni seguros', () => {
  const t = (s) => { const r = js(`prestamistaDe(${JSON.stringify(s)})`); return r && `${r.banco}:${r.tipo}`; };
  assert.equal(t('PROCREDIT - FINANZIA, S. A. DE C. V'), 'bbva:automotriz'); assert.equal(t('INFONAVIT'), 'infonavit:hipotecario'); assert.equal(t('NR FINANCE MEXICO'), 'nissan:automotriz');
  assert.equal(t('PAGO CREDITO HIPOTECARIO BANORTE'), 'banorte:hipotecario'); assert.equal(t('KUESKI SAPI'), 'kueski:personal');
  for (const s of ['OXXO', 'PAGO TARJETA DE CREDITO BBVA', 'SEGURO DE AUTO QUALITAS', 'KUESKI PAY AMAZON', 'AUTOZONE', 'PAGO TELCEL', 'UBER TRIP']) assert.equal(t(s), null, s);
});
test('app: un pago avisado por correo y la transferencia que lo pagó cuentan una vez', () => {
  js(`E.aj = {}; E.creds = null; E.perfil = { creditos: { a: { banco: 'bbva', tipo: 'automotriz', num: '9999', van: 21, de: 72, f: '2026-10-01', m: 5000, pagos: [{ f: '2026-10-01', h: '', m: 5000 }, { f: '2026-04-30', h: '', m: 5100 }] } } };
    var base = [{ id: 't1', tipo: 'transferencia', f: '2026-10-01', m: 5000, c: 'BBVA MEXICO ·1' }, { id: 'p1', tipo: 'compra', f: '2026-10-30', m: 5010, c: 'PROCREDIT - FINANZIA' }, { id: 'p2', tipo: 'compra', f: '2026-11-30', m: 4990, c: 'PROCREDIT - FINANZIA' }];
    var av = pagosAvisados(base), M = base.concat(av.extra).map((m) => { const k = 'C:' + m.c, cr = creditoDeMov(m, k, av.de) || {}; return { ...m, k, credito: cr.g, sub_cr: cr.tipo, cr_n: cr.n }; });`);
  assert.equal(js('av.extra.length'), 1); assert.equal(js('M.every((m) => m.credito === "cr:bbva:automotriz")'), true);
  js('E.movs = M.sort((a, b) => b.f.localeCompare(a.f))'); const x = js('creditos()'); assert.equal(x.length, 1);
  assert.deepEqual([x[0].van, x[0].de, x[0].quedan, x[0].pagos, x[0].tipo], [23, 72, 49, 4, 'automotriz']); assert.equal(x[0].aprox, true); assert.equal(x[0].sigue, '2026-12-30');
  assert.equal(js("pagosDeuda('2026-12-23', '2027-02-01').length"), 2);
  js("E.aj.creditoTipo = { 'cr:bbva:automotriz': 'personal' }; E.creds = null"); assert.equal(js('creditos()[0].tipo'), 'personal'); assert.equal(js("creditoDeMov(base[1], 'C:x', av.de).tipo"), 'personal');
  js("E.aj = { credito: { 'C:x': 0 } }"); assert.equal(js("creditoDeMov(base[1], 'C:x', av.de)"), null);
});
test('uno puesto a mano baja solo cada mes, termina y no se cuenta dos veces', () => {
  js("E.movs = []; E.perfil = {}; E.creds = null; E.aj = { deudas: [{ id: 'd', n: 'Coche', falta: 1000, cuota: 300, dia: 31, al: '2026-10-15' }] }"); const x = js('creditos()[0]');
  assert.deepEqual([x.falta, x.quedan, x.sigue, x.fin], [400, 2, '2026-12-31', '2027-01-31']);
  assert.deepEqual([...js("pagosDeuda('2026-12-23', '2027-04-01').map((p) => p.f + ' ' + p.monto)")], ['2026-12-31 300', '2027-01-31 100']);
  js('REC.push({ monto: 300, dia: 30 })'); assert.equal(js("pagosDeuda('2026-12-23', '2027-02-01').length"), 0); js('REC.length = 0');
  js("E.creds = null; E.aj.deudas[0].al = '2026-01-15'"); assert.equal(js('creditos()[0].acabo'), true); assert.equal(js("pagosDeuda('2026-12-23', '2027-02-01').length"), 0);
  js("E.creds = null; E.aj.deudas = [{ id: 'h', tipo: 'hipotecario', n: '', falta: 900000, cuota: 12000, dia: 5, al: '2026-12-20', tasa: 10 }]"); const y = js('creditos()[0]'); assert.deepEqual([y.quedan, y.alMenos], [119, false]);
});
const hoja = (T) => T.map((l, i) => l.map(([x, s]) => ({ x, x2: x + s.length * 5, y: 800 - i * 12, s })));
test('estado de cuenta de un crédito: saldo, mensualidad, plazo y sin inventar movimientos', () => {
  c.R1 = hoja([[[30, 'BBVA MEXICO, S.A.']], [[30, 'ESTADO DE CUENTA CREDITO AUTO']], [[30, 'Periodo del 01/11/2026 al 30/11/2026']], [[30, 'Número de crédito'], [300, '00112233445566779999']], [[30, 'Monto del crédito'], [300, '$250,000.00']], [[30, 'Saldo insoluto'], [300, '$190,123.45']], [[30, 'Plazo'], [300, '72 meses']], [[30, 'Mensualidad'], [300, '23 de 72']], [[30, 'Tasa de interés ordinaria anual fija'], [300, '13.90 %']], [[30, 'Total a pagar'], [300, '$4,812.30']], [[30, 'Fecha límite de pago'], [300, '30/11/2026']], [[30, 'Seguro de auto'], [300, '$350.00']]]);
  const e = js("leerEstado(R1, 'x.pdf')"), p = e && e.prestamo; assert.ok(p); assert.equal(e.filas.length, 0);
  assert.deepEqual([p.banco, p.tipo, p.num, p.falta, p.cuota, p.total, p.van, p.de, p.tasa, p.dia, p.al], ['bbva', 'automotriz', '9999', 190123.45, 4812.3, 250000, 23, 72, 13.9, 30, '2026-11-30']);
  c.R2 = hoja([[[30, 'BANORTE']], [[30, 'Estado de cuenta Crédito Hipotecario']], [[30, 'Del 1 al 30 de noviembre de 2026']], [[30, 'Saldo insoluto de capital'], [220, 'Pago mensual'], [380, 'Plazo']], [[30, '$1,234,567.89'], [220, '$12,345.67'], [380, '240 meses']], [[30, 'Pagos realizados'], [220, '14']], [[30, 'Número de crédito: 0001234567']], [[30, 'Tasa anual fija 10.5 %']], [[30, 'Seguro de vida y seguro de daños a la vivienda']]]);
  const q = js("leerEstado(R2, 'x.pdf')").prestamo; assert.deepEqual([q.banco, q.tipo, q.falta, q.cuota, q.van, q.de], ['banorte', 'hipotecario', 1234567.89, 12345.67, 14, 240]);
});
test('historial: numera cada pago y dice cuál no avisó el banco; el recibo que toca no cuenta como pagado', () => {
  js(`E.aj = { deudas: [{ id: 'd', g: 'cr:bbva:automotriz', tipo: 'automotriz', banco: 'bbva', n: '', falta: 190000, cuota: 5000, dia: 4, van: 24, de: 72, vanAl: '2026-12-16', al: '2026-12-16' }] }; E.creds = null;
    E.perfil = { creditos: { a: { banco: 'bbva', tipo: 'automotriz', num: '9999', van: 21, de: 72, f: '2026-10-01', m: 5000, pagos: [] } } };
    E.movs = ['2026-11-30', '2026-10-30', '2026-10-01', '2026-07-31'].map((f, i) => ({ id: 'h' + i, tipo: 'compra', f, m: 5000 + i, c: 'PROCREDIT', credito: 'cr:bbva:automotriz', sub_cr: 'automotriz', cr_n: 'BBVA' }))`);
  const x = js('creditos()[0]'); assert.deepEqual([x.van, x.quedan, x.dia, x.sigue], [23, 49, 30, '2026-12-30']);
  assert.deepEqual([...js("pagosCr(creditos()[0]).map((p) => p.n + ' ' + p.k + ' ' + (p.m ? p.m.m : '-'))")], ['23 2026-11 5000', '22 2026-10 5001', '21 2026-10 5002', '20 2026-08 -', '19 2026-07 5003']);
  assert.equal(js("mesCr('2026-10-01', 30)"), '2026-09'); assert.equal(js("mesCr('2026-10-04', 4)"), '2026-10');
  assert.equal(js("creditoDeMov({ id: 'z', tipo: 'transferencia', c: 'COMPARTAMOS ·1234' }, 'T:z', new Map())"), null, 'mandar dinero a una cuenta de Compartamos no es un préstamo');
});
