const test = require('node:test'), assert = require('node:assert');
/* Todo inventado, con la redacción de cada banco. */
test('correo: la línea de crédito que ya tienes', async () => {
  const { leerLinea: L, juntarLineas: J } = await import('../supabase/functions/_comun/lineas.ts'), f = '2026-04-01T17:00:00';
  const si = (de, a, t) => { const x = L(de, a, t, f); return x && [x.banco, x.num, x.m]; };
  assert.deepEqual(si('Nu <nu@nu.com.mx>', 'Cambiaste el límite de tu tarjeta', 'Hola: Aumentaste tu línea de crédito el 01/04/2026 a las 11:18, por lo que el nuevo límite de tu tarjeta con terminación 1234 es de $12,300.00.'), ['nu', '1234', 12300]);
  assert.deepEqual(si('Nu <nu@nu.com.mx>', '¡Ya tienes más límite de crédito!', '¡Tu límite de crédito aumentó! Tu nuevo límite de crédito es: $4,500.00 Te lo dimos por el buen uso de tu tarjeta'), ['nu', '', 4500]);
  assert.deepEqual(si('BBVA <clientes@bbva.mx>', 'Tu tarjeta de crédito está en camino', 'La contratación de tu tarjeta TARJETA AZUL BBVA ha sido exitosa. Cuenta asociada ****1111 Límite de crédito $20,500.00 Fecha y hora: 07/08/2026 Si no recibes tu tarjeta después de haberla solicitado, llama'), ['bbva', '', 20500]);
  assert.deepEqual(si('x@banorte.com', 'Aviso', 'La línea de crédito de tu tarjeta terminación ***4321 aumentó de $10,000.00 a $15,000.00'), ['banorte', '4321', 15000]);
});
test('correo: ofertas, avisos sin cantidad y otros límites no cuentan', async () => {
  const { leerLinea: L, juntarLineas: J } = await import('../supabase/functions/_comun/lineas.ts'), no = (de, a, t) => assert.equal(L(de, a, t, '2026-04-01'), null, a);
  no('Mercado Pago <no-reply@mercadopago.com.mx>', '¡Tu nuevo límite de $ 8,000 en la tarjeta llegó!', '¡Tu nuevo límite de $ 8,000 ya llegó! ¡Solo queda confirmarlo! Cuando lo aceptes, estará disponible');
  no('RappiCard <rappicard@hello.rappicard.mx>', '¡Tu línea de crédito ha aumentado!', '¡Acepta ya! te ofrecemos un aumento en tu línea de crédito de tu tarjeta hasta $8,000.');
  no('Nu <nu@nu.com.mx>', '¡Tienes un aumento de límite de crédito preaprobado!', 'Acepta tu nuevo límite. Tu tarjeta puede tener un límite de crédito de $9,000.00');
  no('Nu <nu@nu.com.mx>', '¡Recibimos tu pago!', 'Recibimos el pago que hiciste a tu tarjeta de crédito Nu por: $322.68 Esta cantidad ya está disponible en tu línea de crédito.');
  no('Banamex <marketingdir@email.banamex.com>', 'Ofertas', 'Con una línea de crédito aproximada de $45000 ya tendrías tu tarjeta');
  no('Banamex <notificaciones@banamex.com>', 'Línea de crédito definitiva', 'Tu Tarjeta terminación ***111 ya tiene línea de crédito definitiva, comienza a usarla.');
  no('Santander <santander@envio.santander.com.mx>', 'Autorización por encima del límite de crédito', 'Hemos autorizado un cargo por encima del límite de crédito. Autorizamos tu compra por $3,000.00 con tu tarjeta');
  no('Nu <nu@nu.malo.com>', 'Cambiaste el límite de tu tarjeta', 'el nuevo límite de tu tarjeta con terminación 1234 es de $12,300.00');
  assert.deepEqual(J([{ banco: 'nu', num: '1', m: 5, f: '2026-05-01' }], [{ banco: 'nu', num: '1', m: 3, f: '2026-01-01' }]).map((x) => x.m), [5]);
});
test('correo: cuánto te prestaron', async () => {
  const { leerCredito: C, juntarCreditos: J } = await import('../supabase/functions/_comun/creditos.ts');
  const x = C('a@bbva.mx', 'Tu contratación fue exitosa.', 'Tu contratación de CRÉDITO PERSONAL fue exitosa. Monto del crédito: $80,000.00', '2026-01-05T10:00:00');
  assert.equal(x.total, 80000); assert.equal(Object.values(J({}, [x]))[0].total, 80000);
});
test('app: manda lo tuyo hasta que el banco avise algo posterior', () => {
  const vm = require('node:vm'), fs = require('node:fs'), path = require('node:path'), c = vm.createContext({});
  vm.runInContext(`const E = { aj: {}, perfil: { lineas: [{ banco: 'nu', num: '1234', m: 12000, f: '2026-04-01' }, { banco: 'bbva', num: '', m: 20000, f: '2026-08-07' }] } };
    const T = [['NU', 'nu'], ['7788', 'bbva'], ['4021', 'santander']].map(([tj, b]) => ({ tj, b, prod: 'x', tipo: 'Crédito' })), misTarjetas = () => T, bancoDe = (k) => (T.find((x) => x.tj === k) || {}).b;
    const crea = (o, k, v) => o[k] || (o[k] = v), iso = () => '2026-12-23', hoy = () => 0, redondo = (n) => n, esGasto = () => true, cicloTarjeta = () => null, fichaBanco = () => ({}), sinCompras = () => false; E.movs = [];
    ${fs.readFileSync(path.join(__dirname, '../docs/linea.js'), 'utf8').replace("'use strict';", '')}`, c);
  const L = (i) => { const x = vm.runInContext(`lineaDe(T[${i}])`, c); return x && x.m; }, js = (s) => vm.runInContext(s, c);
  assert.deepEqual([L(0), L(1), L(2)], [12000, 20000, null]);
  js("ponerLinea('NU', 9000)"); assert.equal(L(0), 9000);
  js("E.perfil.lineas.push({ banco: 'nu', num: '1234', m: 15000, f: '2027-01-10' })"); assert.equal(L(0), 15000);
  js("ponerLinea('7788', 0)"); assert.equal(L(1), null);
  js("E.aj = {}; T.push({ tj: '9999', b: 'bbva', prod: 'x', tipo: 'Crédito' })"); assert.equal(L(1), null, 'con dos tarjetas del mismo banco no se adivina');
  js("E.perfil.lineas[1].num = '788'"); assert.equal(L(1), 20000);
  assert.equal(js("lineaDe({ tj: 'X', prod: 'debito', tipo: 'Débito' })"), null);
});
test('comprobante de incremento: la de hoy es segura, la nueva es lo que se pidió', async () => {
  const { textoPdf: T, leerIncremento: L, esIncremento: E } = await import('../supabase/functions/_comun/lineas.ts'), z = require('node:zlib');
  const pdf = (s) => { const c = z.deflateSync(Buffer.from(s, 'latin1')); return new Uint8Array(Buffer.concat([Buffer.from(`%PDF-1.3\n4 0 obj << /Filter /FlateDecode /Length ${c.length} >>\nstream\n`), c, Buffer.from('\nendstream\nendobj')])); };
  const t = await T(pdf('BT [ (Se ha recibido tu so) 0.2 (licitud de incremento) ] TJ ET BT [ (**** **** **** 12) -0.1 (34) ] TJ ET BT (\\$) Tj ET'.replace('(\\$) Tj', '[ ($10,0) 0.2 (00.00) ] TJ ET BT [ ($15,000.00) ] TJ')));
  assert.deepEqual(L(t, '2026-02-15T18:00'), { banco: 'santander', num: '1234', m: 10000, f: '2026-02-15', pide: 15000 });
  assert.equal(L('Estado de cuenta **** 1234 $10,000.00 $15,000.00', '2026-02-15'), null);
  assert.equal(E('Santander <notificaciones@notificaciones.santander.com.mx>', 'Documentación Incremento de Línea de Crédito'), true); assert.equal(E('x@malo.com', 'Incremento de Línea de Crédito'), false);
  const a = Date.now(); await T(pdf('BT [' + '('.repeat(3000) + '\\'.repeat(3001))); assert.ok(Date.now() - a < 1500, 'un PDF raro no atora');
});
test('app: el enlace del SAT lleva los tres campos y el final del sello', () => {
  const fs = require('node:fs'), path = require('node:path'), s = fs.readFileSync(path.join(__dirname, '../docs/facturas.js'), 'utf8'), f = require('node:vm').runInNewContext(`const SAT_VERIFICA = 'https://sat/';${s.match(/const urlSat = .*/)[0]} urlSat`);
  assert.equal(f({ uuid: 'A', rfc_emisor: 'B&C', rfc_receptor: 'D', total: 1500, datos: { cf: { fe: 'ab/+cd==' } } }), 'https://sat/default.aspx?id=A&re=B%26C&rr=D&tt=1500.00&fe=ab%2F%2Bcd%3D%3D');
  assert.match(f({ uuid: 'A', total: 1, datos: {} }), /fe=00000000$/);
});
