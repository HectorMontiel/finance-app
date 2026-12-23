const test = require('node:test'), assert = require('node:assert');
/* Textos con la forma real de los avisos; montos, terminaciones y nombres inventados. */
const mod = () => import('../supabase/functions/_comun/avisos_tj.ts'), NU = 'Nu <nu@nu.com.mx>', MP = 'Mercado Pago <no-responder@mercadopago.com.mx>', y = '2026-12-11T02:00';
test('estado de cuenta: tarjeta, corte, límite y deuda', async () => {
  const { leerAvisoTj: L } = await mod();
  assert.deepEqual(L(NU, 'Ya está disponible el estado de cuenta de tu tarjeta de crédito Nu 🙂', 'Hola, Ana: Ya puedes consultar el estado de cuenta de tu tarjeta de crédito Nu con fecha límite de pago del 21 de diciembre . Como este mes tu saldo a pagar es menor a $10.00 , podrás', y), { banco: 'nu', visto: '2026-12-11', tipo: 'credito', al: '2026-12-11', corte: 11, vence: '2026-12-21', dias: 10, pagar: 0 });
  const n = L(NU, 'Ya está disponible el estado de cuenta de tu Tarjeta de Crédito Nu', 'Tu fecha límite de pago es el 23 de noviembre. Recuerda', '2026-11-11T02:27'); assert.equal(n.vence, '2026-11-23'); assert.ok(!('pagar' in n));
  const m = L(MP, 'Ya puedes pagar tu tarjeta de crédito', 'Tu tarjeta hizo corte en octubre. Tarjeta de crédito Tu tarjeta hizo corte y ya puedes pagarla Vence el 19 de octubre $ 735, Evita acumular intereses', '2026-10-08T12:00'); assert.deepEqual([m.corte, m.vence, m.dias, m.pagar], [8, '2026-10-19', 11, 735]);
  assert.equal(L(MP, 'Tu tarjeta hizo corte y no tienes nada que pagar', 'Tarjeta de crédito ¡Estás al día!', y).pagar, 0);
  const p = L('Banco Plata <Plata@bancoplata.mx>', 'Ya puedes ver tu estado de cuenta', 'Tu estado de cuenta del 7 de noviembre al 7 de diciembre está listo. Por ahora, no tienes ningún pago pendiente. tarjeta de crédito Plata', '2026-12-08T08:00'); assert.deepEqual([p.banco, p.corte, p.pagar], ['plata', 7, 0]);
  const r = L('RappiCard <no-reply@mailing.rappicard.com.mx>', 'Tu estado de cuenta ya está disponible', 'Detalles Tipo de transacción Tarjeta Pago mínimo Pago para no generar intereses Fecha límite de pago Fecha y hora Folio Estado de cuenta 4455 $ 120.00 $ 980.50 31 ago 2026 11 agosto 2026 - 17:17', '2026-08-11T12:00'); assert.deepEqual([r.num, r.vence, r.pagar], ['4455', '2026-08-31', 980.5]);
  assert.equal(L('Spin <noresponder@spinbyoxxo.com.mx>', 'Tu estado de cuenta Spin by OXXO noviembre', 'Ya puedes consultar tus movimientos.', y).tipo, 'debito');
});
test('la publicidad, lo rechazado y los imitadores no crean tarjetas', async () => {
  const { leerAvisoTj: L } = await mod();
  for (const [d, a, t] of [['Nu <nu@malo.com>', 'Ya está disponible el estado de cuenta de tu tarjeta de crédito', 'tarjeta de crédito'], ['M <comunicaciones@info.mercadopago.com.mx>', '¡Este Buen Fin tu Tarjeta de Crédito Mercado Pago te espera!', 'tarjeta de crédito'], ['R <rappicard@hello.rappicard.mx>', 'Tu tarjeta evoluciona con Banorte', 'tarjeta de crédito'], ['A <mkt@clientes.xxi-banorte.com>', 'Prepárate para recibir tu Estado de Cuenta', ''], [MP, 'Pago rechazado en TIENDA', 'Tarjeta Mercado Pago Crédito **** 1105'], [NU, 'Solicita tu tarjeta de crédito', 'x'], [NU, 'Obtén premios con tu tarjeta', 'x'], ['Santander <a@santander.com.mx>', 'Tu estado de cuenta', 'tarjeta de crédito']]) assert.equal(L(d, a, t, y, 'i', 'Ana'), null, a);
});
test('pagos, compras y transferencias', async () => {
  const { leerAvisoTj: L } = await mod();
  assert.deepEqual(L(NU, '¡Recibimos tu pago!', 'Recibimos el pago que hiciste a tu tarjeta de crédito Nu por: $1970.62 Esta cantidad ya está disponible', y).pagado, { f: '2026-12-11', m: 1970.62 });
  const c = L('Mercado Pago <info@mercadopago.com>', 'Pago aprobado en CAFE LUNA', 'Le compraste a CAFE LUNA Tu pago fue aprobado Pagaste $ 100 Tarjeta Mercado Pago Crédito **** 1234 1 mes de $ 100', y, 'z', 'Ana'); assert.deepEqual([c.num, c.mov.m, c.mov.c, c.mov.tipo], ['1234', 100, 'CAFE LUNA', 'compra']);
  assert.equal(L('Mercado Pago <info@mercadopago.com>', 'Pago aprobado en CAFE LUNA', 'Pagaste $ 100 Visa terminada en 9999', y, 'z', 'Ana'), null);
  const s = (q) => L(NU, 'Tu transferencia fue exitosa', `Detalles Monto: $2,007.96 Fecha: 15/SEP/2026 Hora: 19:52 Folio: X Nombre: ${q} Entidad: SANTANDER CLABE: ••••1234`, y, 'z', 'Ana López');
  assert.deepEqual([s('Taller Ruiz').mov.m, s('Taller Ruiz').mov.tipo, s('Taller Ruiz').mov.c], [2007.96, 'transferencia', 'TALLER RUIZ']); assert.equal(s('Ana Lopez').mov.extra.yo, '1'); assert.equal(s('Ana Torres').mov.extra.yo, undefined, 'otra Ana sí es gasto'); assert.equal(s('Taller Ruiz').mov.extra.yo, undefined);
  assert.equal(L(NU, '¡Recibiste una transferencia!', 'Hola, Ana: LUIS SOTO hizo una transferencia a tu Cuenta Nu por: Monto: $500.00 Fecha', y, 'z', 'Ana').mov.tipo, 'deposito');
});
test('una sola tarjeta por banco: la terminación se le suma, no crea otra', async () => {
  const { leerAvisoTj: L, ponerAvisos: P } = await mod(), nu = { NU: { banco: 'nu', tipo: 'credito', n: 'Crédito' } };
  const F = P(nu, [{ banco: 'nu', tipo: 'credito', num: '5820', visto: '2026-04-01' }, { banco: 'nu', tipo: 'credito', visto: '2026-12-11', al: '2026-12-11', corte: 11, pagar: 0 }, { banco: 'nu', tipo: 'debito', visto: '2026-12-01' }]);
  assert.deepEqual(Object.keys(F).sort(), ['NU', 'NUDEB']); assert.equal(F.NU.num, '5820'); assert.equal(F.NU.corte, 11);
  const G = P(F, [{ banco: 'nu', tipo: 'credito', visto: '2026-11-11', al: '2026-11-11', corte: 9, pagar: 50 }]); assert.equal(G.NU.corte, 11, 'uno viejo no pisa');
  assert.ok(!('pagar' in P(F, [{ banco: 'nu', tipo: 'credito', visto: '2027-01-11', al: '2027-01-11', corte: 11 }]).NU));
  const c = L('Mercado Pago <info@mercadopago.com>', 'Pago aprobado en X', 'Pagaste $ 10 Tarjeta Mercado Pago Crédito **** 1234', y, 'z', 'Ana'); assert.deepEqual(Object.keys(P({}, [c])), ['1234']); assert.equal(c.mov.tj, '1234');
});
test('se guardan todos los pagos que confirmó el banco, sin repetir', async () => {
  const { ponerAvisos: P } = await mod(), a = (f, m) => ({ banco: 'nu', tipo: 'credito', visto: f, pagado: { f, m } });
  const F = P(P({}, [a('2026-12-22', 339), a('2026-11-20', 500)]), [a('2026-12-22', 339)]); assert.deepEqual(F.NU.pagos, [{ f: '2026-11-20', m: 500 }, { f: '2026-12-22', m: 339 }]); assert.equal(F.NU.pagado.m, 339);
});
