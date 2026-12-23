// Facturación: regímenes, constancia, tickets y facturas. Todos los datos son inventados.
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm'), path = require('node:path');
const D = path.join(__dirname, '..', 'docs'), app = fs.readFileSync(path.join(D, 'app.js'), 'utf8');
const pieza = (re) => { const m = app.match(re); assert.ok(m, String(re)); return m[0]; };
const C = vm.createContext({ console, Intl, URL, Date });
vm.runInContext(`${pieza(/const MESES = [^\n]+/)}\n${pieza(/const MESES_L = [^\n]+/)}\n${pieza(/const DIAS = [^\n]+/)}\n${pieza(/const DIAS_L = [^\n]+/)}\n${pieza(/const fmtMX2 = [^\n]+/)}\n${pieza(/const pad = [^\n]+/)}\n${pieza(/const iso = [^\n]+/)}\n${pieza(/const fecha = [^\n]+/)}\n${pieza(/const sumaDias = [^\n]+/)}\n${pieza(/const difDias = [^\n]+/)}\nconst hoy = () => fecha('2026-12-23');\n${pieza(/const fDiaLargo = [^\n]+/)}\n${fs.readFileSync(path.join(D, 'fiscal.js'), 'utf8')}\n;globalThis.F = { leerConstancia, rfcCuadra, convieneFacturar, conceptoDe, leerTicket, leerCFDI, revisarCFDI, emparejarFacturas, venceFactura, movDeTicket, qrDelSat, qrDeFactura, tiendaDe, usoVale, conceptoDeCFDI, mensajeFactura, REGIMENES, TIENDAS_F, CAMPO, USOS, CONCEPTOS, EXPLICA, regDe, topePersonal, sinSociedad };`, C);
const F = C.F, igual = (a, b, m) => assert.deepEqual(JSON.parse(JSON.stringify(a)), b, m);

// RFC inventados con su dígito correcto
const digito = (s) => { for (const d of '0123456789A') if (F.rfcCuadra(s + d)) return s + d; throw new Error(s); };
const ANA = digito('LOPA900215AB'), TIENDA = digito('TIE150320QR');

test('RFC: el dígito descubre una letra mal leída', () => {
  assert.ok(F.rfcCuadra('SAT970701NN3')); assert.ok(!F.rfcCuadra('SAT970701NN4'));
  assert.ok(F.rfcCuadra(ANA)); assert.ok(!F.rfcCuadra(ANA.replace('L', 'I')));
});

const CONSTANCIA = `CÉDULA DE IDENTIFICACIÓN FISCAL
${ANA}
Registro Federal de Contribuyentes
ANA LOPEZ PEREZ
Nombre, denominación o razón social
idCIF: 21030456789
CONSTANCIA DE SITUACIÓN FISCAL
Datos de Identificación del Contribuyente:
RFC: ${ANA}
CURP: LOPA900215MDFPRN09
Nombre (s): ANA
Primer Apellido: LOPEZ
Segundo Apellido: PEREZ
Fecha inicio de operaciones: 01 DE ENERO DE 2015
Datos del domicilio registrado
Código Postal:03100 Tipo de Vialidad: CALLE
Regímenes:
Régimen Fecha Inicio Fecha Fin
Régimen de Sueldos y Salarios e Ingresos Asimilados a Salarios 01/01/2015
Régimen de Arrendamiento 01/03/2018 31/12/2020
Régimen de las Personas Físicas con Actividades Empresariales y
Profesionales 01/02/2022
Obligaciones:
Descripción de la Obligación Descripción Vencimiento Fecha Inicio Fecha Fin
Pago provisional mensual de ISR por actividades empresariales. Régimen de Actividades Empresariales y Profesionales`;
test('constancia en PDF: datos y sólo los regímenes vigentes', () => {
  igual(F.leerConstancia(CONSTANCIA), { rfc: ANA, nombre: 'ANA LOPEZ PEREZ', cp: '03100', reg: ['605', '612'], idcif: '21030456789', moral: false });
});
test('constancia de una empresa: el nombre va sin «S.A. de C.V.»', () => {
  const r = F.leerConstancia(`RFC: ${TIENDA}\nDenominación/Razón Social: TIENDA DEL VALLE INVENTADA SA DE CV\nRégimen Capital: SOCIEDAD ANONIMA DE CAPITAL VARIABLE\nCódigo Postal:64000\nRegímenes:\nRégimen General de Ley Personas Morales 20/03/2015`);
  igual([r.rfc, r.nombre, r.cp, r.reg, r.moral], [TIENDA, 'TIENDA DEL VALLE INVENTADA', '64000', ['601'], true]);
  assert.equal(F.sinSociedad('Comercial Nube, S. de R.L. de C.V.'), 'COMERCIAL NUBE');
});
test('página del QR del SAT', () => {
  const r = F.leerConstancia(`Validador QR\nEl RFC: ${ANA}, tiene asociada la siguiente información.\nDatos de Identificación\nCURP: LOPA900215MDFPRN09\nNombre: ANA\nApellido Paterno: LOPEZ\nApellido Materno: PEREZ\nDatos de Ubicación (domicilio fiscal, vigente)\nEntidad Federativa: CIUDAD DE MEXICO\nCP: 03100\nCaracterísticas fiscales (vigente)\nRégimen: Régimen Simplificado de Confianza\nFecha de alta: 01-01-2022\nRégimen: Régimen de los ingresos por intereses\nFecha de alta: 01-01-2020`);
  igual([r.rfc, r.nombre, r.cp, r.reg], [ANA, 'ANA LOPEZ PEREZ', '03100', ['614', '626']]);
  assert.ok(F.qrDelSat('https://siat.sat.gob.mx/app/qr/faces/pages/mobile/validadorqr.jsf?D1=10&D2=1&D3=1_X'));
  assert.equal(F.qrDelSat('https://siat.sat.gob.mx.malo.com/app/validadorqr.jsf'), ''); assert.equal(F.qrDelSat('hola'), '');
});
test('todos los regímenes de la constancia se reconocen por su nombre oficial', () => {
  const N = { 601: 'Régimen General de Ley Personas Morales', 603: 'Personas Morales con Fines no Lucrativos', 605: 'Régimen de Sueldos y Salarios e Ingresos Asimilados a Salarios', 606: 'Régimen de Arrendamiento', 607: 'Régimen de Enajenación o Adquisición de Bienes', 608: 'Régimen de los demás ingresos', 610: 'Residentes en el Extranjero sin Establecimiento Permanente en México', 611: 'Régimen de Ingresos por Dividendos (socios y accionistas)', 612: 'Régimen de las Personas Físicas con Actividades Empresariales y Profesionales', 614: 'Régimen de los ingresos por intereses', 615: 'Régimen de los ingresos por obtención de premios', 616: 'Sin obligaciones fiscales', 621: 'Régimen de Incorporación Fiscal', 625: 'Régimen de las Actividades Empresariales con ingresos a través de Plataformas Tecnológicas', 626: 'Régimen Simplificado de Confianza' };
  for (const [k, n] of Object.entries(N)) igual(F.leerConstancia(`RFC: ${ANA}\nRegímenes:\n${n} 01/01/2020\nObligaciones:`).reg, [k], n);
  for (const r of Object.values(F.REGIMENES)) assert.ok(F.EXPLICA[r.g], r.n);
});

const V = (m, ...reg) => F.convieneFacturar({ tipo: 'compra', m: 500, tj: '4021', nombre: '', c: '', ...m }, { reg, principal: reg[0] });
test('qué conviene en cada régimen', () => {
  const doctor = { cat: 'salud', sub: 'médico' }, gas = { cat: 'transporte', sub: 'gasolina' }, despensa = { cat: 'super', sub: 'supermercado' }, farma = { cat: 'salud', sub: 'farmacia' }, comida = { cat: 'comida', sub: 'restaurante' };
  const t = (m, reg, v, uso, r) => { const x = V(m, ...reg); igual([x.v, x.uso, x.reg], [v, uso, r], `${m.sub} en ${reg}: ${x.por}`); };
  t(doctor, ['605'], 'si', 'D01', '605'); t(gas, ['605'], 'no', 'S01', '605'); t(despensa, ['605'], 'no', 'S01', '605'); t(farma, ['605'], 'no', 'S01', '605');
  t(doctor, ['612'], 'si', 'D01', '612'); t(gas, ['612'], 'si', 'G03', '612'); t(comida, ['612'], 'quiza', 'G03', '612'); t(despensa, ['612'], 'no', 'S01', '612');
  t(gas, ['605', '612'], 'si', 'G03', '612'); t(doctor, ['605', '612'], 'si', 'D01', '605');
  t(doctor, ['626'], 'no', 'S01', '626'); t(gas, ['626'], 'quiza', 'G03', '626'); t(comida, ['626'], 'no', 'S01', '626');
  t(doctor, ['605', '626'], 'si', 'D01', '605');
  t(doctor, ['606', '626'], 'quiza', 'D01', '606');
  t(doctor, ['616'], 'no', 'S01', '616'); t(gas, ['616'], 'no', 'S01', '616');
  t(gas, ['625'], 'quiza', 'G03', '625'); t(gas, ['606'], 'no', 'S01', '606'); t(doctor, ['606'], 'si', 'D01', '606'); t(gas, ['601'], 'si', 'G03', '601');
});
test('en efectivo no se deduce', () => {
  assert.equal(V({ cat: 'salud', sub: 'dentista', tj: 'EFECTIVO' }, '605').v, 'no');
  assert.equal(V({ cat: 'transporte', sub: 'gasolina', tj: 'EFECTIVO' }, '612').v, 'no');
  assert.equal(V({ cat: 'compras', sub: 'hogar y ferretería', tj: 'EFECTIVO', m: 2500 }, '612').v, 'no');
  assert.equal(V({ cat: 'compras', sub: 'hogar y ferretería', tj: 'EFECTIVO', m: 900 }, '612').v, 'quiza');
});
test('el uso siempre vale con el régimen que se manda', () => {
  for (const reg of Object.keys(F.REGIMENES)) for (const k of Object.keys(F.CONCEPTOS)) for (const tj of ['EFECTIVO', '4021']) { const x = F.convieneFacturar({ concepto: k, m: 100, tj }, { reg: [reg], principal: reg }); assert.ok(F.usoVale(x.uso, x.reg) && x.reg === reg && F.USOS[x.uso], `${k} ${reg}`); assert.ok(x.por.length > 10); }
  for (const t of Object.values(F.TIENDAS_F)) { assert.ok(F.CONCEPTOS[t.k], t.n); assert.ok(!t.url || /^https:\/\//.test(t.url)); assert.ok(t.pasos || t.pide.every((k) => F.CAMPO[k]), t.n); }
});
test('concepto por nombre', () => {
  const c = (nombre, cat = 'otros', sub = null) => F.conceptoDe({ nombre, c: nombre, cat, sub, tipo: 'compra' });
  assert.equal(c('Hospital Inventado'), 'medico'); assert.equal(c('OPTICA LUZ'), 'lentes'); assert.equal(c('COLEGIO DEL SOL'), 'colegiatura'); assert.equal(c('Office Depot', 'compras'), 'oficina');
  assert.equal(c('Seguro médico Bupa', 'servicios', 'seguros'), 'gmm'); assert.equal(c('Seguro de auto', 'servicios', 'seguros'), 'seguro'); assert.equal(c('Fonda Lupita', 'comida', 'restaurante'), 'restaurante');
  assert.equal(c('Dr. Tacos', 'comida', null), 'restaurante');
});

test('ticket de OXXO', () => {
  const t = F.leerTicket(['CADENA COMERCIAL OXXO SA DE CV', 'R.F.C. CCO8605231N4', 'SUC 50ABC INVENTADA', 'FECHA 21/12/2026 HORA 19:42', '2 AGUA 1L 34.00', 'SUBTOTAL $ 29.31', 'IVA $ 4.69', 'TOTAL $ 34.00', 'EFECTIVO $ 50.00', 'CAMBIO $ 16.00', 'FOLIO VENTA: 123456', 'ID VENTA: 78', 'Factura en www.oxxo.com']);
  igual([t.tienda, t.comercio, t.total, t.f, t.h, t.efectivo, t.campos, t.concepto], ['oxxo', 'OXXO', 34, '2026-12-21', '19:42', true, { folioV: '123456', idV: '78' }, 'super']);
  assert.match(t.url, /^https:\/\/www4\.oxxo\.com/);
});
test('ticket de Walmart: TC y TR', () => {
  const t = F.leerTicket(['WALMART SUPERCENTER', 'NUEVA WAL MART DE MEXICO S DE RL DE CV', 'RFC NWM9709244W4', 'TDA# 2345 OP# 00000123 TE# 21 TR# 04567', 'LECHE 1L 28.50', 'TOTAL $ 1,248.90', 'VISA ************4021', '20/12/26 13:05:11', 'TC# 1234 5678 9012 3456 789']);
  igual([t.tienda, t.total, t.f, t.efectivo, t.campos], ['walmart', 1248.9, '2026-12-20', false, { tc: '1234 5678 9012 3456 789', tr: '04567' }]);
});
test('ticket de un restaurante cualquiera con su propio portal', () => {
  const t = F.leerTicket(['LA MESA INVENTADA', 'OPERADORA DE SABORES NUBE S.A. DE C.V.', `RFC: ${TIENDA}`, 'MESERO: LUIS MESA: 12', '18 DIC 2026 21:10', '2 ENCHILADAS 240.00', 'SUBTOTAL 517.24', 'IVA 16% 82.76', 'TOTAL A PAGAR 600.00', 'PROPINA SUGERIDA 10% 60.00', 'FOLIO PARA FACTURAR: AB12-99081', 'Factura en facturacion.mesainventada.com.mx']);
  igual([t.tienda, t.comercio, t.rfc, t.total, t.f, t.url, t.campos, t.concepto], ['', 'LA MESA INVENTADA', TIENDA, 600, '2026-12-18', 'https://facturacion.mesainventada.com.mx', { folioF: 'AB12-99081' }, 'restaurante']);
});
test('fecha al estilo de H-E-B (mes/día) y total en el renglón de abajo', () => {
  const t = F.leerTicket(['H-E-B LEONES', 'TICKET 4432 TIENDA 2911 CAJA 5', '12/03/2026 10:02', 'TOTAL', '$ 845.10', 'TARJETA DEBITO']);
  igual([t.tienda, t.f, t.total, t.campos], ['heb', '2026-12-03', 845.1, { ticket: '4432', tienda: '2911', caja: '5' }]);
});
test('sin nada útil no inventa', () => { const t = F.leerTicket(['hola', 'esto no es un ticket']); igual([t.total, t.f, t.tienda, t.campos, t.url], [0, '', '', {}, '']); });
test('plazos: la tienda y la ley', () => {
  igual(F.venceFactura('2026-12-05', 'oxxo'), { tienda: '2026-12-31', ley: '2026-12-31', conocido: false });
  igual(F.venceFactura('2026-11-20', 'chedraui'), { tienda: '2026-12-10', ley: '2026-12-31', conocido: true }); igual(F.venceFactura('2026-12-20', 'sanborns').tienda, '2026-12-27');
});
test('ticket con su movimiento', () => {
  const M = [{ id: 'a', f: '2026-12-20', m: 1248.9, tipo: 'compra', nombre: 'Otra', c: 'OTRA' }, { id: 'b', f: '2026-12-21', m: 1248.9, tipo: 'compra', nombre: 'Walmart', c: 'WALMART SC' }, { id: 'c', f: '2026-12-20', m: 1248.8, tipo: 'compra', nombre: 'Walmart', c: 'WALMART' }];
  assert.equal(F.movDeTicket({ total: 1248.9, f: '2026-12-20', comercio: 'Walmart' }, M).id, 'b'); assert.equal(F.movDeTicket({ total: 5, f: '2026-12-20', comercio: 'X' }, M), null);
});

const cfdi = (o = {}) => `<?xml version="1.0" encoding="UTF-8"?><cfdi:Comprobante xmlns:cfdi="http://www.sat.gob.mx/cfd/4" Version="4.0" Fecha="2026-12-10T12:00:00" FormaPago="${o.forma || '04'}" SubTotal="800.00" Moneda="MXN" Total="800.00" TipoDeComprobante="I" MetodoPago="PUE" LugarExpedicion="03100"><cfdi:Emisor Rfc="${TIENDA}" Nombre="CLINICA &amp; DENTAL INVENTADA" RegimenFiscal="601"/><cfdi:Receptor Rfc="${o.rr || ANA}" Nombre="ANA LOPEZ PEREZ" DomicilioFiscalReceptor="03100" RegimenFiscalReceptor="${o.reg || '605'}" UsoCFDI="${o.uso || 'D01'}"/><cfdi:Conceptos><cfdi:Concepto ClaveProdServ="85122001" Cantidad="1" Descripcion="Limpieza dental" ValorUnitario="800" Importe="800"/></cfdi:Conceptos><cfdi:Complemento><tfd:TimbreFiscalDigital xmlns:tfd="x" UUID="0aa1bb2c-1111-2222-3333-444455556666" FechaTimbrado="2026-12-10T12:01:00"/></cfdi:Complemento></cfdi:Comprobante>`;
test('CFDI: lectura y revisión', () => {
  const x = F.leerCFDI(cfdi()), yo = { rfc: ANA, reg: ['605'] };
  igual([x.uuid, x.f, x.total, x.re, x.ne, x.rr, x.uso, x.reg, x.con[0].d], ['0AA1BB2C-1111-2222-3333-444455556666', '2026-12-10', 800, TIENDA, 'CLINICA & DENTAL INVENTADA', ANA, 'D01', '605', 'Limpieza dental']);
  assert.equal(F.conceptoDeCFDI(x), 'medico'); igual(F.revisarCFDI(x, yo, 'Vigente'), []);
  const mal = (o, sat) => F.revisarCFDI(F.leerCFDI(cfdi(o)), yo, sat).map((m) => m.t);
  igual(mal({ uso: 'S01' }), ['El uso no te sirve']); igual(mal({ rr: TIENDA }), ['Salió con otro RFC']); igual(mal({ forma: '01' }), ['Dice que pagaste en efectivo']); igual(mal({ reg: '612' }), ['Salió con otro régimen']); igual(mal({}, 'Cancelado'), ['Está cancelada']);
  assert.equal(F.leerCFDI('<html>no</html>'), null);
});
test('factura con su compra', () => {
  const M = [{ id: 'a', f: '2026-12-01', m: 800, tipo: 'compra', nombre: 'Tienda', c: 'X' }, { id: 'b', f: '2026-12-08', m: 800, tipo: 'compra', nombre: 'Clínica dental', c: 'CLINICA DENTAL' }, { id: 'c', f: '2026-08-01', m: 800, tipo: 'compra', nombre: 'Clínica dental', c: 'CLINICA DENTAL' }];
  igual(F.emparejarFacturas([{ id: 'f1', estado: 'lista', total: 800, f: '2026-12-10', comercio: 'CLINICA DENTAL INVENTADA' }, { id: 'f2', estado: 'lista', total: 55, f: '2026-12-10' }], M), { f1: 'b' });
});
test('QR de factura y mensaje para pedirla', () => {
  igual(F.qrDeFactura(`https://verificacfdi.facturaelectronica.sat.gob.mx/default.aspx?id=0aa1bb2c-1111-2222-3333-444455556666&re=${TIENDA}&rr=${ANA}&tt=800.000000&fe=abc=`), { uuid: '0AA1BB2C-1111-2222-3333-444455556666', re: TIENDA, rr: ANA, total: 800 });
  const t = F.mensajeFactura({ comercio: 'Clínica', f: '2026-12-10', total: 800 }, { rfc: ANA, nombre: 'ANA LOPEZ PEREZ', cp: '03100', correo: 'ana@ejemplo.mx' }, { uso: 'D01', reg: '605' });
  assert.match(t, /RFC: LOPA/); assert.match(t, /605 Sueldos y salarios/); assert.match(t, /D01 Honorarios médicos/);
});

test('lo que se pregunta con palabras', () => {
  const f = vm.runInContext('(q) => conceptoDeTexto(mayus(q))', C);
  for (const [q, k] of [['¿Puedo facturar el dentista?', 'medico'], ['¿y la gasolina?', 'gasolina'], ['¿me conviene facturar el Uber?', 'viajeApp'], ['¿Uber Eats se deduce?', 'restaurante'], ['¿la escuela de mi hija?', 'colegiatura'], ['¿facturo mi celular?', 'telefono'], ['¿mi seguro de gastos médicos?', 'gmm'], ['¿Qué me conviene facturar?', '']]) assert.equal(f(q), k, q);
});

test('encuentra el papel en la foto', () => {
  const cam = fs.readFileSync(path.join(D, 'camara.js'), 'utf8'), f = vm.runInNewContext(`(${cam.match(/function cajaPapel[\s\S]*?\n}\n/)[0].trim()})`), w = 120, h = 200;
  const foto = (x0, y0, x1, y1, mesa) => { const p = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const j = (y * w + x) * 4, d = x >= x0 && x < x1 && y >= y0 && y < y1, l = d && y % 6 < 2 && x % 3 === 0; p.set(d ? (l ? [50, 50, 55, 255] : [240, 239, 232, 255]) : [...mesa, 255], j); } return p; };
  const b = f(foto(30, 60, 90, 150, [94, 70, 52]), w, h); for (const [a, c] of [[b.x, 29], [b.y, 59], [b.w, 62], [b.h, 92]]) assert.ok(Math.abs(a - c) <= 4, JSON.stringify(b));
  assert.deepEqual({ ...f(foto(0, 0, w, h, [0, 0, 0]), w, h) }, { x: 0, y: 0, w, h });
  const chico = f(foto(5, 5, 12, 12, [94, 70, 52]), w, h); assert.equal(chico.w * chico.h, w * h); // una mancha clara no es el ticket
});
