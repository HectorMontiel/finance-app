const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), vm = require('vm'), path = require('path');
/* Estados de cuenta inventados, con la forma del formato oficial y la de una cuenta de débito. */
const D = path.join(__dirname, '../docs'), lee = (f) => fs.readFileSync(path.join(D, f), 'utf8').replace("'use strict';", ''), nada = () => {};
const c = vm.createContext({ console, document: { addEventListener: nada, querySelector: () => null }, E: { aj: {}, movs: [], tarjetasVistas: [] }, setTimeout, clearTimeout });
vm.runInContext(`${lee('plan.js').match(/const redondo = .*/)[0]}
  ${lee('app.js').split('\n').filter((l) => /^const (pad|iso|fecha|sumaDias|difDias|esc|cap) =/.test(l)).join('\n')}
  const hoy = () => fecha('2026-12-23');${lee('importar.js')}${lee('estado.js').replace(/await import\([^)]*\)/, 'null')}${lee('historial.js').replace(/await import\([^)]*\)/g, 'null')}
  this.X = { leerEstado, leerLista, juntarFilas, tarjetaDe, deRenglones, aRenglones, arreglaNum, E };`, c);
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
  X.E.tarjetasVistas = ['731', '7531']; X.E.movs = [1, 2, 3, 4].map((i) => ({ f: `2026-10-0${i}`, m: i * 11.5, tj: '7531' }));
  assert.equal(X.tarjetaDe('4731', []), '731'); assert.equal(X.tarjetaDe('9999', []), '9999');
  assert.equal(X.tarjetaDe('9999', [1, 2, 3, 4].map((i) => ({ f: `2026-10-0${i + 1}`, m: i * 11.5 }))), '7531');
});
test('números que la imagen lee mal', () => { assert.deepEqual(['S85.00', '$1.234.56', '1,234,56', '-$45.50', '7531'].map(X.arreglaNum), ['$85.00', '$1,234.56', '1,234.56', '-$45.50', '7531']); });
