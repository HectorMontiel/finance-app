const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), vm = require('vm'), path = require('path');
/* Se cargan los archivos reales de la página en un contexto mínimo. */
function cargar(hoyS = '2026-12-23') {
  const nada = () => {}, doc = { addEventListener: nada, querySelector: () => null, documentElement: { classList: { add: nada, remove: nada } } };
  const c = vm.createContext({ console, document: doc, addEventListener: nada, navigator: { userAgent: '' }, location: { hash: '', hostname: 'x' }, localStorage: {}, Intl, setTimeout, URL, crypto, matchMedia: () => ({ matches: false }) });
  const app = fs.readFileSync(path.join(__dirname, '../docs/app.js'), 'utf8');
  const lineas = app.split('\n').filter((l) => /^const (pad|iso|fecha|sumaDias|MESES|MESES_L|DIAS|DIAS_L|fDia|fDiaLargo|fMes|cap|esc|fmtMX2?|suma|esGasto|esIngreso) =/.test(l)).join('\n');
  const lee = (f) => fs.readFileSync(path.join(__dirname, '../docs', f), 'utf8');
  const saca = (s, n) => { const i = s.indexOf(`function ${n}(`); return s.slice(i, s.indexOf('\n}', i) + 2); };
  vm.runInContext(`${lineas}
    const hoy = () => fecha('${hoyS}'); const mesDe = (s) => s.slice(0, 7);
    const mesMas = (k, n) => { const [y, m] = k.split('-').map(Number); const d = new Date(y, m - 1 + n, 1); return d.getFullYear() + '-' + pad(d.getMonth() + 1); };
    const redondo = (v) => Math.round(v * 100) / 100; let REC = []; const recurrentes = () => REC;
    const E = { aj: {}, movs: [] }; const CATS = { otros: { n: 'Sin clasificar', c: '#94a3b8' }, comida: { n: 'Comida', c: '#eb6834' } };
    const gastos = () => []; const fichaTarjeta = (t) => ({ corto: t });
    ${saca(app, 'agrupar')}
    ${['fusionar', 'deudaHoy', 'pagosDeuda'].map((n) => saca(lee('extras.js'), n)).join('\n')}
    ${lee('extras.js').match(/const esMapa = .*/)[0]}
    ${lee('extras.js').match(/const diaEn = .*/)[0]}
    ${lee('informe.js').split('/* En el teléfono')[0].replace("'use strict';", '')}
    this.X = { fusionar, deudaHoy, pagosDeuda, informeDe, E, rec: (r) => { REC = r; } };`, c);
  return c.X;
}
const plano = (x) => JSON.parse(JSON.stringify(x));
test('cambios en dos aparatos: se quedan los dos', () => {
  const { fusionar } = cargar();
  const base = { tema: 'auto', reglas: { a: 'comida', b: 'super' }, metas: [1] };
  assert.deepEqual(plano(fusionar(base, { tema: 'oscuro', reglas: { a: 'salud', b: 'super' }, metas: [1] }, { tema: 'auto', reglas: { a: 'comida', b: 'super', c: 'viajes' }, metas: [1, 2] })), { tema: 'oscuro', reglas: { a: 'salud', b: 'super', c: 'viajes' }, metas: [1, 2] });
  assert.deepEqual(plano(fusionar(base, { tema: 'auto', reglas: { b: 'super' }, metas: [1] }, base)), { tema: 'auto', reglas: { b: 'super' }, metas: [1] });
});
test('un préstamo baja solo cada mes y termina', () => {
  const { deudaHoy } = cargar(), x = { falta: 1000, cuota: 300, dia: 31, al: '2026-01-15' };
  assert.deepEqual(plano(deudaHoy(x, '2026-01-20')), { falta: 1000, pagos: 4, sigue: '2026-01-31', fin: '2026-04-30' });
  assert.deepEqual(plano(deudaHoy(x, '2026-02-28')), { falta: 400, pagos: 2, sigue: '2026-03-31', fin: '2026-04-30' });
  assert.deepEqual(plano(deudaHoy(x, '2026-06-01')), { falta: 0, pagos: 0, sigue: null, fin: null });
});
test('un préstamo que el banco ya avisa no se cuenta dos veces', () => {
  const X = cargar(); X.E.aj.deudas = [{ id: 'd', n: 'Coche', falta: 9000, cuota: 3000, dia: 5, al: '2026-12-20' }];
  assert.deepEqual(plano(X.pagosDeuda('2026-12-23', '2027-02-01').map((p) => [p.f, p.monto, p.van])), [['2027-01-05', 3000, 3]]);
  X.rec([{ monto: 3000, dia: 6 }]); assert.equal(X.pagosDeuda('2026-12-23', '2027-02-01').length, 0);
});
test('el PDF está bien armado', () => {
  const X = cargar();
  X.E.movs = Array.from({ length: 90 }, (_, i) => ({ id: i, f: `2026-12-${String((i % 22) + 1).padStart(2, '0')}`, h: '', m: 100.5, tipo: 'compra', cat: 'comida', nombre: 'Café (señor) \\ niño', g: 'cafe', tj: '1234' }));
  const p = X.informeDe('2026-12'), pos = +p.match(/startxref\n(\d+)/)[1];
  assert.ok(p.startsWith('%PDF-1.4')); assert.equal(p.slice(pos, pos + 4), 'xref');
  p.slice(pos).match(/\d{10} 00000 n/g).forEach((l, i) => assert.ok(p.slice(+l.slice(0, 10)).startsWith(`${i + 1} 0 obj`)));
  assert.ok(+p.match(/\/Count (\d+)/)[1] >= 2); assert.ok([...p].every((c) => c.charCodeAt(0) < 128));
  fs.writeFileSync(path.join(require('os').tmpdir(), 'prueba-informe.pdf'), p, 'latin1');
});
