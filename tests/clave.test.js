const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), vm = require('vm');
/* La contraseña del PDF: qué dice el correo y qué formas se prueban. Todos los datos son inventados. */
const lee = (f) => fs.readFileSync(__dirname + '/../docs/' + f, 'utf8'), c = vm.createContext({ console });
vm.runInContext(`${lee('importar.js').match(/const sinAc = .*/)[0]}
${lee('tarjetas.js').match(/const BANCOS_N = [\s\S]*?};/)[0]}
const cap = (s) => s[0].toUpperCase() + s.slice(1);
${lee('clave.js')}`, c);
const f = (n) => vm.runInContext(n, c);
const RFC = 'LOSA900214AB1', CURP = 'LOSA900214MDFPTN07';

test('el RFC completo, la CURP o minúsculas dan la forma que pide el banco', () => {
  for (const x of [RFC, RFC.toLowerCase(), CURP, 'LOSA900214', 'losa-900214-ab1', ' LOSA 900214 AB1 ']) assert.ok(f('clavesDe')(x).includes('LOSA900214'), x);
  assert.ok(f('clavesDe')(CURP).includes(CURP)); assert.ok(f('clavesDe')(CURP.toLowerCase()).includes(CURP));
  assert.ok(f('clavesDe')(CURP).includes('14021990')); assert.ok(f('clavesDe')('LOSA050214').includes('14022005'));
  assert.ok(f('clavesDe')('ABC900214AB1').includes('ABC900214'), 'empresa');
});
test('una contraseña propia se prueba tal cual primero y sin inventar fechas', () => {
  const L = [...f('clavesDe')('MiGato-22')]; assert.equal(L[0], 'MiGato-22'); assert.ok(L.length <= 5); assert.equal(f('clavesDe')(undefined).length, 0); assert.equal(f('clavesDe')('').length, 0);
});
test('sabe el banco por el nombre del archivo', () => {
  const b = f('bancoDeArchivo');
  assert.equal(b('00000000000000000000_202612.pdf'), 'bbva'); assert.equal(b('EstadodeCuenta.pdf'), 'banamex'); assert.equal(b('Santander dic.pdf'), 'santander'); assert.equal(b('documento.pdf'), '');
});
test('junta por banco; lo que dice el correo manda', () => {
  const G = f('porBanco')([{ banco: 'bbva' }, { banco: 'bbva', pista: { t: 'curp', txt: 'x' } }, { banco: 'banamex' }, { banco: 'banamex' }, { name: 'a.pdf' }, { banco: 'hsbc', pista: { t: 'otra', txt: 'RFC y fecha' } }]);
  assert.deepEqual([...G].map((g) => [g.b, g.t, g.n].join()).sort(), [',,1', 'banamex,propia,2', 'bbva,curp,1', 'bbva,rfc10,1', 'hsbc,,1']);
});
test('explica por qué no abrió', () => {
  const p = f('porQueNo');
  assert.match(p(RFC, { b: 'banamex', t: 'propia' }), /Banamex no usa tu RFC/); assert.match(p('hola', { b: 'bbva', t: 'rfc10' }), /no parece un RFC/); assert.match(p(RFC, { b: 'spin', t: 'curp' }), /18 caracteres/);
});
test('entiende la frase del correo de cada banco', async () => {
  const { pistaDe } = await import('../supabase/functions/_comun/pista.ts'), t = (x) => (pistaDe(x) || { t: null }).t;
  for (const [x, y] of [
    ['Te compartimos el estado de cuenta. Por seguridad los archivos se encuentran protegidos con una contraseña que es tu RFC en mayúsculas sin homoclave. Saludos.', 'rfc10'],
    ['Sigue estos pasos para verlo: 1. Descarga el PDF adjunto 2. Escribe tu CURP como clave de acceso Si no recuerdas tu CURP, consúltala así: 1. Ábrela', 'curp'],
    ['Para abrir el archivo adjunto la contraseña son los primeros 10 caracteres de tu RFC.', 'rfc10'],
    ['Para abrir tu estado de cuenta utiliza como contraseña tu RFC con homoclave.', 'rfc'],
    ['La contraseña para abrir el PDF es tu fecha de nacimiento en formato DDMMAAAA.', 'nac'],
    ['Abre el archivo adjunto con la contraseña que tú creaste.', 'propia'],
    ['El archivo está protegido. La clave para abrirlo es tu número de cliente.', 'cliente'],
    ['La contraseña para abrir el PDF se forma con tu RFC y tu código postal.', 'otra'],
    ['Nunca compartas con nadie tu número de cliente y/o contraseña, códigos SMS o claves de NetKey.', null],
    ['Nunca te pediremos tus contraseñas por correo. Consulta tu estado de cuenta en la app.', null],
    ['Tu compra fue aprobada.', null], ['', null],
  ]) assert.equal(t(x), y, x);
  const largo = pistaDe('Hola ' + 'texto de relleno '.repeat(30) + 'el archivo está protegido y la contraseña es tu RFC https://x.mx/abc ' + 'más relleno '.repeat(30)); assert.ok(largo.txt.length <= 195 && !/https/.test(largo.txt) && /RFC/.test(largo.txt));
});
