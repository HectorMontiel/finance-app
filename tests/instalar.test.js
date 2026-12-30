// La página que instala el atajo: baja el que ya trae la cuenta; si no hay, copia el enlace antes de bajar el de respaldo.
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const lee = (f) => fs.readFileSync(path.join(__dirname, '../docs', f), 'utf8'), K = 'a1'.repeat(32), SUPA = lee('app.js').match(/SUPA_URL = '([^']+)'/)[1];
const abrir = async (hash, { listo = true, copia = true, ua = 'iPhone Version/27.0' } = {}) => {
  const hechos = [], el = {}, S = {}; let toque;
  const loc = { hash, pathname: '/instalar.html', search: '', set href(v) { hechos.push('va ' + v); } };
  vm.runInNewContext(lee('instalar.js'), {
    navigator: { userAgent: ua, clipboard: { writeText: async (t) => { if (!copia) throw Error('no'); hechos.push('copia ' + t); } } }, location: loc,
    fetch: async (u, o) => { hechos.push('pide ' + u + ' ' + o.body); if (listo === null) throw Error('sin red'); return { json: async () => ({ listo }) }; },
    history: { replaceState: (a, b, u) => hechos.push('limpia ' + u) }, sessionStorage: { getItem: (k) => S[k] || null, setItem: (k, v) => { S[k] = v; } },
    document: { getElementById: (i) => el[i] || (el[i] = {}), querySelector: () => ({ addEventListener: (_, f) => { toque = f; } }) }, encodeURIComponent, JSON });
  await new Promise((r) => setTimeout(r, 20));
  return { hechos, el, toca: () => toque && toque({ preventDefault() {} }) };
};
test('baja el atajo que ya trae la cuenta, sin copiar nada', async () => {
  const p = await abrir('#k=' + K);
  assert.deepEqual(p.hechos, ['limpia /instalar.html', `pide ${SUPA}/functions/v1/atajo {"k":"${K}","tipo":"nuevo"}`]);
  assert.ok(p.el.pasos.innerHTML.includes(`href="${SUPA}/functions/v1/atajo?k=${K}&tipo=nuevo"`)); assert.ok(!/Pegar/.test(p.el.pasos.innerHTML)); assert.equal(p.toca(), undefined);
  assert.match((await abrir('#k=' + K, { ua: 'iPhone Version/18.5' })).el.pasos.innerHTML, /tipo=clasico/);
  assert.ok(lee('instalar.html').includes('connect-src ' + SUPA), 'la página puede preguntar al servidor');
});
test('respaldo: si no hay uno listo o no hay red, copia y después baja', async () => {
  for (const listo of [false, null]) {
    const p = await abrir('#k=' + K, { listo }); assert.match(p.el.pasos.innerHTML, /Pegar/); await p.toca();
    assert.deepEqual(p.hechos.slice(2), [`copia ${SUPA}/functions/v1/avisos?k=${K}`, 'va atajos/Mis%20Finanzas.shortcut']);
  }
  const q = await abrir('#k=' + K, { listo: false, copia: false }); await q.toca(); assert.equal(q.hechos.length, 2); assert.match(q.el.intro.textContent, /no dejó copiar/);
});
test('sin la clave no ofrece descargar un atajo vacío', async () => { const p = await abrir('#k=<script>'); assert.deepEqual(p.hechos, []); assert.equal(p.el.pasos, undefined); assert.match(p.el.intro.textContent, /desde Mis Finanzas/); });
