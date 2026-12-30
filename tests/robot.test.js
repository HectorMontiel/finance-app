// Robot de facturas: el catálogo está bien escrito, la app y el robot usan la misma clave de memoria, y el llenador sólo escribe datos.
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const R = path.join(__dirname, '..'), lee = (f) => fs.readFileSync(path.join(R, f), 'utf8'), fiscal = lee('docs/fiscal.js');
const parte = (n) => fiscal.match(new RegExp(`const ${n} = \\{[\\s\\S]*?\\n\\};`))[0].replace(/^const /, 'var ');
const C0 = vm.createContext({ URL }); vm.runInContext(`${parte('CONCEPTOS')}\n${parte('CAMPO')}\n${fiscal.match(/const ALSEA = [^\n]+/)[0].replace('const', 'var')}\n${parte('TIENDAS_F')}\n${fiscal.match(/const tiendaDe = [^\n]+/)[0].replace('const', 'var')}\nvar mayus = (s) => String(s).toUpperCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g, '');`, C0);
test('cada tienda del catálogo tiene dirección, datos y concepto que existen', () => {
  const L = Object.entries(C0.TIENDAS_F); assert.ok(L.length > 100, String(L.length));
  for (const [id, t] of L) { assert.ok(C0.CONCEPTOS[t.k], `${id}: ${t.k}`); if (t.modo) continue; assert.ok(/^https?:$/.test(new URL(t.url).protocol), id); assert.ok(t.pide.length && t.pide.every((k) => C0.CAMPO[k]), id); }
  for (const id of Object.keys(JSON.parse(lee('robot/tiendas.json')))) assert.ok(C0.TIENDAS_F[id], id);
});
test('reconoce la tienda por lo que dice el ticket', () => {
  for (const [t, id] of [['KFC INSURGENTES', 'kfc'], ["CARL'S JR LEON", 'carlsjr'], ['LITTLE CAESARS PIZZA', 'littlecaesars'], ['CIRCLE K 1023', 'circlek'], ['C&A MODA', 'cya'], ['ÓMNIBUS DE MÉXICO', 'omnibus'], ['CAPUFE PLAZA 24', 'capufe'], ['HOTEL SAN MARTIN', ''], ['OXXO GAS', 'oxxogas'], ['MERCADO JUAREZ', '']]) assert.equal(C0.tiendaDe(t), id, t);
});
test('la app y el robot guardan cada página con la misma clave', () => {
  const C = vm.createContext({ URL }); vm.runInContext(lee('docs/robot.js').match(/const sitioRobot = [^\n]+/)[0].replace('const', 'var'), C);
  assert.equal(C.sitioRobot(new URL('https://www.pos.mx/factura/Maskota?x=1')), 'pos.mx.factura.maskota'); assert.equal(C.sitioRobot(new URL('https://www2.tienda.com.mx/')), 'tienda.com.mx');
});
test('lo que falta del ticket: el folio cuenta con cualquiera de sus nombres', () => {
  const s = lee('docs/fiscal.js'), C = vm.createContext({}); vm.runInContext(`const TIENDAS_F = { a: { pide: ['tienda', 'caja', 'ticket'] }, b: { pide: ['folioF', 'folio'] }, c: { pide: ['folioV', 'idV'] } };\n${s.match(/const MISMO_NUM = [^\n]+/)[0]}\n${s.match(/const faltaDelTicket = [^\n]+/)[0]}\nglobalThis.g = (i, c) => faltaDelTicket(i, c).join();`, C); C.f = (i, c) => C.g(i, c).split(',').filter(Boolean);
  assert.deepEqual(C.f('a', { tienda: '1', ticket: '2' }), ['caja']); assert.deepEqual(C.f('b', { folio: '1' }), []); assert.deepEqual(C.f('c', { folioV: '1' }), ['idV']); assert.deepEqual(C.f('b', {}), ['folioF', 'folio']);
});
test('el llenador no envía ni toca casillas, y va sin acentos', () => {
  const j = lee('robot/llenador.js'); assert.ok(/^[\x00-\x7f]*$/.test(j)); assert.ok(!/\.submit\(|\.click\(|fetch\(|XMLHttp|sendBeacon/.test(j));
});
test('la app, Android y el robot usan el mismo llenador', () => {
  const a = lee('robot/llenador.js').replace(/\r/g, ''); for (const f of ['docs/llenador.js', 'android/app/src/main/assets/llenador.js']) assert.equal(lee(f).replace(/\r/g, ''), a, f);
});
test('el botón de la barra es código válido y trae el llenador completo', () => {
  const C = vm.createContext({ encodeURIComponent }); vm.runInContext(lee('docs/robot.js').match(/const botonBarra = [\s\S]*?\)\(\)`\)\}`;/)[0].replace('const', 'var'), C);
  const b = C.botonBarra(lee('docs/llenador.js')); assert.ok(b.startsWith('javascript:')); const j = decodeURIComponent(b.slice(11)); new vm.Script(j); assert.ok(j.includes('function llenarFactura') && !/\.submit\(|\.click\(|fetch\(/.test(j));
});
