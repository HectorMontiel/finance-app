/* Mis Finanzas — ejemplo sin cuenta: datos inventados que viven sólo en esta pantalla. Nada se guarda ni se envía. */
'use strict';

function azar(semilla) { let s = semilla; return () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; }; }
function crearDemo() {
  const r = azar(20261), h = hoy(), M = [], D = {}, entre = (a, b) => a + (b - a) * r(), de = (a) => a[Math.floor(r() * a.length)];
  // nombre, categoría, qué es, mínimo, máximo, cada cuántos días (aprox.), necesario
  const LUGARES = [['Súper La Colonia', 'super', 'supermercado', 420, 1150, 7, true], ['Tienda de la esquina', 'super', 'conveniencia', 35, 140, 3, true], ['Tacos El Güero', 'comida', 'taquería o antojitos', 90, 240, 5, false],
    ['Café Norte', 'comida', 'café', 65, 130, 4, false], ['Fonda Lupita', 'comida', 'restaurante', 110, 190, 5, false], ['La Terraza', 'comida', 'restaurante', 420, 860, 17, false], ['Gasolinera Centro', 'transporte', 'gasolina', 600, 800, 13, true],
    ['Viajes en app', 'transporte', 'apps de viaje', 70, 190, 7, false], ['Farmacia San Juan', 'salud', 'farmacia', 110, 460, 24, true], ['Cine Plaza', 'entretenimiento', 'cine', 160, 330, 26, false], ['Tienda en línea', 'compras', 'tienda en línea', 190, 780, 22, false]];
  const FIJOS = [['Música Plus', 'suscripciones', 'música', 139, 6], ['Series TV', 'suscripciones', 'streaming', 219, 18], ['Gimnasio Fuerza', 'suscripciones', 'gimnasio', 549, 3], ['Internet Hogar', 'servicios', 'teléfono e internet', 499, 11], ['Plan celular', 'servicios', 'teléfono e internet', 299, 27]];
  let id = 0;
  const pon = (n, cat, sub, monto, f, tj, ese, tipo = 'compra', hr) => {
    const clave = `${tipo === 'deposito' ? 'E' : 'C'}:${n.toUpperCase()}`, m = redondo(monto), x = { id: `d${++id}`, f, h: hr || `${pad(8 + Math.floor(r() * 14))}:${pad(Math.floor(r() * 60))}`, m, tipo, c: n.toUpperCase(), tj, clave, cat_auto: cat, extra: { fuentes: tj === '7788' ? 'W' : 'C' } };
    const tasa = tj === '4021' ? ({ comida: 5, salud: 6 }[cat] || (n === 'Internet Hogar' || n === 'Plan celular' ? 4 : cat === 'super' && sub === 'supermercado' ? 1 : 0)) : 0;
    if (tasa) x.extra.cb = redondo((m * tasa) / 100);
    D[clave] = { clave, cat, sub, esencial: ese, nombre: n, confianza: 0.96, ia: true, creado: '2026-01-01' };
    M.push(x);
  };
  for (let i = 400; i >= 0; i--) {
    const d = sumaDias(h, -i), f = iso(d), finde = [0, 5, 6].includes(d.getDay());
    for (const [n, c, s, a, b, cada, ese] of LUGARES) if (r() < (finde && c === 'comida' ? 1.4 : 1) / cada) pon(n, c, s, entre(a, b), f, de(['4021', '4021', '7788']), ese);
    for (const [n, c, s, v, dia] of FIJOS) if (d.getDate() === dia) pon(n, c, s, v, f, '4021', c === 'servicios');
    if (d.getDate() === 15 || sumaDias(d, 1).getDate() === 1) pon('Nómina Empresa', 'ingreso', '', 14500, f, '4021', null, 'deposito', '07:10');
  }
  const compra = iso(sumaDias(h, -48));
  pon('Muebles y Más', 'compras', 'hogar y ferretería', 8994, compra, '7788', false);
  const msi = `d${id}`, corte = Math.min(28, h.getDate() > 20 ? 8 : 24);
  const ult = h.getDate() >= 18 ? 0 : 1;
  E.usuario = { id: 'demo', email: 'ejemplo@misfinanzas', user_metadata: { full_name: 'Alex Ejemplo' } };
  E.perfil = { gmail_conectado: true, historial_completo: true, ultima_sync: new Date(Date.now() - 9 * 60000).toISOString(), tarjetas_banco: { 7788: { banco: 'bbva', tipo: 'credito', n: 'Azul' }, NU: { banco: 'nu', tipo: 'credito', n: 'Crédito', num: '5820', visto: iso(sumaDias(h, -6)), al: iso(sumaDias(h, -6)), corte: Math.min(28, sumaDias(h, -6).getDate()), dias: 10, vence: iso(sumaDias(h, 4)), pagar: 1240.5 } }, lineas: [{ banco: 'bbva', num: '7788', m: 32000, f: iso(sumaDias(h, -40)) }],
    creditos: { a: { banco: 'bbva', tipo: 'automotriz', num: '0001', m: 3890, f: mesMas(mesDe(iso(h)), -2 - ult) + '-18', van: 21, de: 60, pagos: [] } },
    ajustes: { pago_monto: 14500, meta_ahorro: 10, revisado_en: Date.now(), cambios: { [msi]: { msi: 6 } }, plasticos: { 4021: { prod: 'likeu', color: 'rojo' } }, cortes: { 4021: { corte, pago: 20 } }, limites: { 4021: 45000 }, bienvenida: 1, bajas: { 'revista digital': iso(sumaDias(h, -20)) },
      fiscal: { rfc: 'EEAA900101AB1', nombre: 'ALEX EJEMPLO', cp: '03100', reg: ['605'], principal: '605', correo: 'alex@ejemplo.mx', modo: 'auto', correo_on: true } } };
  for (let i = 1; i <= 12; i++) { const f = mesMas(mesDe(iso(h)), -i) + '-01'; pon('Renta', 'servicios', 'renta y hogar', 4200, f, '7788', true); }
  if (h.getDate() > 1) pon('Renta', 'servicios', 'renta y hogar', 4200, mesDe(iso(h)) + '-01', '7788', true);
  // Un crédito de auto: el banco lo cobra solo y el correo dijo cuántos pagos van.
  for (let i = 7; i >= 0; i--) pon('Procredit', 'creditos', 'crédito de auto', 3890, mesMas(mesDe(iso(h)), -i - ult) + '-18', '7788', true);
  // Salud y escuela: lo que sí se puede facturar con un sueldo.
  const hace = (n) => iso(sumaDias(h, -n)), fac = (n, cat, sub, monto, dias, tj = '4021') => { pon(n, cat, sub, monto, hace(dias), tj, true); return { mov: `d${id}`, comercio: n, f: hace(dias), total: monto }; };
  fac('Dentista Sonrisa', 'salud', 'médico', 1200, 3); fac('Laboratorio Vida', 'salud', 'médico', 640, 12);
  // Un cobro doble, una comisión y una suscripción que volvió a cobrar: lo que «Dinero a tu favor» encuentra.
  for (const hr of ['14:02', '14:05']) pon('Zapatería León', 'compras', 'ropa y calzado', 849, hace(6), '4021', false, 'compra', hr);
  pon('Café Norte', 'comida', 'café', 172, iso(h), '4021', false, 'compra', '08:20'); pon('Tienda de la esquina', 'super', 'conveniencia', 64, iso(h), '7788', true, 'compra', '09:05');
  pon('Tienda en línea', 'compras', 'tienda en línea', 1290, hace(2), '4021', false, 'compra', '19:40');
  pon('Comisión por retiro', 'servicios', '', 48.72, hace(11), '7788', true);
  pon('Revista Digital', 'suscripciones', 'otra suscripción', 129, hace(38), '4021', false); pon('Revista Digital', 'suscripciones', 'otra suscripción', 129, hace(8), '4021', false);
  const FA = [{ ...fac('Dra. Ríos, pediatra', 'salud', 'médico', 900, 9), estado: 'pedida', datos: { campos: {} } }, { ...fac('Óptica Luz', 'salud', 'óptica', 1850, 34), estado: 'lista', sat: 'Vigente', uuid: '1A2B3C4D-0000-4000-8000-00000000E1E1', rfc_emisor: 'OLU900101AB1', rfc_receptor: 'EEAA900101AB1', datos: { cf: { uso: 'D01', reg: '605', forma: '04', iva: 255.17, sub: 1594.83, k: 'lentes', con: ['Lentes graduados con armazón'] } } },
    { ...fac('Colegio Arroyo', 'servicios', 'escuela', 3200, 17), estado: 'lista', sat: 'Vigente', datos: { cf: { uso: 'G03', reg: '605', forma: '03', iva: 0, sub: 3200, k: 'colegiatura', con: ['Colegiatura de primaria'] } } }];
  E.facturas = FA.map((x, i) => ({ id: `f${i}`, tienda: null, origen: 'demo', creado: `${x.f}T12:00:00`, uuid: x.estado === 'lista' ? `0000000${i}-0000-4000-8000-000000000000` : null, rfc_emisor: null, rfc_receptor: null, ...x }));
  M.sort((a, b) => (a.f + a.h).localeCompare(b.f + b.h)).reverse();
  E.dicc = D; E.datos = { movs: M, generado: E.perfil.ultima_sync };
  E.telUltimo = E.perfil.ultima_sync; E.telListo = E.lineaLista = true;
  E.benef = { 'bbva|azul': { prod: 'bbva|azul', estado: 'listo', visto: new Date(Date.now() - 2 * 864e5).toISOString(), tasas: {}, promos: [{ texto: 'Ejemplo: 2x1 en cine los miércoles', giro: 'cine', tasa: null, hasta: null }], ventajas: ['Ejemplo: sin anualidad'], fuentes: [], sin_cashback: true } };
  cargarAjustes(E.perfil.ajustes);
  E.aj.metas = [{ id: 'a1', n: 'Viaje a la playa', monto: 6000, partes: 8, desde: pagosEntre(iso(sumaDias(h, -45)), iso(h))[0] }];
  const g = (pagado_por, concepto, monto, dias, tipo = 'gasto') => ({ id: `x${dias}`, grupo_id: 'g1', tipo, pagado_por, autor: pagado_por === 'yo' ? 'demo' : null, f: iso(sumaDias(h, -dias)), monto, concepto, partes: tipo === 'pago' ? { yo: monto } : { yo: monto / 2, dani: monto / 2 }, mov_id: null });
  E.grupos = [{ id: 'g1', nombre: 'Casa', codigo: '000000000000', miembros: [{ id: 'yo', user_id: 'demo', nombre: 'Alex' }, { id: 'dani', user_id: null, nombre: 'Dani' }],
    gastos: [g('yo', 'Súper de la semana', 1180, 2), g('dani', 'Luz', 640, 6), g('yo', 'Gas', 520, 11)] }];
  preparar();
}
/* Las mismas llamadas que la base real, pero en memoria. */
function rpcDemo(fn, a) {
  const G = E.grupos, ok = (data) => ({ data, error: null });
  if (fn === 'grupo_crear') { const id = 'g' + Date.now(); G.push({ id, nombre: a.nombre, codigo: '000000000000', gastos: [], miembros: [{ id: id + 'y', user_id: 'demo', nombre: a.yo }, ...a.otros.map((n, i) => ({ id: id + i, user_id: null, nombre: n }))] }); return ok(id); }
  if (fn === 'grupo_anotar') { const id = 'n' + Date.now(); G.find((g) => g.id === a.grupo).gastos.push({ id, tipo: a.tipo, pagado_por: a.pagador, autor: 'demo', f: a.f, monto: a.monto, concepto: a.concepto, partes: a.partes, mov_id: a.mov }); for (const g of G) g.gastos.sort((x, y) => y.f.localeCompare(x.f)); return ok(id); }
  if (fn === 'grupo_quitar') { for (const g of G) g.gastos = g.gastos.filter((x) => x.id !== a.gasto); return ok(true); }
  if (fn === 'grupo_salir') { E.grupos = G.filter((g) => g.id !== a.grupo); return ok(true); }
  return { data: null, error: { message: 'Eso funciona al crear tu cuenta' } };
}
function entrarDemo() {
  E.demo = true;
  sb = { rpc: async (fn, a) => rpcDemo(fn, a), auth: { signOut: async () => {}, getSession: async () => ({ data: { session: null } }) } };
  crearDemo();
  document.documentElement.classList.add('es-demo');
  if (!$('#demo')) { const d = document.createElement('div'); d.id = 'demo'; d.className = 'demo'; d.innerHTML = '<span>Ejemplo con datos inventados</span><button data-acc="salirDemo">Usar con mis datos</button>'; document.body.append(d); }
  $('#barra').hidden = false; ir('inicio');
}
