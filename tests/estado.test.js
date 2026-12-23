const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), vm = require('vm'), path = require('path');
/* Estados de cuenta inventados, con la forma del formato oficial y la de una cuenta de débito. */
const D = path.join(__dirname, '../docs'), lee = (f) => fs.readFileSync(path.join(D, f), 'utf8').replace("'use strict';", ''), nada = () => {};
const c = vm.createContext({ console, document: { addEventListener: nada, querySelector: () => null }, E: { aj: {}, movs: [], tarjetasVistas: [] }, setTimeout, clearTimeout });
vm.runInContext(`${lee('plan.js').match(/const redondo = .*/)[0]}
  ${lee('app.js').split('\n').filter((l) => /^const (pad|iso|fecha|sumaDias|difDias|esc|cap|mesDe|mesMas) =/.test(l)).join('\n')}
  const hoy = () => fecha('2026-12-23');${lee('importar.js')}${lee('estado.js').replace(/await import\([^)]*\)/, 'null')}${lee('lector.js')}${lee('creditos.js')}${lee('historial.js').replace(/await import\([^)]*\)/g, 'null')}
  ${lee('tarjetas.js').match(/^function mismaTj.*/m)[0]}
  this.X = { mismoEstado, mismaCuenta, destino, conClave, leerEstado, leerLista, juntarFilas, tarjetaDe, deRenglones, aRenglones, arreglaNum, E };`, c);
const { X } = c, plano = (x) => JSON.parse(JSON.stringify(x));
/* «texto@x» o «texto>x» (pegado a la derecha) → renglones con posición */
const R = (t) => t.trim().split('\n').map((l) => l.split('|').map((s) => { const m = s.trim().match(/^(.*?)(?:([@>])(\d+))?$/), w = m[1].length * 5, x = +(m[3] || 40); return m[2] === '>' ? { s: m[1], x: x - w, x2: x } : { s: m[1], x, x2: x + w }; }));
const TC = R(`BBVA México
Número de tarjeta: 4152 3131 0000 3579
Periodo: 05-oct-2026 al 04-nov-2026
Fecha de corte: 04-nov-2026
Fecha límite de pago: martes, 24-nov-2026
Límite de crédito: $45,000.00
COMPRAS Y CARGOS DIFERIDOS A MESES SIN INTERESES
12-sep-2026@40|LIVERPOOL@110|$6,000.00>330|$4,000.00>410|$1,000.00>480|2 de 6>530|0.00%>570
CARGOS, ABONOS Y COMPRAS REGULARES (NO A MESES)
05-oct-2026@40|06-oct-2026@120|OXXO TLALPAN ABC010203XY9@200|+@490|$50.00>560
05-oct-2026@40|06-oct-2026@120|OXXO TLALPAN@200|+@490|$50.00>560
07-oct-2026@40|08-oct-2026@120|WALMART EXPRESS@200|+ $1,200.50>560
CIUDAD DE MEXICO@200
09-oct-2026@40|09-oct-2026@120|SU PAGO GRACIAS SPEI@200|-@490|$3,000.00>560
10-oct-2026@40|11-oct-2026@120|DEVOLUCION AMAZON@200|- $99.00>560
Total cargos@330|+ $1,300.50>560
Total abonos@330|- $3,099.00>560
NOTAS ACLARATORIAS
05-nov-2026 podrás pagar $100.00`);
test('tarjeta de crédito: compras, meses, abonos y total', () => {
  const e = X.leerEstado(TC);
  assert.deepEqual([e.banco, e.tj, e.credito, e.ini, e.fin, e.corte, e.limite, e.aPagar, e.pagos, e.cuadra], ['bbva', '3579', true, '2026-10-05', '2026-11-04', 4, 45000, 20, 1, true]);
  assert.deepEqual(plano(e.filas.map((x) => [x.f, x.c, x.m, x.tipo, x.msi || 0])), [['2026-09-12', 'LIVERPOOL', 6000, 'compra', 6], ['2026-10-05', 'OXXO TLALPAN', 50, 'compra', 0], ['2026-10-05', 'OXXO TLALPAN', 50, 'compra', 0], ['2026-10-07', 'WALMART EXPRESS', 1200.5, 'compra', 0], ['2026-10-10', 'DEVOLUCION AMAZON', 99, 'deposito', 0]]);
});
test('si falta un renglón, avisa que no cuadra', () => { assert.equal(X.leerEstado(TC.filter((r) => !r.some((x) => /WALMART/.test(x.s)))).cuadra, false); });
const DEB = R(`BBVA Estado de Cuenta
No. de Cuenta 0123456794
Periodo DEL 05/12/2025 AL 04/01/2026
Saldo Anterior $10,000.00
Detalle de Movimientos Realizados
OPER@40|LIQ@80|DESCRIPCION@120|CARGOS>380|ABONOS>450|OPERACION>515|LIQUIDACION>575
06/DIC@40|06/DIC@80|PAGO CUENTA DE TERCERO@120|500.00>380|9,500.00>515|9,500.00>575
0098765432 BNET renta@120
15/DIC@40|15/DIC@80|SPEI RECIBIDO@120|12,000.00>450|21,500.00>515|21,500.00>575
20/DIC@40|20/DIC@80|RETIRO CAJERO AUTOMATICO@120|1,000.00>380
02/ENE@40|02/ENE@80|SPOTIFY@120|129.00>380|20,371.00>515|20,371.00>575
TOTAL IMPORTE CARGOS@40|1,629.00>200
TOTAL IMPORTE ABONOS@40|12,000.00>200`);
test('cuenta de débito: columnas, saldo y cambio de año', () => {
  const e = X.leerEstado(DEB);
  assert.deepEqual([e.tj, e.credito, e.cuadra], ['6794', false, true]);
  assert.deepEqual(plano(e.filas.map((x) => [x.f, x.m, x.tipo])), [['2025-12-06', 500, 'transferencia'], ['2025-12-15', 12000, 'deposito'], ['2025-12-20', 1000, 'retiro'], ['2026-01-02', 129, 'compra']]);
});
test('lista pegada: fecha arriba, abajo o en el mismo renglón', () => {
  const esp = [['2026-12-12', 'OXXO', '-45.00'], ['2026-12-12', 'Uber', '-98.50'], ['2026-12-11', 'Cine', '-150.00']];
  assert.deepEqual(plano(X.leerLista('12 dic\nOXXO\n-$45.00\nUber\n-$98.50\n11 dic\nCine -$150.00')), esp);
  assert.deepEqual(plano(X.leerLista('OXXO\n-$45.00\n12 dic 2026, 13:20\nUber\n-$98.50\n12 dic 2026\nCine\n-$150.00\n11 dic 2026')), esp);
  assert.deepEqual(plano(X.leerLista('12/12/2026 OXXO -$45.00\n12/12/2026 Uber -$98.50\n11/12/2026 Cine -$150.00')), esp);
  assert.deepEqual(plano(X.leerLista('hola\nqué tal $5.00')), []);
});
test('captura con varios movimientos bajo la misma fecha', () => {
  const e = X.deRenglones(R('Movimientos\n12 dic 2026\nStarbucks@40|-$85.00>560\nCompra\nUber@40|-$123.45>560\nCompra\n11 dic 2026\nOXXO@40|-$45.50>560'), '');
  assert.deepEqual(plano(e.filas.map((x) => [x.f, x.c, x.m])), [['2026-12-12', 'Starbucks', 85], ['2026-12-12', 'Uber', 123.45], ['2026-12-11', 'OXXO', 45.5]]);
});
test('dos meses con la misma compra a meses la cuentan una vez; dos cafés iguales siguen siendo dos', () => {
  const m = { f: '2026-09-12', m: 6000, tipo: 'compra', c: 'LIVERPOOL', tj: '3579', msi: 6 }, k = { f: '2026-10-05', m: 50, tipo: 'compra', c: 'OXXO', tj: '3579' };
  assert.equal(X.juntarFilas([[m, k, k], [m]]).length, 3);
});
test('la tarjeta se reconoce por sus números o porque ya tengo esas compras', () => {
  X.E.tarjetasVistas = ['731', '4021']; X.E.movs = [1, 2, 3, 4].map((i) => ({ f: `2026-10-0${i}`, m: i * 11.5, tj: '4021' }));
  assert.equal(X.tarjetaDe('4731', []), '731'); assert.equal(X.tarjetaDe('9999', []), '9999');
  assert.equal(X.tarjetaDe('9999', [1, 2, 3, 4].map((i) => ({ f: `2026-10-0${i + 1}`, m: i * 11.5 }))), '4021');
});
test('números que la imagen lee mal', () => { assert.deepEqual(['S85.00', '$1.234.56', '1,234,56', '-$45.50', '4021'].map(X.arreglaNum), ['$85.00', '$1,234.56', '1,234.56', '-$45.50', '4021']); });

/* Nu, diseño con saldos del periodo: totales, tipo de cambio y letra chica que antes se tomaban por compras. Datos inventados. */
const NU = R(`Nu México Financiera, S.A. de C.V., S.F.P.
ANA PRUEBA LOPEZ
Periodo: 12 NOV 2025 - 11 DIC 2025 (30 días)
Fecha de corte: 11 DIC 2025
Fecha límite de pago: 21 DIC 2025
Límite de crédito $4,500.00
Tu compra más grande@40|$240.00>560
RESUMEN DE TRANSACCIONES MONTOS EN PESOS MEXICANOS@40|$1,000.00>560
Compras@40|$413.00>560
Pagos a tu tarjeta en el periodo@40|- $1,000.00>560
Saldo total del periodo@40|$963.00>560
Saldo inicial del periodo (NOV 2025)@40|$1,000.00>560
13 NOV@40|Restaurante@110|SIR LANCE@200|$114.00>560
15 NOV@40|Servicio@110|STEAMGAMES.COM@200|$59.00>560
$3.20 USD Tipo de cambio (MXN 1.00 = $1)@200|$59.00>560
20 NOV@40|¡Muchas gracias! Pago a tu tarjeta de crédito@110|- $1,000.00>560
22 NOV@40|Ajuste Abono por plan de pagos fijos@110|- $500.00>560
22 NOV@40|Otros Plan de pagos fijos Noviembre - 1/2@110|$260.00>560
24 NOV@40|Otros@110|Mercadopago Tienda - 1/3@200|$200.00>560
02 DIC@40|Supermercado@110|OXXO UNO@200|$240.00>560
05 DIC@40|Otros@110|Devolución@200|$30.00>560
11 DIC@40|Ajuste Aumentaste tu límite de crédito@110|$300.00>560
11 DIC@40|Ajuste@110|Ajuste de intereses@200|$620.00>560
Saldo final del periodo@40|$963.00>560
SALDO A MESES CON O SIN INTERESES MONTOS EN PESOS MEXICANOS
24 NOV@40|Mercadopago Tienda@110|$600.00>330|0%>370|1/3>410|$200.00>480|$400.00>560
22 NOV@40|Plan de pagos fijos Noviembre@110|$520.00>330|59.40%>370|1/2>410|$260.00>480|$260.00>560
Saldo total pendiente a meses@40|$660.00>560
11 DIC 2025 En Nu usamos como el cambio oficial que emite Mastercard@40|$660.00>560`);
test('Nu: sólo compras de verdad, con su año, y cuadra con el saldo', () => {
  const e = X.deRenglones(NU, '');
  assert.deepEqual([e.banco, e.tj, e.fin, e.pagos, e.plan, e.cuadra, e.limite], ['nu', '', '2025-12-11', 1, 2, true, 4500]);
  assert.deepEqual(plano(e.filas.map((x) => [x.f, x.c, x.m, x.tipo, x.msi || 0])), [['2025-11-13', 'SIR LANCE', 114, 'compra', 0], ['2025-11-15', 'STEAMGAMES.COM', 59, 'compra', 0], ['2025-12-02', 'OXXO UNO', 240, 'compra', 0], ['2025-12-05', 'Devolución', 30, 'deposito', 0], ['2025-12-11', 'Ajuste de intereses', 620, 'compra', 0], ['2025-11-24', 'Mercadopago Tienda', 600, 'compra', 3]]);
});
test('un estado de cuenta nunca se lee como lista: los totales no son compras', () => {
  const e = X.deRenglones(R('Banco Raro Estado de cuenta\nFecha de corte 11 DIC 2025\nLímite de crédito $4,500.00\nPago mínimo $50.00\n11 DIC@40|Tienda@110|$20.00>560\nSaldo anterior $1.00\nIntereses a pagar $88.00\nSaldo total $963.00'), '');
  assert.deepEqual(plano(e.filas.map((x) => x.m)), [20]);
});
test('sin número de tarjeta: va a la de su banco o a una nueva, nunca a la de otro', () => {
  Object.assign(X.E, { tarjetasVistas: ['4321'], movs: [], perfil: { tarjetas_banco: { 4321: { banco: 'santander' } } } });
  const r = X.conClave(X.deRenglones(NU, '')); assert.equal(r.filas[0].tj, '#NU');
  assert.equal(X.destino('#NU', r, r.filas, '4321'), 'NU');
  X.E.tarjetasVistas.push('1234'); X.E.perfil.tarjetas_banco[1234] = { banco: 'nu' }; assert.equal(X.destino('#NU', r, r.filas, ''), '1234');
});

/* Tarjeta con mensualidades, ajustes y compras en la misma lista (Nu 2021-2023 y parecidos). Datos inventados. */
const VIEJO = (banco, dif = 0, compras = '$474.00') => R(`${banco}
Este es tu estado de cuenta de enero
Periodo@118|11 DIC - 11 ENE (31 días)@173
Fecha de corte@118|11 ENE 2023@212
Fecha límite de pago@118|23 ENE 2023@244
Tu compra más grande fue de $300 en Zapatos@115
ANA PRUEBA LOPEZ@145
TARJETA: 5267 •••• •••• 1111@145
Límite de crédito@93|Compras y retiros del periodo $474.00@260
$4,500@93|Compras a meses $200.00@260
RESUMEN DE TRANSACCIONES@40|MONTOS EN PESOS MEXICANOS@378
Saldo al corte del periodo anterior (DIC 2022)@95|$1,000.00>560
Pagos a tu tarjeta en el periodo@95|- $700.00>560
Compras@95|${compras}>560
Abonos y devoluciones@95|- $50.00>560
Retiros de efectivo@95|$0.00>560
Intereses de saldo revolvente@95|$30.00>560
Intereses de saldo a meses@95|$20.00>560
IVA@95|$8.00>560
Saldo total del periodo@95|$${(958.8 + dif).toFixed(2)}>560
TRANSACCIONES@40|DE 11 DIC A 11 ENE (31 DÍAS)@149|MONTOS EN PESOS MEXICANOS@378
11 DIC@97|Otros@171|Plan de pagos fijos agosto - 2/6@262|$200.00>560
19 DIC@97|¡Muchas gracias!@171|Pago a tu tarjeta de crédito@262|- $700.00>560
20 DIC@97|Ropa@171|Zapatos Prueba@262|$300.00>560
Cambio (USD 1.00 = $20.00)@275|USD 15.00>560
24 DIC@97|Otros@171|Tienda Prueba@262|$124.00>560
02 ENE@97|Devolución@273|- $50.00>560
05 ENE@97|Transporte@171|Viaje Prueba@262|$50.00>560
11 ENE@97|Ajuste@171|Ajuste de impuestos@262|$4.80>560
11 ENE@97|Ajuste@171|Ajuste de intereses@262|$30.00>560
Saldo final del periodo@262|$${(958.8 + dif).toFixed(2)}>560
SALDO A MESES CON O SIN INTERESES@40|MONTOS EN PESOS MEXICANOS@378
11 DIC@48|Plan de pagos ... agosto@103|$1,200.00@257|59.00%@320|2/6@372|$200.00@418|$800.00>560
Saldo total pendiente a meses@242|$800.00>560
Costo Anual Total (CAT) sin IVA@106|95.6%>560`);
const NUV = 'NU BN Servicios México S.A. de C.V.\nayuda@nu.com.mx';
test('mensualidades y ajustes mezclados: sólo compras reales, con su periodo, de Nu o de cualquier banco', () => {
  for (const [b, k] of [[NUV, 'nu'], ['Banorte', 'banorte'], ['Stori', 'stori'], ['Un banco nuevo', '']]) {
    const e = X.deRenglones(VIEJO(b), '');
    assert.deepEqual([b, e.banco, e.tj, e.ini, e.fin, e.cuadra, e.pagos, e.limite], [b, k, '1111', '2022-12-11', '2023-01-11', true, 1, 4500]);
    assert.deepEqual(plano(e.filas.map((x) => `${x.f} ${x.m} ${x.tipo[0]}`)), ['2022-12-20 300 c', '2022-12-24 124 c', '2023-01-02 50 d', '2023-01-05 50 c', '2023-01-11 4.8 c', '2023-01-11 30 c'], b);
  }
});
test('intereses que el banco cobra sin renglón: cuadra por concepto; si no caben o falta una compra, no', () => {
  const e = X.deRenglones(VIEJO(NUV, 23.2), ''); assert.equal(e.cuadra, true); assert.deepEqual(plano(e.filas[e.filas.length - 1]), { f: '2023-01-11', h: '', m: 23.2, tipo: 'compra', c: 'Intereses e IVA', tj: '1111' });
  assert.equal(X.deRenglones(VIEJO(NUV, 90), '').cuadra, false); assert.equal(X.deRenglones(VIEJO(NUV, 23.2, '$494.00'), '').cuadra, false);
});
test('el mismo estado en dos correos cuenta una vez; plástico nuevo, misma cuenta', () => {
  const a = X.conClave(X.deRenglones(VIEJO(NUV), '')), b = X.conClave(X.deRenglones(VIEJO(NUV), 'otro.pdf')); assert.ok(X.mismoEstado(a, b)); assert.ok(!X.mismoEstado(a, { ...b, fin: '2023-02-11' }));
  const E1 = { credito: true, banco: 'nu', cuadra: true, tj: '1111', ini: '2022-12-11', fin: '2023-01-11', saldos: [1000, 958.8] }, E2 = { ...E1, tj: '2222', ini: '2023-01-11', fin: '2023-02-11', saldos: [[958.79], [300]] };
  assert.equal(X.mismaCuenta([E2, E1])('1111'), '2222'); assert.equal(X.mismaCuenta([E1, { ...E2, saldos: [500, 300] }])('1111'), '1111'); assert.equal(X.mismaCuenta([E1, { ...E2, banco: 'bbva' }])('1111'), '1111');
  Object.assign(X.E, { tarjetasVistas: ['NU'], movs: [], perfil: { tarjetas_banco: { NU: { banco: 'nu', num: '2222' } } } }); assert.equal(X.destino('2222', E2, [], ''), 'NU');
});
