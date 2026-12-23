// Que la app no pueda publicarse con un archivo olvidado o de otra versión: con uno que falte, no abre.
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const D = path.join(__dirname, '..', 'docs'), html = fs.readFileSync(path.join(D, 'index.html'), 'utf8'), sw = fs.readFileSync(path.join(D, 'sw.js'), 'utf8');
const piezas = [...html.matchAll(/<(?:script src|link rel="stylesheet" href)="([^"]+)"/g)].map((m) => m[1]), V = sw.match(/const V = 'mf-(\d+)'/)[1];
test('todo lo que abre la app existe, es de la misma versión y se guarda para usarla sin internet', () => {
  assert.ok(piezas.length > 20);
  for (const p of piezas) { const [f, v] = p.split('?v='); assert.ok(fs.existsSync(path.join(D, f)), f); assert.equal(v, V, p); assert.ok(sw.includes(`'${p}'`), `falta en sw.js: ${p}`); }
});
test('el vigilante del arranque va primero', () => assert.match(piezas[0], /^arranque\.js/));
