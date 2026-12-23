const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), vm = require('vm'), path = require('path');
const { DEB, CRE, mundo, danar, azar, iso, r2 } = require('./bancos.sim.js');
const Dd = path.join(__dirname, '../docs'), lee = (f) => fs.readFileSync(path.join(Dd, f), 'utf8').replace("'use strict';", ''), nada = () => {};
const c = vm.createContext({ console, document: { addEventListener: nada, querySelector: () => null }, E: { aj: {}, movs: [], tarjetasVistas: [] }, setTimeout, clearTimeout });
vm.runInContext(`${lee('plan.js').match(/const redondo = .*/)[0]}
  ${lee('app.js').split('\n').filter((l) => /^const (pad|iso|fecha|sumaDias|difDias|esc|cap|mesDe|mesMas) =/.test(l)).join('\n')}
  const hoy = () => fecha('2026-12-23');${lee('importar.js')}${lee('estado.js').replace(/await import\([^)]*\)/, 'null')}${lee('lector.js')}${lee('creditos.js')}${lee('historial.js').replace(/await import\([^)]*\)/g, 'null')}
  this.X = { deRenglones, aRenglones };`, c);
const { X } = c, N = +process.env.SIM || 25;
/* Lo que debe salir, sin pagos de la tarjeta (no son ingreso) y con las compras a meses completas. */
const debe = (w) => [...w.L.filter((x) => !(w.credito && x.ab && /PAGO/.test(x.c))).map((x) => `${iso(x.d)} ${x.v.toFixed(2)} ${x.ab ? '+' : '-'}`), ...(w.meses || []).map((m) => `${iso(m.d)} ${m.v.toFixed(2)} -`)].sort();
const salio = (e) => [...e.filas].map((x) => `${x.f} ${x.m.toFixed(2)} ${x.tipo === 'deposito' ? '+' : '-'}`).sort();
const dif = (a, b) => { const B = [...b]; return a.filter((x) => { const i = B.indexOf(x); if (i >= 0) { B.splice(i, 1); return false; } return true; }); };
const NOM = { bbva: 'bbva', banamex: 'banamex', santander: 'santander', banorte: 'banorte', hsbc: 'hsbc', scotiabank: 'scotiabank', inbursa: 'inbursa', hey: 'hey', afirme: 'afirme', amex: 'amex', invex: 'invex', stori: 'stori', klar: 'klar', plata: 'plata', rappi: 'rappi', nuCuenta: 'nu', mercadopago: 'mercadopago', spin: 'spin', uala: 'uala', azteca: 'azteca', bancoppel: 'bancoppel', banbajio: 'banbajio', liverpool: 'liverpool' };
for (const [tipo, G] of [['cuenta', DEB], ['tarjeta', CRE]]) for (const [n, f] of Object.entries(G)) test(`${tipo} ${n}: exacto y cuadra con el banco`, () => {
  for (let i = 1; i <= N; i++) {
    const w = mundo(i * 7919 + n.length * 31, tipo === 'tarjeta'), e = X.deRenglones(X.aRenglones(f(w)), ''), a = debe(w), b = salio(e);
    assert.deepEqual({ i, faltan: dif(a, b), sobran: dif(b, a), cuadra: n === 'bancoppelViejo' ? e.cuadra !== false : e.cuadra, credito: e.credito }, { i, faltan: [], sobran: [], cuadra: true, credito: tipo === 'tarjeta' });
    if (NOM[n]) assert.equal(e.banco, NOM[n], `banco ${n} ${i}`); assert.equal(e.tj, tipo === 'tarjeta' ? '3579' : '6794');
  }
});
test('si el archivo viene dañado, nunca dice que cuadra con datos equivocados', () => {
  const r = azar(77); let malos = 0;
  for (const [cr, G] of [[false, DEB], [true, CRE]]) for (const [n, f] of Object.entries(G)) for (let i = 1; i <= N; i++) {
    const w = mundo(i * 104729 + n.length, cr), e = X.deRenglones(X.aRenglones(danar(f(w), r)), ''), a = debe(w), b = salio(e); if (dif(a, b).length || dif(b, a).length) { malos++; assert.notEqual(e.cuadra, true, `${n} ${i}: faltan ${dif(a, b).slice(0, 4)} sobran ${dif(b, a).slice(0, 4)}`); }
  }
  assert.ok(malos > 100);
});
