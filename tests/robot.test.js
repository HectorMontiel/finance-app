// Robot de facturas: la app, el servidor y el robot deben conocer las mismas tiendas, y el atajo sólo lee datos.
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const R = path.join(__dirname, '..'), lee = (f) => fs.readFileSync(path.join(R, f), 'utf8');
const T = JSON.parse(lee('robot/tiendas.json')), app = [...lee('docs/fiscal.js').matchAll(/^ {2}(\w+): \{ n: .*?bot: 1/gm)].map((m) => m[1]);
test('las mismas tiendas en la app, el servidor y el robot', () => {
  const serv = JSON.parse(lee('supabase/functions/_comun/facturas.ts').match(/TIENDAS_ROBOT = (\[.*?\]);/)[1]);
  assert.deepEqual([...app].sort(), Object.keys(T).sort()); assert.deepEqual([...serv].sort(), Object.keys(T).sort());
});
test('lo que falta del ticket: el folio cuenta con cualquiera de sus nombres', () => {
  const s = lee('docs/fiscal.js'), C = vm.createContext({}); vm.runInContext(`const TIENDAS_F = { a: { pide: ['tienda', 'caja', 'ticket'] }, b: { pide: ['folioF', 'folio'] }, c: { pide: ['folioV', 'idV'] } };\n${s.match(/const MISMO_NUM = [^\n]+/)[0]}\n${s.match(/const faltaDelTicket = [^\n]+/)[0]}\nglobalThis.g = (i, c) => faltaDelTicket(i, c).join();`, C); C.f = (i, c) => C.g(i, c).split(',').filter(Boolean);
  assert.deepEqual(C.f('a', { tienda: '1', ticket: '2' }), ['caja']); assert.deepEqual(C.f('b', { folio: '1' }), []); assert.deepEqual(C.f('c', { folioV: '1' }), ['idV']); assert.deepEqual(C.f('b', {}), ['folioF', 'folio']);
});
test('el llenador no envía ni toca casillas, y va sin acentos', () => {
  const j = lee('robot/llenador.js'); assert.ok(/^[\x00-\x7f]*$/.test(j)); assert.ok(!/\.submit\(|\.click\(|fetch\(|XMLHttp|sendBeacon/.test(j));
});
