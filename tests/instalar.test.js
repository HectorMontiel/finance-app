// La página que instala el atajo: el enlace se copia ahí mismo, antes de descargar, y la clave no se queda en la dirección.
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const lee = (f) => fs.readFileSync(path.join(__dirname, '../docs', f), 'utf8'), K = 'a1'.repeat(32);
const abrir = (hash, copia = true) => {
  const hechos = [], el = {}, S = {}; let toque;
  const loc = { hash, pathname: '/instalar.html', search: '', set href(v) { hechos.push('va ' + v); } };
  vm.runInNewContext(lee('instalar.js'), {
    navigator: { userAgent: 'iPhone Version/27.0', clipboard: { writeText: async (t) => { if (!copia) throw Error('no'); hechos.push('copia ' + t); } } }, location: loc,
    history: { replaceState: (a, b, u) => hechos.push('limpia ' + u) }, sessionStorage: { getItem: (k) => S[k] || null, setItem: (k, v) => { S[k] = v; } }, setTimeout: () => assert.fail('nada baja solo: faltaría copiar'),
    document: { getElementById: (i) => el[i] || (el[i] = {}), querySelector: () => ({ addEventListener: (_, f) => { toque = f; } }) }, encodeURIComponent });
  return { hechos, el, toca: () => { let fren = false; return Promise.resolve(toque({ preventDefault: () => { fren = true; } })).then(() => fren); } };
};
test('copia el enlace y después descarga', async () => {
  const p = abrir('#k=' + K); assert.deepEqual(p.hechos, ['limpia /instalar.html']);
  assert.equal(await p.toca(), true);
  const supa = (lee('app.js') + lee('arranque.js') + lee('tarjetas.js')).match(/SUPA_URL = '([^']+)'/)[1];
  assert.deepEqual(p.hechos.slice(1), [`copia ${supa}/functions/v1/avisos?k=${K}`, 'va atajos/Mis%20Finanzas.shortcut']);
});
test('si no se pudo copiar no descarga y lo dice; una clave rara no se acepta', async () => {
  const p = abrir('#k=' + K, false); await p.toca(); assert.equal(p.hechos.length, 1); assert.match(p.el.intro.textContent, /no dejó copiar/);
  const q = abrir('#k=<script>'); assert.equal(await q.toca(), false); assert.deepEqual(q.hechos, []); assert.match(q.el.intro.textContent, /desde Mis Finanzas/);
});
