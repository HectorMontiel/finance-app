const test = require('node:test'), assert = require('node:assert');
/* Avisos inventados con las formas en que escriben los bancos: con rótulos y en frase. Los de Banorte siguen la forma de sus correos públicos. */
const y = '2026-12-10T18:30', mod = () => import('../supabase/functions/_comun/avisos_tj.ts');
const SI = [
  ['a@banorte.com', 'Banorte', 'Le notificamos que se ha registrado un cargo a su cuenta ************4321 , los datos de la operacion son los siguientes: Operacion: COMPRA EN CAFE LUNA CENTRO Fecha y hora de la operacion: 10/Dic 08:14:03 hrs. Fecha de Aplicacion: 10/Dic/2026 Cuenta destino: Importe: $ 63.37 MN Movimiento en su cuenta/autorizacion: 002422 "si recibe dos notificaciones el comercio realiza validaciones en inventarios y montos"', ['debito', '4321', 'compra', 63.37, 'CAFE LUNA CENTRO', '08:14']],
  ['a@banorte.com', 'Banorte', 'La siguiente operación ha sido registrada en Banorte Móvil. Operación: Transferencias Rápidas Fecha de Operación: 10/Dic/2026 Hora de Operación: 11:13:14 horas Cuenta Origen: Cuenta Enlace Personal - *******4321 CLABE o Plástico Destino: - *******9999 Nombre del Beneficiario: LUIS SOTO RFC del Beneficiario: No capturado. Importe: $806.00 MN Comisión: $3.00 MN', ['debito', '4321', 'transferencia', 806, 'LUIS SOTO', '11:13']],
  ['a@inbursa.com', 'Aviso de cargo', 'Estimado cliente: Se realizó un cargo a su Tarjeta de Crédito Inbursa terminación 1212. Comercio: FARMACIA DEL SOL Importe: $245.50 M.N. Fecha: 10/12/2026 Hora: 12:30 Autorización: 123456', ['credito', '1212', 'compra', 245.5, 'FARMACIA DEL SOL', '12:30']],
  ['a@inbursa.com', 'Compra con tu tarjeta', 'Realizaste una compra por $1,250.00 en LIBRERIA NORTE con tu tarjeta de crédito terminación 1212 el 10/12/2026 a las 13:05', ['credito', '1212', 'compra', 1250, 'LIBRERIA NORTE', '13:05']],
  ['a@hsbc.com.mx', 'HSBC Alertas', 'Se realizó una compra con tu Tarjeta de Crédito HSBC terminada en 7788 por $320.00 MXN en TACOS EL REY el 10/12/2026 14:22 hrs.', ['credito', '7788', 'compra', 320, 'TACOS EL REY', '14:22']],
  ['a@mail.hsbc.com.mx', 'Notificación de retiro', 'Se registró un retiro de efectivo en cajero por $500.00 MXN de tu cuenta terminación 6655 el 10/12/2026', ['debito', '6655', 'retiro', 500, 'RETIRO EN CAJERO']],
  ['a@scotiabank.com.mx', 'Scotiabank: Aviso de compra', 'Te informamos que tu Tarjeta de Crédito Scotiabank con terminación *3344 fue utilizada. Se autorizó una compra por $899.00 en ZAPATERIA MODELO el 10 de diciembre de 2026.', ['credito', '3344', 'compra', 899, 'ZAPATERIA MODELO']],
  ['a@welcome.americanexpress.com', 'Compra aprobada', 'Se aprobó un cargo en tu Tarjeta terminación 51003. Establecimiento: HOTEL MAR Monto: $4,300.00 Fecha: 10/12/2026', ['credito', '1003', 'compra', 4300, 'HOTEL MAR']],
  ['a@invex.com', 'Notificación de compra', 'Realizaste una compra en AEROLINEA SUR por $2,100.00 con tu tarjeta de crédito terminación 9080', ['credito', '9080', 'compra', 2100, 'AEROLINEA SUR']],
  ['a@heybanco.com', '¡Compra exitosa!', 'Pagaste $85.00 en HELADOS LUPITA con tu tarjeta de débito terminación 2211', ['debito', '2211', 'compra', 85, 'HELADOS LUPITA']],
  ['a@bancoppel.com', 'BanCoppel te informa', 'Se realizó una compra por $150.00 con tu tarjeta de débito **** 4411 en ABARROTES MARI el día 10/12/2026', ['debito', '4411', 'compra', 150, 'ABARROTES MARI']],
  ['a@bancoazteca.com.mx', 'Notificación de movimiento', 'Recibiste un depósito por $1,000.00 en tu cuenta terminación 5566. Ordenante: LUIS SOTO Fecha: 10/12/2026', ['debito', '5566', 'deposito', 1000, 'LUIS SOTO']],
  ['a@afirme.com', 'Aviso de operación', 'Tipo de operación: Compra Comercio: GASOLINERA NORTE Tarjeta: ****8899 Importe: $700.00 Fecha: 10/12/2026 09:10', ['credito', '8899', 'compra', 700, 'GASOLINERA NORTE', '09:10']],
  ['a@bb.com.mx', 'BanBajío informa', 'Se ha realizado una transferencia a LUIS SOTO por $300.00 desde tu cuenta terminación 1177', ['debito', '1177', 'transferencia', 300, 'LUIS SOTO']],
  ['a@klar.mx', 'Usaste tu tarjeta Klar', 'Hiciste una compra de $99.00 en CINE SOL con tu tarjeta de crédito terminación 6060', ['credito', '6060', 'compra', 99, 'CINE SOL']],
  ['a@banregio.com', 'Consumo con tu tarjeta', 'Se registró un consumo por $410.00 en RESTAURANTE RIO, tarjeta de crédito terminación 7171', ['credito', '7171', 'compra', 410, 'RESTAURANTE RIO']],
];
test('cualquier banco: qué tarjeta, cuánto, dónde y cuándo', async () => {
  const { leerAvisoTj: L, ponerAvisos: P } = await mod();
  for (const [de, a, t, [tipo, num, k, m, c, h]] of SI) { const r = L(`Banco <${de}>`, a, t, y, 'id', 'Ana'); assert.ok(r && r.mov, `${de}: ${a}`); assert.deepEqual([r.tipo, r.num, r.mov.tipo, r.mov.m, r.mov.c, r.mov.f], [tipo, num, k, m, c, '2026-12-10'], t); if (h) assert.equal(r.mov.h, h); assert.ok(!r.mov.extra.revisar, t); const F = P({}, [r]); assert.ok(F[num].banco); assert.equal(r.mov.tj, num); }
});
test('publicidad, rechazos, bloqueos y pagos propios no son gasto', async () => {
  const { leerAvisoTj: L } = await mod(), q = (d, a, t) => { const r = L(`B <${d}>`, a, t, y, 'id', 'Ana'); return r && r.mov; };
  for (const x of [
    ['a@inbursa.com', 'Tienes un crédito preaprobado', 'Tu tarjeta de crédito terminación 1212 tiene un crédito preaprobado por $50,000.00. Solicítalo.'],
    ['a@hsbc.com.mx', 'Gana con tus compras', 'Realiza una compra de $1,000.00 con tu tarjeta de crédito terminación 7788 y participa en el sorteo'],
    ['a@hsbc.com.mx', 'Aviso', 'Tu compra por $320.00 en TACOS con tu tarjeta terminación 7788 fue rechazada'],
    ['a@scotiabank.com.mx', '3 meses sin intereses', 'Compra en LIVERPOOL desde $3,000.00 y paga a meses con tu tarjeta de crédito Scotiabank'],
    ['a@banorte.com', 'Banorte', 'Operación: Pago de Tarjeta de Crédito Otros Bancos Fecha de Operación: 10/Dic/2026 Cuenta Origen: Cuenta - ******4321 Tarjeta Destino: ****9999 Importe: $2,754.00 MN'],
    ['a@banorte.com', 'Banorte', 'La siguiente operación ha sido registrada Operación: Bloqueo de Tarjeta Digital de Débito Cuenta ****4321 $300.00'],
    ['a@liverpool.com.mx', 'Tu compra', 'Gracias por tu compra. Realizaste una compra por $999.00 en Liverpool con tarjeta terminación 1111'],
    ['a@inbursa-avisos.com', 'Compra', 'Realizaste una compra por $1,250.00 en LIBRERIA con tu tarjeta de crédito terminación 1212'],
    ['a@bb.com.mx', 'Pago en línea', 'Le notificamos que usted ha girado instrucciones para realizar el siguiente pago: Pago en linea Fecha de operacion: 2026-12-10 Servicio: GOBIERNO Concepto: Pago Importe: $587.00 Moneda: MXN Forma de pago: Tarjeta credito'],
    ['a@openbank.mx', 'Código', 'Tu código de seguridad para la compra por $500.00 en TIENDA con tarjeta terminación 1212 es 123456'],
  ]) assert.equal(q(...x) || null, null, x[1] + ' ' + x[2]);
  const n = L('B <a@banorte.com>', 'Banorte', 'La siguiente operación ha sido registrada en Banorte Móvil Operación: Activación de Tarjeta Digital asociada a tu Cuenta de Débito Fecha de Operación: 10/Dic/2026 Cuenta Asociada: CUENTA ENLACE PERSONAL ****4321 Monto Máximo acumulado por día: $300.00 MN', y, 'id'); assert.deepEqual([n.tipo, n.num, n.mov], ['debito', '4321', undefined]);
});
test('un banco que cobra con la tarjeta de otro no crea la suya', async () => {
  const { sinAjenas: A } = await mod(), x = { banco: 'afirme', tipo: 'credito', num: '8899', visto: '2026-12-10', ajena: true };
  assert.equal(A({ 8899: { banco: 'nu', tipo: 'credito', n: 'x' } }, [x]).length, 0); assert.equal(A({}, [x], ['8899']).length, 0); assert.equal(A({ 8899: { banco: 'afirme', tipo: 'credito', n: 'x' } }, [x]).length, 1);
});
test('lo que no dice si es crédito o débito no cambia lo que ya se sabía', async () => {
  const { ponerAvisos: P } = await mod(), v = { visto: '2026-12-10' };
  assert.equal(P({ 8899: { banco: 'afirme', tipo: 'debito', n: 'Débito' } }, [{ banco: 'afirme', tipo: 'credito', quiza: true, num: '8899', ...v }])['8899'].tipo, 'debito');
  const F = P({ 8899: { banco: 'afirme', tipo: 'credito', n: 'Crédito' } }, [{ banco: 'afirme', tipo: 'debito', num: '8899', ...v }]); assert.deepEqual([Object.keys(F).length, F['8899'].tipo, F['8899'].n], [1, 'debito', 'Débito']);
});
test('todos los emisores tienen nombre en la app', async () => {
  const { EMISORES } = await import('../supabase/functions/_comun/dominios.ts'), s = require('fs').readFileSync(__dirname + '/../docs/tarjetas.js', 'utf8'), N = new Function(s.match(/const BANCOS_N = \{[\s\S]*?\};/)[0] + 'return BANCOS_N')();
  assert.deepEqual(Object.keys(EMISORES).filter((k) => !N[k]), []);
  const D = Object.values(EMISORES).flat(); assert.equal(new Set(D).size, D.length);
});
test('mandar dinero no es comprar, lo llame como lo llame el banco', async () => {
  const { leerCualquiera: Q } = await import('../supabase/functions/_comun/cualquiera.ts');
  const op = (o, x = '') => { const r = Q('Banorte', `La siguiente operación ha sido registrada: Operación: ${o} Fecha de Operación: 10/Dic/2026 Hora de Operación: 14:19:00 horas Cuenta Origen: ************4321 ${x}Importe: $6,000.00 MN Fecha de Aplicación: 2026-12-10`, y); return r && [r.tipo, r.c, r.dest || '', r.pagoTj ? 'pago' : '']; };
  for (const [o, x, e] of [
    ['COMPRA ORDEN DE PAGO SPEI', '', ['transferencia', 'TRANSFERENCIA', '', '']],
    ['CARGO ORDEN DE PAGO SPEI', '', ['transferencia', 'TRANSFERENCIA', '', '']],
    ['ORDEN DE PAGO SPEI', '', ['transferencia', 'TRANSFERENCIA', '', '']],
    ['ABONO ORDEN DE PAGO SPEI', '', ['deposito', 'DEPÓSITO', '', '']],
    ['ORDEN DE PAGO SPEI RECIBIDA', '', ['deposito', 'DEPÓSITO', '', '']],
    ['TRASPASO ENTRE CUENTAS PROPIAS', '', ['transferencia', 'ENTRE MIS CUENTAS', '', '']],
    ['PAGO POR TRANSFERENCIA', 'CLABE Destino: ****9876 ', ['transferencia', 'CUENTA ·9876', '9876', '']],
    ['TRANSFERENCIA SPEI', 'Banco destino: NU MEXICO CLABE destino: ****9876 ', ['transferencia', 'NU MEXICO ·9876', '9876', '']],
    ['CARGO POR PAGO CONCENTRACION', '', ['compra', 'PAGO DE SERVICIOS', '', '']],
    ['COMPRA EN SPEISHOP CENTRO', '', ['compra', 'SPEISHOP CENTRO', '', '']],
    ['PAGO DE TARJETA DE CREDITO', '', null],
    ['DEVOLUCION DE COMPRA', 'Comercio: ZAPATERIA MODELO ', ['deposito', 'DEVOLUCION ZAPATERIA MODELO', '', '']],
    ['RETIRO EN CAJERO', '', ['retiro', 'RETIRO EN CAJERO', '', '']],
  ]) assert.deepEqual(op(o, x), e, o);
  const f = (t, a = 'Aviso') => { const r = Q(a, t, y); return r && [r.tipo, r.m]; };
  assert.deepEqual(f('Se realizó un cargo por SPEI de $1,500.00 M.N. a su cuenta terminación 1212 el 10/12/2026'), ['transferencia', 1500]);
  assert.deepEqual(f('Se realizó una transferencia SPEI recibida por $1,500.00 M.N. en su cuenta terminación 1212 el 10/12/2026'), ['deposito', 1500]);
  assert.deepEqual(f('Se realizó una compra por $1,500.00 en TACOS con tu tarjeta terminación 1212. Consulta nuestra política de devolucion', 'Compra'), null);
});
