/* Mis Finanzas — facturas: tu régimen, qué te conviene, pedirlas sin capturar y comprobarlas en el SAT.
   La tienda es quien timbra la factura; la app junta los datos, te lleva a su portal y revisa el resultado. Se carga antes que app.js. */
'use strict';

const SAT_CONSTANCIA = 'https://www.sat.gob.mx/portal/public/tramites/constancia-de-situacion-fiscal';
const SAT_CONCILIA = 'https://aplicacionesc.mat.sat.gob.mx/mx.gob.sat.agsc.solicitud.internet.cfdi.web/home.aspx';
const SAT_VERIFICA = 'https://verificacfdi.facturaelectronica.sat.gob.mx/';
const COLS_FAC = 'id,estado,mov,tienda,comercio,f,total,datos,uuid,rfc_emisor,rfc_receptor,sat,origen,creado';
const fiscalMio = () => E.aj.fiscal || {};
const conFiscal = () => !!(E.aj && E.aj.fiscal && (E.aj.fiscal.reg || []).length);
const datosListos = () => { const F = fiscalMio(); return !!(F.rfc && F.nombre && F.cp && conFiscal()); };
const facAuto = () => conFiscal() && fiscalMio().modo !== 'manual';
const nuevoId = () => (crypto.randomUUID ? crypto.randomUUID() : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) => (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16)));
const totalMov = (m) => m.bruto || (m.msi && m.msi.total) || (m.trozo && m.trozo.total) || m.m;
const enlaceSeguro = (u) => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) && !x.username && x.hostname.includes('.') ? x : null; } catch { return null; } };

/* ── Guardar y cargar ───────────────────────────────────────────────────── */
const facs = () => E.facturas || (E.facturas = []);
const facPorId = (id) => facs().find((f) => f.id === id);
function tocarFac() { E.facV = (E.facV || 0) + 1; }
const resumenCFDI = (x) => ({ fe: x.fe || '', uso: x.uso, reg: x.reg, forma: x.forma, iva: x.iva, sub: x.sub, moneda: x.moneda, k: conceptoDeCFDI(x), con: x.con.slice(0, 6).map((c) => c.d.slice(0, 90)) });
async function guardaFac(f, xml) {
  const i = facs().findIndex((x) => x.id === f.id); if (i < 0) facs().unshift(f); else facs()[i] = f; tocarFac();
  if (E.demo) return;
  const r = { id: f.id, estado: f.estado, mov: f.mov || null, tienda: f.tienda || null, comercio: (f.comercio || '').slice(0, 160) || null, f: f.f || null, total: f.total || null, datos: f.datos || {}, uuid: f.uuid || null, rfc_emisor: f.rfc_emisor || null, rfc_receptor: f.rfc_receptor || null, origen: f.origen || 'ticket', actualizado: new Date().toISOString() };
  if (xml) r.xml = xml;
  try { const { error } = await sb.from('facturas').upsert(r); if (error) throw error; delete f.sinSubir; } catch (e) { if (e && e.code === '23505') throw new Error('Esa factura ya la tienes.'); f.sinSubir = 1; } // sin red: se sube la próxima vez
  guardarCopia(); subirAgenda();
}
async function borraFac(f) {
  E.facturas = facs().filter((x) => x.id !== f.id); tocarFac(); quitarFotoFac(f.id); if (!E.demo) { await sb.from('facturas').delete().eq('id', f.id); guardarCopia(); }
}
async function cargarFacturas() {
  if (E.demo) return;
  const pend = facs().filter((f) => f.sinSubir), L = (await todas('facturas', COLS_FAC)).map((r) => ({ ...r, total: Number(r.total) || 0, datos: r.datos || {} })), hay = new Set(L.map((f) => f.id));
  E.facturas = [...pend.map((p) => p), ...L.filter((f) => !pend.some((p) => p.id === f.id))]; tocarFac();
  for (const p of pend) { if (p.xmlLocal && !hay.has(p.id)) { const x = p.xmlLocal; delete p.xmlLocal; await guardaFac(p, x).catch(() => {}); } else await guardaFac(p).catch(() => {}); }
  // Las que llegaron por correo: la app lee su XML una vez y guarda el resumen.
  const sin = facs().filter((f) => f.estado === 'lista' && f.uuid && !f.datos.sinXml && (!f.datos.cf || f.datos.cf.fe == null));
  for (let i = 0; i < sin.length; i += 25) {
    const { data } = await sb.from('facturas').select('id,xml').in('id', sin.slice(i, i + 25).map((f) => f.id));
    for (const d of data || []) { const f = facPorId(d.id), x = d.xml && leerCFDI(d.xml); if (!f || !x) continue; f.datos = { ...f.datos, cf: resumenCFDI(x) }; f.comercio = bonitoFac(f.comercio || x.ne); f.tienda = f.tienda || tiendaDe(x.ne) || null; await guardaFac(f); }
  }
  await casarFacturas(); await cargarRobot().catch(() => {});
  E.facturas.sort((a, b) => String(b.f || b.creado || '').localeCompare(String(a.f || a.creado || '')));
}
const bonitoFac = (s) => { s = sinSociedad(s || ''); return s.length > 3 && s === s.toUpperCase() ? s.toLowerCase().replace(/(^|[\s.(-])(\S)/g, (_, a, b) => a + b.toUpperCase()).replace(/\b(De|Del|La|Las|Los|Y|El)\b/g, (x) => x.toLowerCase()).replace(/^./, (x) => x.toUpperCase()) : s; };
/* Llegó la factura de un ticket que estaba pedido: se juntan en una sola. */
async function casarFacturas() {
  const ab = facs().filter((f) => f.estado === 'por' || f.estado === 'pedida');
  for (const f of facs().filter((x) => x.estado === 'lista' && !x.datos.ticket)) {
    const C = ab.filter((a) => a.total && Math.abs(a.total - f.total) < 0.02 && a.f && difDias(fecha(a.f), fecha(f.f)) >= -3 && difDias(fecha(a.f), fecha(f.f)) <= 90), t = C.find((a) => a.tienda && a.tienda === f.tienda) || C[0];
    if (!t) continue; ab.splice(ab.indexOf(t), 1); f.mov = t.mov || f.mov; f.tienda = f.tienda || t.tienda; f.comercio = t.comercio || f.comercio; f.datos = { ...f.datos, ticket: t.datos.campos || {}, foto: t.datos.foto ? t.id : undefined };
    await guardaFac(f); E.facturas = facs().filter((x) => x.id !== t.id); tocarFac(); if (!E.demo) await sb.from('facturas').delete().eq('id', t.id);
  }
}
/* La foto del ticket vive sólo en este teléfono. */
const fotoUrl = (id) => `./ticket-${id}.jpg`;
async function ponerFotoFac(id, dataUrl) { try { await (await caches.open(COPIA)).put(fotoUrl(id), new Response(dataUrl)); } catch { /* sin espacio */ } }
async function fotoDeFac(f) { const id = f && f.datos && (typeof f.datos.foto === 'string' ? f.datos.foto : f.id); try { const r = await (await caches.open(COPIA)).match(fotoUrl(id)); return r ? r.text() : ''; } catch { return ''; } }
async function quitarFotoFac(id) { try { await (await caches.open(COPIA)).delete(fotoUrl(id)); } catch { /* no había */ } }

/* ── Cada compra con su factura ─────────────────────────────────────────── */
function facEmp() {
  const k = `${E.facV || 0}|${E.movs.length}|${facs().length}`; if (E.facE && E.facE.k === k && E.facE.movs === E.movs) return E.facE;
  const de = emparejarFacturas(facs().filter((f) => f.estado !== 'no'), comprasFac()), por = {}; for (const [f, m] of Object.entries(de)) por[m] = facPorId(f);
  for (const f of facs()) if (f.estado === 'no' && f.mov) por[f.mov] = f;
  E.facE = { k, movs: E.movs, de, por }; return E.facE;
}
/* Cada compra una vez: a meses o en partes, la factura es una sola y por el total. */
const prestada = (m) => { const f = facEmp().por[m.id]; return !!(f && f.estado === 'no' && f.datos && f.datos.prestada); };
const comprasFac = () => E.movs.filter((m) => esGasto(m) && !m.credito && !m.pt && !/[#~]/.test(m.id));
const saleSola = (id, f) => { const s = (fiscalMio().solas || {})[id]; return !!(s && f >= s); };
const conConcepto = (m, f) => (f && f.datos && f.datos.concepto ? { ...m, concepto: f.datos.concepto } : (fiscalMio().que || {})[m.g] ? { ...m, concepto: fiscalMio().que[m.g] } : m);
/* Lo que valdría la pena pedir este año y todavía no tienes. */
function facPorPedir(v = 'si') {
  if (!conFiscal()) return [];
  const F = fiscalMio(), a = `${iso(hoy()).slice(0, 4)}-01-01`, { por } = facEmp();
  return comprasFac().filter((m) => m.f >= a && !por[m.id] && totalMov(m) >= 20).map((m) => ({ m, id: tiendaDe(`${m.nombre} ${m.c}`), v: convieneFacturar(conConcepto(m), F) })).filter((x) => x.v.v === v && !saleSola(x.id, x.m.f));
}
function plazoFac(f, id) {
  if (!f) return { t: '', d: 999 };
  const v = venceFactura(f, id), h = hoy(), d = difDias(h, fecha(v.tienda)), l = difDias(h, fecha(v.ley));
  if (d >= 0) return { d, t: d === 0 ? 'Hoy es el último día' : d === 1 ? 'Te queda 1 día' : d <= 45 ? `Te quedan ${d} días` : `Hasta el ${fDia(v.tienda)}`, c: d <= 5 ? 'aviso' : '' };
  if (l >= 0) return { d: l, tarde: 1, t: `La tienda ya cerró su plazo. Por ley puedes pedirla hasta el ${fDia(v.ley)}`, c: 'aviso' };
  return { d: -1, vencida: 1, t: 'Ya pasó el año de la compra', c: 'mal' };
}
const nuevoFac = (o) => ({ id: nuevoId(), estado: 'por', mov: null, tienda: null, comercio: '', f: iso(hoy()), total: 0, datos: { campos: {} }, origen: 'ticket', creado: new Date().toISOString(), ...o });
const facDeMov = (m) => { const id = tiendaDe(`${m.nombre} ${m.c}`); return nuevoFac({ mov: m.id, tienda: id || null, comercio: id ? TIENDAS_F[id].n : m.nombre, f: m.f, total: totalMov(m), datos: { campos: {}, h: m.h || '', efectivo: m.tj === 'EFECTIVO', nuevo: 1 }, origen: 'compra' }); };
const veredicto = (f) => { const m = E.movs.find((x) => x.id === (f.mov || facEmp().de[f.id])), k = f.datos.concepto || (f.datos.cf && f.datos.cf.k) || (f.datos.ck !== 'otro' && f.datos.ck) || (fiscalMio().que || {})[m && m.g] || ((!m || conceptoDe(m) === 'otro') && f.tienda && TIENDAS_F[f.tienda].k); return convieneFacturar(m && !k ? { ...m, efectivo: f.datos.efectivo } : { tipo: 'compra', nombre: f.comercio, c: '', tj: f.datos.efectivo ? 'EFECTIVO' : m ? m.tj : '', total: f.total, m: f.total, cat: m && m.cat, sub: m && m.sub, concepto: k || undefined }, fiscalMio()); };
const SEM = { si: ['bien', 'i-check', 'Sí te conviene'], quiza: ['aviso', 'i-alerta', 'Depende'], no: ['', 'i-x', 'No te devuelve nada'] };
const semaforo = (v) => `<span class="pildora ${SEM[v][0]}">${ic(SEM[v][1])}${SEM[v][2]}</span>`;

/* ── Pantalla ───────────────────────────────────────────────────────────── */
const filaFac = (f, extra) => { const v = veredicto(f), mal = f.estado === 'lista' && problemasDe(f).some((p) => p.mal), c = mal ? 'var(--critico)' : f.estado === 'lista' ? 'var(--bien)' : f.estado === 'pedida' ? 'var(--dato)' : 'var(--aviso)'; return `<button class="fila" data-acc="abrirFac" data-id="${esc(f.id)}"><span class="cat-ic" style="--c:${c}">${ic(mal ? 'i-alerta' : f.estado === 'lista' ? 'i-check' : f.estado === 'pedida' ? 'i-calendario' : 'i-factura')}</span><span class="cuerpo"><span class="t1">${esc(f.comercio || 'Ticket sin nombre')}</span><span class="t2">${extra || esc([f.f ? fDia(f.f) : 'Sin fecha', v.n].join(' · '))}</span></span><span class="monto num">${f.total ? fmt2(f.total) : 'Falta'}</span></button>`; };
const filaPedir = (x) => { const p = plazoFac(x.m.f, x.id); return `<button class="fila" data-acc="facMov" data-id="${esc(x.m.id)}"><span class="cat-ic" style="--c:${(CATS[x.m.cat] || CATS.otros).c}">${ic(`c-${x.m.cat}`)}</span><span class="cuerpo"><span class="t1">${esc(x.m.nombre)}</span><span class="t2">${esc(x.v.n)} · ${p.tarde ? `hasta el ${fDia(venceFactura(x.m.f, x.id).ley)}` : esc(p.t.toLowerCase())}</span></span><span class="monto num">${fmt2(totalMov(x.m))}<small>${esc(fDia(x.m.f))}</small></span></button>`; };
const subirArch = (id, clase, dentro, acepta = 'image/*,.pdf,application/pdf,.xml,text/xml,application/xml') => `<label class="${clase}" for="${id}">${dentro}</label><input id="${id}" class="solo-lector" type="file" accept="${acepta}" multiple>`;

function vistaFacturas() {
  const F = fiscalMio(), cab = `<header class="encabezado con-volver"><button class="icono-btn" data-acc="atras" aria-label="Regresar">${ic('i-izq')}</button><div><h1>Facturas</h1><div class="sub">Pide sólo las que te convienen</div></div></header>`;
  const heroe = `<section class="fa-heroe"><button class="fa-foto" data-acc="facFoto"><span class="fa-tk" aria-hidden="true"><i></i><i></i><i></i><i></i><b></b></span><span><b>Facturar un ticket</b><small>Enfócalo y lo leo solo</small></span></button><div class="fa-otros">${subirArch('faArch', '', `${ic('i-imagen')}Foto, PDF o XML`)}<button data-acc="facMano">${ic('i-lista')}A mano</button></div></section>`;
  if (!conFiscal()) return `${cab}<section class="tarjeta fa-ini"><span class="fa-sem"><i class="b"></i><i class="a"></i><i></i></span><h2>¿Cuál es tu régimen fiscal?</h2><p>Según tu régimen, unas facturas te regresan dinero y otras no te sirven de nada. Dímelo una vez y te aviso en cada compra.</p>${opcionesRegimen()}</section><div class="seccion"><h2>¿Traes un ticket?</h2></div>${heroe}`;
  const si = facPorPedir('si'), dep = facPorPedir('quiza'), por = facs().filter((f) => f.estado === 'por'), ped = facs().filter((f) => f.estado === 'pedida'), lis = facs().filter((f) => f.estado === 'lista'), mal = lis.filter((f) => problemasDe(f).some((p) => p.mal));
  const g = [...new Set(F.reg.map((r) => regDe(r).g))], ex = EXPLICA[g.find((x) => x !== 'nada') || g[0]] || EXPLICA.nada, a = iso(hoy()).slice(0, 4), an = resumenAnual(a);
  const kMes = mesDe(iso(hoy())), no = comprasFac().filter((m) => mesDe(m.f) === kMes && !facEmp().por[m.id] && convieneFacturar(conConcepto(m), F).v === 'no' && conceptoDe(m) !== 'nada');
  const lista = (t, L, fila, max, acc) => (L.length ? `<div class="seccion"><h2>${t}</h2>${L.length > max ? `<button class="enlace" data-acc="${acc}">${E.facTodo === acc ? 'Ver menos' : `Ver las ${L.length}`}</button>` : ''}</div><div class="tarjeta plana">${L.slice(0, E.facTodo === acc ? 60 : max).map((x) => fila(x)).join('')}</div>` : '');
  return `${cab}${heroe}
  <button class="tarjeta fa-reg" data-acc="facExplica"><span class="cat-ic" style="--c:var(--dato)">${ic(regDe(F.principal || F.reg[0]).ic)}</span><span class="cuerpo"><small>${esc(F.reg.map((r) => regDe(r).n).join(' y '))}</small><b>${esc(ex.t)}</b></span>${ic('i-der')}</button>
  ${mal.length ? `<div class="seccion"><h2>Hay que corregir</h2></div><div class="tarjeta plana">${mal.map((f) => filaFac(f, `<span class="sube">${esc(problemasDe(f).find((p) => p.mal).t)}</span>`)).join('')}</div>` : ''}
  ${lista('Te conviene pedirlas', si, filaPedir, 4, 'facTodoSi')}
  ${tarjetaRobot(por)}
  ${lista('Tickets por facturar', por, (f) => filaFac(f, textoRobot(f) || esc(plazoFac(f.f, f.tienda).t)), 5, 'facTodoPor')}
  ${lista('Ya las pediste', ped, (f) => filaFac(f, 'Esperando la factura'), 4, 'facTodoPed')}
  ${an.n || g.some((x) => x !== 'nada') ? `<div class="seccion"><h2>Tu ${a}</h2></div>${tarjetaAnual(an, a, g)}` : ''}
  ${lista('Listas', lis.filter((f) => !mal.includes(f)), (f) => filaFac(f, `${esc(fDia(f.f))} · ${/vigente/i.test(f.sat || '') ? 'Válida en el SAT' : f.uuid && !f.sat ? 'Comprobando en el SAT' : esc(f.sat || 'Sin XML')}`), 5, 'facTodoLis')}
  ${dep.length ? `<button class="salida" data-acc="facDepende"><span class="cat-ic" style="--c:var(--aviso)">${ic('i-alerta')}</span><span><b>${dep.length} ${dep.length === 1 ? 'compra depende' : 'compras dependen'} de para qué fue</b><small>${g.some((x) => ['negocio', 'resico', 'plataformas', 'empresa'].includes(x)) ? 'Dime cuáles fueron para trabajar' : 'Dime qué compraste'}</small></span>${ic('i-der')}</button>` : ''}
  ${no.length ? `<button class="salida" data-acc="facSaltar"><span class="cat-ic" style="--c:var(--texto-3)">${ic('i-x')}</span><span><b>Sáltate ${no.length} ${no.length === 1 ? 'compra' : 'compras'} de este mes</b><small>Facturarlas no te devuelve nada</small></span>${ic('i-der')}</button>` : ''}
  <div class="seccion"><h2>Cómo lo hacemos</h2></div>
  <div class="tarjeta plana lista-aj">
    <button class="item" data-acc="facModo" aria-pressed="${facAuto()}">${ic('i-chispa')}<span class="cuerpo">Automático<div class="texto-3 peq">${facAuto() ? 'Te aviso cuáles pedir y antes de que venzan' : 'Apagado: sólo cuando tú entres aquí'}</div></span><span class="sw ${facAuto() ? 'on' : ''}"></span></button>
    <button class="item" data-acc="facCorreo" aria-pressed="${!!F.correo_on}">${ic('i-correo')}<span class="cuerpo">Juntar las que lleguen a mi correo<div class="texto-3 peq">${F.correo_on ? 'Las reviso en el SAT al llegar' : 'Sólo guarda archivos con tu RFC'}</div></span><span class="sw ${F.correo_on ? 'on' : ''}"></span></button>
    <button class="item" data-acc="facDatos">${ic('cr-persona')}<span class="cuerpo">Mis datos para facturar</span><span class="valor">${datosListos() ? 'Completos' : '<b class="sube">Faltan</b>'}</span>${ic('i-der')}</button>
    ${lis.some((f) => f.uuid) ? `<button class="item" data-acc="facZip">${ic('i-descargar')}<span class="cuerpo">Mandarlas a mi contador</span><span class="valor">ZIP</span>${ic('i-der')}</button>` : ''}
    <button class="item" data-acc="facQueja">${ic('i-alerta')}<span class="cuerpo">No me quieren facturar</span>${ic('i-der')}</button>
  </div>
  <p class="texto-3 peq" style="margin:10px 4px 0">La factura la hace la tienda. En las que se puede, lleno su página y la pido por ti; en las demás te la dejo lista. Siempre reviso que salga bien. Nunca te pido tu contraseña del SAT ni tu e.firma.</p>`;
}

/* ── El año: cuánto llevas para tu declaración ──────────────────────────── */
function resumenAnual(a) {
  const R = { n: 0, per: 0, fuera: 0, neg: 0, iva: 0 };
  for (const f of facs()) {
    if (f.estado !== 'lista' || String(f.f).slice(0, 4) !== a || /cancel/i.test(f.sat || '')) continue; const c = f.datos.cf || {}, u = c.uso || ''; R.n++;
    if (problemasDe(f).some((p) => p.mal)) continue;
    if (u[0] === 'D') R[FUERA_TOPE.includes(u) ? 'fuera' : 'per'] += f.total; else if (/^[GI]/.test(u) && convieneFacturar({ tipo: 'compra', concepto: f.datos.concepto || c.k, m: f.total, tj: c.forma === '01' ? 'EFECTIVO' : '' }, fiscalMio()).v !== 'no') { R.neg += c.sub || f.total; R.iva += c.iva || 0; }
  }
  return R;
}
function tarjetaAnual(R, a, g) {
  const per = g.some((x) => ['personal', 'negocio', 'renta', 'plataformas'].includes(x)), neg = g.some((x) => ['negocio', 'empresa', 'resico', 'plataformas'].includes(x)), completo = E.movs.some((m) => m.f <= `${a}-01-31`), ing = completo ? E.movs.filter((m) => esIngreso(m) && m.f.startsWith(a)).reduce((s, m) => s + m.m, 0) : 0, tope = topePersonal(+a, ing);
  if (!per && !neg) return `<div class="tarjeta"><p class="texto-2" style="margin:0">Con tu régimen no hay nada que restar este año.</p></div>`;
  return `<div class="tarjeta fa-anio">${per ? `<div class="medidor-t"><span>Para tu declaración de abril de ${+a + 1}</span><b class="num">${fmt(R.per + R.fuera)}</b></div><div class="medidor"><i style="width:${Math.min(100, (R.per / tope) * 100).toFixed(1)}%"></i></div><div class="medidor-pie"><span>${R.per + R.fuera ? 'Se resta de lo que ganaste' : 'Aún sin facturas de salud o escuela'}</span><span class="num">tope cerca de ${fmt(tope)}</span></div>` : ''}${neg ? `<div class="medidor-t" ${per ? 'style="margin-top:16px"' : ''}><span>${g.includes('resico') && !g.includes('negocio') ? 'IVA que puedes recuperar' : 'Gastos de tu trabajo con factura'}</span><b class="num">${fmt(g.includes('resico') && !g.includes('negocio') ? R.iva : R.neg)}</b></div>${R.iva && !g.includes('resico') ? `<div class="medidor-pie"><span>IVA de esas facturas</span><span class="num">${fmt(R.iva)}</span></div>` : ''}` : ''}</div>`;
}

/* ── Régimen ────────────────────────────────────────────────────────────── */
const opcionesRegimen = () => `<div class="fa-ops">${subirArch('faCons', 'salida', `<span class="cat-ic" style="--c:var(--acento)">${ic('i-factura')}</span><span><b>Subir mi constancia</b><small>PDF o foto. Lleno todo solo</small></span>${ic('i-der')}`)}
  <button class="salida" data-acc="facQR"><span class="cat-ic" style="--c:var(--dato)">${ic('i-qr')}</span><span><b>Escanear su código QR</b><small>El de tu constancia o tu cédula</small></span>${ic('i-der')}</button>
  <button class="salida" data-acc="facElegir"><span class="cat-ic" style="--c:var(--bien)">${ic('i-lista')}</span><span><b>Elegirlo yo</b><small>Con ejemplos, sin papeles</small></span>${ic('i-der')}</button></div>
  <p class="texto-3 peq" style="margin:14px 2px 0">¿No tienes tu constancia? <a href="${SAT_CONSTANCIA}" target="_blank" rel="noopener">Descárgala gratis del SAT</a>. Se lee en tu teléfono y no se guarda el archivo.</p>`;
const hojaRegimen = () => { abrirHoja(`${cabHoja('Tu régimen fiscal')}${opcionesRegimen()}${errorHoja()}`); };
function hojaElegirReg(todos) {
  const R = E.regSel || (E.regSel = new Set(fiscalMio().reg || [])), L = todos ? Object.keys(REGIMENES) : [...new Set([...REG_COMUNES, ...R])];
  abrirHoja(`${cabHoja('¿Cómo ganas dinero?')}<p class="texto-2" style="margin:0 2px 12px">Puedes elegir más de uno.</p><div class="fa-regs">${L.map((r) => `<button class="${R.has(r) ? 'on' : ''}" aria-pressed="${R.has(r)}" data-acc="facReg" data-r="${r}" data-t="${todos ? 1 : ''}">${ic(REGIMENES[r].ic)}<span><b>${esc(REGIMENES[r].q)}</b><small>${esc(REGIMENES[r].n)}</small></span><i>${ic('i-check')}</i></button>`).join('')}</div>
    ${todos ? '' : '<button class="enlace mas-p" data-acc="facRegTodos">Ver todos los regímenes</button>'}<button class="btn primario ancho" style="margin-top:12px" data-acc="facRegOk" ${R.size ? '' : 'disabled'}>Continuar</button>`);
}
/* Los datos que pide cualquier tienda. Lo leído de la constancia llega ya puesto. */
function hojaDatosFiscales(d, leida) {
  d = d || fiscalMio(); const reg = d.reg || [], correo = d.correo || miGmail() || (E.usuario && !cuentaSinCorreo() && E.usuario.email) || ''; E.facBor = { ...d, reg };
  abrirHoja(`${cabHoja(leida ? 'Revisa que esté bien' : 'Mis datos para facturar')}
    ${leida ? `<p class="pildora bien" style="margin:0 0 14px">${ic('i-check')}Leído de tu constancia</p>` : ''}
    <label class="campo"><span>RFC</span><input id="faRfc" value="${esc(d.rfc || '')}" maxlength="13" autocapitalize="characters" autocomplete="off" spellcheck="false" placeholder="13 letras y números"></label>
    <label class="campo"><span>Nombre, igual que en tu constancia</span><input id="faNom" value="${esc(d.nombre || '')}" autocapitalize="characters" autocomplete="off" placeholder="Sin acentos ni «S.A. de C.V.»"></label>
    <div class="dos"><label class="campo"><span>Código postal fiscal</span><input id="faCp" value="${esc(d.cp || '')}" inputmode="numeric" maxlength="5" autocomplete="off"></label>
    <label class="campo"><span>Correo</span><input id="faCor" type="email" value="${esc(correo)}" autocomplete="email"></label></div>
    <div class="campo"><span>Régimen</span><button class="fa-regb" data-acc="facElegir">${reg.length ? esc(reg.map((r) => `${r} ${regDe(r).n}`).join(', ')) : 'Elegir'}${ic('i-der')}</button></div>
    ${conCorreo() ? `<button class="interruptor" data-acc="facBorCorreo" aria-pressed="${d.correo_on !== false}"><span><b>Juntar las facturas de mi correo</b><small>Busca archivos XML con tu RFC y guarda sólo esos</small></span><span class="sw ${d.correo_on !== false ? 'on' : ''}"></span></button>` : ''}
    ${errorHoja()}<button class="btn primario ancho" style="margin-top:8px" data-acc="facGuardaDatos">Guardar</button>
    ${leida ? '' : `<button class="enlace mas-p" data-acc="facRegimen">Llenarlos con mi constancia</button>`}`);
}
function leerDatosHoja() { if (!$('#faRfc')) return E.facBor || {}; return { ...(E.facBor || {}), rfc: $('#faRfc').value.toUpperCase().replace(/[^A-ZÑ&\d]/g, ''), nombre: sinSociedad($('#faNom').value), cp: $('#faCp').value.replace(/\D/g, ''), correo: $('#faCor').value.trim() }; }
function guardaFiscal(d) {
  const ant = fiscalMio(), reg = (d.reg || []).map(String), pr = ['612', '601', '605', '606', '625', '626'].find((r) => reg.includes(r)) || reg[0];
  E.aj.fiscal = { ...ant, ...d, reg, principal: reg.includes(String(ant.principal)) ? ant.principal : pr, modo: ant.modo || 'auto', correo_on: d.correo_on == null ? (ant.correo_on == null ? conCorreo() : ant.correo_on) : d.correo_on, f: iso(hoy()) }; tocarFac(); guardarAjustes();
}
/* Qué sí, qué depende y qué no, con tus propias compras. */
function hojaExplica(g) {
  const F = fiscalMio(), G = [...new Set(F.reg.map((r) => regDe(r).g))]; g = G.includes(g) ? g : G.find((x) => x !== 'nada') || G[0]; const x = EXPLICA[g], a = iso(hoy()).slice(0, 4);
  const C = { si: [0, 0], quiza: [0, 0], no: [0, 0] }; for (const m of comprasFac()) if (m.f.startsWith(a) && conceptoDe(m) !== 'nada') { const v = convieneFacturar(conConcepto(m), F).v; C[v][0]++; C[v][1] += totalMov(m); }
  const tot = C.si[1] + C.quiza[1] + C.no[1], li = (L, c, i) => (L && L.length ? `<ul class="fa-li ${c}">${L.map((t) => `<li>${ic(i)}<span>${esc(t)}</span></li>`).join('')}</ul>` : '');
  abrirHoja(`${cabHoja(F.reg.filter((r) => regDe(r).g === g).map((r) => regDe(r).n).join(' y '))}
    ${G.length > 1 ? `<div class="seg" style="margin-bottom:14px">${G.map((k) => `<button class="${k === g ? 'on' : ''}" data-acc="facExplica" data-g="${k}">${esc(regDe(F.reg.find((r) => regDe(r).g === k)).n.split(/[ ,]/)[0])}</button>`).join('')}</div>` : ''}
    <h2 class="fa-t">${esc(x.t)}</h2><p class="texto-2" style="margin:0 0 6px">${esc(x.d)}</p>
    ${x.si && x.si.length ? `<h4>Sí te conviene</h4>${li(x.si, 'b', 'i-check')}` : ''}${x.quiza ? `<h4>Depende</h4>${li(x.quiza, 'a', 'i-alerta')}` : ''}<h4>No te devuelve nada</h4>${li(x.no, 'n', 'i-x')}
    ${tot ? `<h4>Tus compras de ${a}</h4><div class="pila alta">${[['si', 'var(--bien)'], ['quiza', 'var(--aviso)'], ['no', 'var(--sup-3)']].map(([k, c]) => (C[k][1] ? `<i style="width:${((C[k][1] / tot) * 100).toFixed(1)}%;background:${c}"></i>` : '')).join('')}</div><div class="datos">${[['si', 'Te conviene', 'var(--bien)'], ['quiza', 'Depende', 'var(--aviso)'], ['no', 'No hace falta', 'var(--sup-3)']].filter(([k]) => C[k][0]).map(([k, n, c]) => `<div><span><i class="pt" style="background:${c}"></i>${n} · ${C[k][0]}</span><b class="num">${fmt(C[k][1])}</b></div>`).join('')}</div>` : ''}
    <p class="texto-3 peq" style="margin:12px 2px">Según la Ley del ISR y el SAT, en ${a}. Es una guía: tu contador conoce tu caso.</p>
    <div class="dos"><button class="btn" data-acc="facRegimen">Cambiar régimen</button><button class="btn primario" data-acc="cerrar">Entendido</button></div>`, () => { if (E.vista === 'facturas') repintar(); });
}

/* ── Leer lo que subas: constancia, ticket o factura ────────────────────── */
const lienzoAJpg = (c, max = 1300) => { const k = Math.min(1, max / Math.max(c.width, c.height * 0.45)), d = document.createElement('canvas'); d.width = Math.round(c.width * k); d.height = Math.round(c.height * k); d.getContext('2d').drawImage(c, 0, 0, d.width, d.height); return d.toDataURL('image/jpeg', 0.72); };
function hojaLeyendo(t, foto) { abrirHoja(`${cabHoja(t)}${foto ? `<div class="fa-lee"><img alt="" src="${foto}"><i></i></div>` : ''}<div class="vacio es-lee"><span class="gira">${ic('i-actualizar')}</span><b>Leyendo…</b><p id="faAvance">Tarda unos segundos. Se lee aquí, en tu teléfono.</p></div>`); }
/* Un archivo → { tipo: 'factura' | 'constancia' | 'ticket', … } */
async function leerParaFactura(a) {
  if (a.size > 25e6) throw new Error('El archivo es demasiado grande.');
  const buf = await a.arrayBuffer(), ini = new TextDecoder().decode(new Uint8Array(buf.slice(0, 400)));
  if (/\.xml$/i.test(a.name || '') || /^\s*(\uFEFF)?<\?xml|<cfdi:/i.test(ini)) { const xml = new TextDecoder().decode(buf).replace(/^\uFEFF/, ''), x = leerCFDI(xml); if (!x || !UUID_RE.test(x.uuid)) throw new Error('Ese archivo no es una factura del SAT.'); return { tipo: 'factura', x, xml }; }
  let lineas = [], qrs = [], foto = '';
  if (ini.includes('%PDF-')) {
    const pags = await abrirPdf(buf), texto = pags.reduce((s, p) => s + p.reduce((a, z) => a + z.s.length, 0), 0); if (texto > 30) lineas = aRenglones(pags).map((r) => r.map((z) => z.s).join(' '));
    await pintarPdf(buf, undefined, 3, async (c) => { if (!foto) foto = lienzoAJpg(c); qrs.push(...await qrsDeImagen(c, c.width, c.height)); if (texto <= 30) lineas.push(...await textoDeTicket(c, c.width, c.height)); });
  } else {
    const i = await aImagen(a).catch(() => { throw new Error('No pude abrir esa imagen.'); }), c = document.createElement('canvas'), k = Math.min(1, 2600 / Math.max(i.naturalWidth, i.naturalHeight * 0.4)); c.width = Math.round(i.naturalWidth * k); c.height = Math.round(i.naturalHeight * k); c.getContext('2d', { willReadFrequently: true }).drawImage(i, 0, 0, c.width, c.height);
    foto = lienzoAJpg(recortarPapel(c, c.width, c.height).f); qrs = await qrsDeImagen(c, c.width, c.height).catch(() => []); if (qrs.some(qrDelSat)) return { tipo: 'constancia', qr: qrs.map(qrDelSat).find(Boolean) }; lineas = await textoDeTicket(c, c.width, c.height);
  }
  return clasificar(lineas, qrs, foto);
}
function clasificar(lineas, qrs, foto) {
  const T = mayus(lineas.join('\n')), qf = qrs.map(qrDeFactura).find(Boolean), qs = qrs.map(qrDelSat).find(Boolean);
  if (/CONSTANCIA DE SITUACION FISCAL|CEDULA DE (IDENTIFICACION|DATOS) FISCAL/.test(T) || (qs && /RFC|CONTRIBUYENTE/.test(T))) return { tipo: 'constancia', d: leerConstancia(lineas.join('\n')), qr: qs };
  const u = T.match(/[0-9A-F]{8}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{12}/);
  if (qf || (u && /FOLIO FISCAL|SELLO DIGITAL|CFDI/.test(T))) return { tipo: 'factura', pdf: qf || { uuid: u[0], total: leerTicket(lineas).total }, f: leerTicket(lineas).f, ne: '' };
  return { tipo: 'ticket', t: leerTicket(lineas, qrs), foto, lineas, qrs };
}
async function recibirArchivos(L, para) {
  if (!L.length) return; hojaLeyendo(L.length > 1 ? `Leyendo ${L.length} archivos` : 'Leyendo');
  let ult = null, n = 0, err = '';
  for (const a of L.slice(0, 40)) {
    const av = $('#faAvance'); if (av && L.length > 1) av.textContent = `${++n} de ${L.length}`;
    try { const r = await leerParaFactura(a); if (L.length === 1) { await atender(r, para); return; } ult = r.tipo === 'factura' ? await guardarFactura(r) : r.tipo === 'ticket' ? await guardarTicket(r) : ult; } catch (e) { err = e.message; if (L.length === 1) { fallaLectura(err, para); return; } }
  }
  cerrarHojaSinGuardar(); if (ult) comprobarSat(); if (E.vista === 'facturas') repintar(); avisar(err ? `Algunos no se pudieron leer: ${err}` : 'Listo, ya están guardados');
}
async function atender(r, para) {
  if (r.tipo === 'constancia') { if (r.qr && !(r.d && r.d.rfc && r.d.reg.length)) return leerQrSat(r.qr, r.d); if (!r.d.rfc && !r.d.reg.length) return fallaLectura('No distinguí tus datos. Prueba con el PDF que te da el SAT.', para, 1); return hojaDatosFiscales({ ...fiscalMio(), ...limpios(r.d) }, true); }
  if (r.tipo === 'factura') { const f = await guardarFactura(r); comprobarSat(); return hojaLista(f); }
  if (para === 'constancia') return fallaLectura('Eso no parece tu constancia. Usa el PDF que te da el SAT o escanea su QR.', para, 1);
  const f = await guardarTicket(r, para); hojaTicket(f);
}
const limpios = (d) => ({ rfc: d.rfc, nombre: d.nombre, cp: d.cp, reg: d.reg });
function fallaLectura(t, para, cons) {
  abrirHoja(`${cabHoja('No lo pude leer')}${vacio('i-alerta', t, cons ? '' : 'Tu foto no se perdió. Puedes tomar otra o escribir los datos.')}<div class="dos"><button class="btn" data-acc="${cons ? 'facElegir' : 'facMano'}">${cons ? 'Elegirlo yo' : 'Escribirlo'}</button><button class="btn primario" data-acc="${cons ? 'facRegimen' : 'facFoto'}">Otra vez</button></div>`);
}
async function leerQrSat(url, d) {
  hojaLeyendo('Tu constancia'); const a = $('#faAvance'); if (a) a.textContent = 'Preguntándole a la página del SAT…';
  try { const r = await llamar('facturas', { accion: 'qr', url }), x = leerConstancia(r.texto); if (!x.rfc && !x.reg.length) throw new Error('El SAT no mostró tus datos. Sube el PDF de tu constancia.'); hojaDatosFiscales({ ...fiscalMio(), ...limpios(x) }, true); } catch (e) { fallaLectura(e.message, 'constancia', 1); }
}
async function guardarTicket(r, para) {
  const t = r.t, ant = para && (facPorId(para) || (E.facTmp && E.facTmp.id === para ? E.facTmp : null)), m = ant ? null : movDeTicket(t, comprasFac().filter((x) => !facEmp().por[x.id])), n = tiendaDe(t.comercio);
  const f = ant ? { ...ant, datos: { ...ant.datos } } : nuevoFac({}); delete f.datos.nuevo;
  f.tienda = t.tienda || f.tienda || (m && tiendaDe(`${m.nombre} ${m.c}`)) || n || null; f.comercio = f.tienda ? TIENDAS_F[f.tienda].n : (m && m.nombre) || f.comercio || bonitoFac(t.comercio); f.mov = f.mov || (m && m.id) || null;
  if (!ant || !f.total) f.total = t.total || f.total; if (t.f && (!ant || !ant.mov)) f.f = t.f; else if (!t.f && m) f.f = m.f; if (!t.f && !m && !ant) f.f = '';
  f.datos = { ...f.datos, campos: { ...f.datos.campos, ...t.campos }, h: t.h || f.datos.h || '', url: t.url || f.datos.url || '', rfcE: t.rfc || f.datos.rfcE || '', ck: t.concepto || f.datos.ck || '', efectivo: t.efectivo == null ? f.datos.efectivo : t.efectivo, foto: r.foto ? 1 : f.datos.foto };
  if (f.datos.efectivo == null && m) f.datos.efectivo = m.tj === 'EFECTIVO';
  if (r.foto) await ponerFotoFac(f.id, r.foto); await guardaFac(f); return f;
}
async function guardarFactura(r) {
  const F = fiscalMio(), x = r.x || null, q = r.pdf || {}, uuid = x ? x.uuid : q.uuid, ya = facs().find((f) => f.uuid === uuid);
  if (x && x.tipo !== 'I') throw new Error(x.tipo === 'N' ? 'Ese es tu recibo de nómina, no una compra.' : x.tipo === 'P' ? 'Ese es un complemento de pago. Falta la factura.' : 'Eso no es la factura de una compra.');
  const f = ya || nuevoFac({ origen: 'archivo', datos: {} }); Object.assign(f, { estado: 'lista', uuid, f: x ? x.f : f.f && ya ? f.f : r.f || iso(hoy()), total: x ? x.total : q.total || f.total, rfc_emisor: x ? x.re : q.re || f.rfc_emisor, rfc_receptor: x ? x.rr : q.rr || f.rfc_receptor || F.rfc });
  if (x) { f.comercio = bonitoFac(x.ne) || f.comercio; f.tienda = tiendaDe(x.ne) || f.tienda; f.datos = { ...f.datos, cf: resumenCFDI(x), sinXml: undefined }; } else if (!f.datos.cf) f.datos = { ...f.datos, sinXml: 1 };
  if (E.demo) f.sat = 'Vigente';
  await guardaFac(f, r.xml); if (f.sinSubir && r.xml) f.xmlLocal = r.xml; await casarFacturas(); if (!f.comercio) { const m = E.movs.find((z) => z.id === (f.mov || facEmp().de[f.id])); f.comercio = m ? m.nombre : 'Factura'; }
  return f;
}
const comprobarSat = async () => { if (E.demo) return; try { const r = await llamar('facturas', { accion: 'sat' }); if (r.revisadas) { await cargarFacturas(); if (E.vista === 'facturas') repintar(); const h = $('#hoja [data-lista]'); if (h && !$('#hoja').hidden && facPorId(h.dataset.lista)) hojaLista(facPorId(h.dataset.lista)); } } catch { /* se revisa solo más tarde */ } };

/* ── Tomar la foto ──────────────────────────────────────────────────────── */
function fotoTicket(para) {
  cerrarHojaSinGuardar();
  abrirCamara({ modo: 'ticket', para, alArchivo: (L) => recibirArchivos(L, para),
    alQR: (t) => { const s = qrDelSat(t), f = qrDeFactura(t); if (s) { leerQrSat(s); return true; } if (f) { atender({ tipo: 'factura', pdf: f }).catch((e) => fallaLectura(e.message)); return true; } return false; },
    al: async (r) => {
      if (!r) return para ? hojaTicket(facPorId(para) || E.facTmp) : ACC.facMano();
      const papel = recortarPapel(r.lienzo, r.lienzo.width, r.lienzo.height).f, foto = lienzoAJpg(papel); hojaLeyendo('Tu ticket', foto);
      try { const c = r.lienzo, qrs = r.qrs.length ? r.qrs : await qrsDeImagen(c, c.width, c.height).catch(() => []), R = clasificar(await textoDeTicket(papel, papel.width, papel.height), qrs, foto); if (R.tipo === 'ticket') { const b = qrs.find((q) => /^\d[\d ]{12,40}$/.test(q)); if (b && !R.t.campos.barras) R.t.campos.barras = b.replace(/\D/g, ''); } await atender(R, para); } catch (e) { const f = await guardarTicket({ t: { campos: {}, total: 0, f: '', h: '', url: '', comercio: '', tienda: '' }, foto }, para); hojaTicket(f, e.message); }
    } });
}
/* Volvió de «Volver a preguntar»: sigue donde estaba. */
function reabrirCamara() {
  let x = null; try { x = JSON.parse(sessionStorage.getItem('mf_cam')); sessionStorage.removeItem('mf_cam'); } catch { /* nada */ }
  if (x && Date.now() - x.t < 60000) { if (x.modo === 'qr') fotoConstancia(); else fotoTicket(facPorId(x.para) ? x.para : undefined); }
}
const fotoConstancia = () => { cerrarHojaSinGuardar(); abrirCamara({ modo: 'qr', al: () => hojaElegirReg(), alArchivo: (L) => recibirArchivos(L, 'constancia'), alQR: (t) => { const s = qrDelSat(t); if (s) leerQrSat(s); return !!s; } }); };

/* ── Revisar el ticket ──────────────────────────────────────────────────── */
const camposDe = (f) => { const t = tiendaF(f.tienda), c = f.datos.campos || {}; return [...new Set([...(t && t.pide ? t.pide : []), ...Object.keys(c)])].filter((k) => CAMPO[k]); };
const QUE_FUE = [['medico', 'Salud'], ['colegiatura', 'Escuela'], ['lentes', 'Lentes'], ['gasolina', 'Gasolina'], ['restaurante', 'Comida'], ['trabajo', 'Para trabajar'], ['personal', 'Personal']];
function hojaTicket(f, nota) {
  E.facTmp = f; const v = veredicto(f), duda = !f.tienda && (v.k === 'otro' || f.datos.concepto || (v.v === 'quiza' && conFiscal())), C = camposDe(f), nada = !f.total && !f.comercio;
  abrirHoja(`${cabHoja(nada ? 'Escribe lo del ticket' : 'Revisa tu ticket')}${nota ? `<p class="pildora aviso" style="margin:0 0 12px">${ic('i-alerta')}${esc(nota)}</p>` : ''}
    <div class="fa-tique"><div id="faFoto"></div><div class="fa-dat"><label class="campo"><span>Tienda</span><input id="tkN" value="${esc(f.comercio || '')}" list="faTiendas" autocomplete="off" placeholder="¿Dónde fue?"></label><datalist id="faTiendas">${Object.values(TIENDAS_F).map((t) => `<option value="${esc(t.n)}">`).join('')}</datalist>
    <div class="dos"><label class="campo"><span>Total</span><input id="tkT" inputmode="decimal" value="${f.total ? f.total.toFixed(2) : ''}" placeholder="0.00"></label><label class="campo"><span>Fecha</span><input id="tkF" type="date" value="${esc(f.f || '')}" max="${iso(hoy())}"></label></div></div></div>
    ${C.length ? `<h4>Lo que pide ${esc(f.tienda ? TIENDAS_F[f.tienda].n : 'la tienda')}</h4>${C.map((k) => `<label class="campo ${f.datos.campos[k] ? '' : 'falta'}"><span>${esc(CAMPO[k][0])}${f.datos.campos[k] ? '' : ' · búscalo en tu ticket'}</span><input data-campo="${k}" value="${esc(f.datos.campos[k] || '')}" autocomplete="off" autocapitalize="characters" spellcheck="false"></label>`).join('')}` : ''}
    ${duda ? `<h4>¿Qué fue?</h4><div class="chips fa-q">${QUE_FUE.map(([k, n]) => `<button class="chip ${v.k === k || f.datos.concepto === k ? 'on' : ''}" data-acc="facQue" data-k="${k}">${n}</button>`).join('')}</div>` : ''}
    <div class="fa-ver">${conFiscal() ? `${semaforo(v.v)}<p>${esc(v.por)}</p>` : `<button class="enlace" data-acc="facRegimen">Dime tu régimen y te digo si te conviene</button>`}</div>
    ${errorHoja()}${conFiscal() && v.v === 'no' && !nada ? `<button class="btn primario ancho" data-acc="facSinCaso">Entonces no la pido</button><button class="btn ancho" style="margin-top:8px" data-acc="facSeguir">Facturarla de todos modos</button>` : `<button class="btn primario ancho" data-acc="facSeguir">Seguir</button>`}
    <div class="fa-pie"><button class="enlace" data-acc="facOtraFoto">${f.datos.foto ? '¿Ticket largo? Foto de otra parte' : 'Tomarle foto'}</button><button class="enlace sube" data-acc="facBorrar">Borrar</button></div>`);
  if (f.datos.foto) fotoDeFac(f).then((u) => { const d = $('#faFoto'); if (u && d) d.innerHTML = `<button data-acc="facVerFoto" aria-label="Ver la foto en grande"><img alt="Tu ticket" src="${u}"></button>`; });
}
function leerHojaTicket() {
  const f = E.facTmp; if (!f || !$('#tkN')) return f; const n = $('#tkN').value.trim(), id = tiendaDe(n) || (n === f.comercio ? f.tienda : null), T = parseFloat($('#tkT').value.replace(/[^\d.]/g, '')) || 0; f.datos = { ...f.datos, campos: { ...f.datos.campos } };
  document.querySelectorAll('#hoja [data-campo]').forEach((i) => { const w = i.value.trim(); if (w) f.datos.campos[i.dataset.campo] = w; else delete f.datos.campos[i.dataset.campo]; });
  Object.assign(f, { comercio: n, tienda: id || null, total: T, f: $('#tkF').value || '' }); if (!f.mov && T) { const m = movDeTicket({ total: T, f: f.f, comercio: n }, comprasFac().filter((x) => !facEmp().por[x.id])); if (m) f.mov = m.id; } return f;
}

/* ── Pedirla ────────────────────────────────────────────────────────────── */
function listaCopiar(f, v) {
  const F = fiscalMio(), c = f.datos.campos || {}, L = camposDe(f).filter((k) => c[k]).map((k) => [CAMPO[k][0], c[k]]);
  if (f.total) L.push(['Total', f.total.toFixed(2)]); if (f.f) L.push(['Fecha', f.f.split('-').reverse().join('/')]); if (f.datos.h) L.push(['Hora', f.datos.h]);
  return L.concat([['RFC', F.rfc], ['Nombre', F.nombre], ['Código postal', F.cp], ['Régimen', `${v.reg} ${regDe(v.reg).n}`, v.reg], ['Uso de la factura', `${v.uso} ${USOS[v.uso]}`, v.uso], ['Correo', F.correo]].filter((x) => x[1]));
}
function hojaPedir(f) {
  E.facTmp = f; const t = tiendaF(f.tienda), v = veredicto(f), p = plazoFac(f.f, f.tienda), u = enlaceSeguro((t && t.url) || f.datos.url), modo = t && t.modo ? t.modo : u ? 'portal' : 'mensaje', falta = t && t.pide && !camposDe(f).some((k) => f.datos.campos[k]), sola = saleSola(f.tienda, f.f), L = listaCopiar(f, v);
  if (E.copiaDe !== f.id) { E.copiaDe = f.id; E.copiaI = 0; } const i = Math.min(E.copiaI || 0, L.length);
  const cima = `<div class="fa-cima"><b>${esc(f.comercio || 'Compra')}</b><span class="num">${f.total ? fmtMX2.format(f.total) : 'Sin monto'}</span><small>${f.f ? esc(fDiaLargo(f.f)) : 'Sin fecha'}</small></div><div class="fa-ver">${semaforo(v.v)}<p>${esc(v.por)}</p></div>${f.estado !== 'pedida' && p.t ? `<p class="fa-plazo ${p.c || ''}">${ic('i-calendario')}${esc(p.t)}</p>` : ''}`;
  const pie = `<div class="fa-pie"><button class="enlace" data-acc="facQueja">No me quieren facturar</button><button class="enlace" data-acc="facEditar">${f.datos.nuevo ? 'Poner los datos' : 'Corregir datos'}</button></div><div class="fa-pie"><button class="enlace" data-acc="facNoQuiero">No la voy a pedir</button><button class="enlace" data-acc="facPreste">Presté mi tarjeta</button>${subirArch('faLlego', 'enlace', 'Ya la tengo')}</div>${errorHoja()}`;
  let cuerpo;
  if (!conFiscal() || !datosListos()) cuerpo = `<div class="llamado" style="margin-top:14px"><button class="toda" data-acc="${conFiscal() ? 'facDatos' : 'facRegimen'}"><span class="ic">${ic('cr-persona')}</span><span><b>Faltan tus datos fiscales</b><span>Se piden una sola vez</span></span></button>${ic('i-der')}</div>`;
  else if (f.estado === 'pedida') cuerpo = `<div class="fa-espera">${ic('i-calendario')}<b>Ya la pediste</b><span>${fiscalMio().correo_on ? 'Cuando llegue a tu correo la guardo y la reviso en el SAT.' : 'Cuando te llegue, súbela y la reviso en el SAT.'}</span></div>${subirArch('faLlegoB', 'btn primario ancho', `${ic('i-mas')}Ya me llegó: subirla`)}<button class="btn ancho" style="margin-top:8px" data-acc="facReabrir">No llegó, pedirla otra vez</button>`;
  else if (modo === 'cuenta' || modo === 'app') cuerpo = sola ? `<div class="fa-espera">${ic('i-check')}<b>Sale sola</b><span>Ya diste tus datos en ${esc(t.n)}.</span></div>` : `<h4>${modo === 'app' ? `Se pide dentro de ${esc(t.n)}` : `En ${esc(t.n)} lo haces una vez`}</h4><ol class="pasos">${t.pasos.map((s) => `<li><div>${s}</div></li>`).join('')}</ol>${bloqueCopiar(L.filter((x) => ['RFC', 'Nombre', 'Código postal', 'Régimen', 'Uso de la factura', 'Correo'].includes(x[0])), i, u, t.n)}<button class="btn ancho" style="margin-top:8px" data-acc="${modo === 'app' ? 'facPedida' : 'facSolas'}">${ic('i-check')}${modo === 'app' ? 'Ya la pedí' : 'Ya di mis datos ahí'}</button>`;
  else if (falta) cuerpo = `<div class="fa-espera">${ic('i-camara')}<b>Falta la foto del ticket</b><span>Tu banco avisa cuánto, cuándo y dónde. El folio que pide ${esc(t.n)} sólo viene en el ticket.</span></div><button class="btn primario ancho" data-acc="facFotoDe">${ic('i-camara')}Tomar la foto</button><button class="btn ancho" style="margin-top:8px" data-acc="facEditar">Escribir el folio</button>`;
  else if (modo === 'portal') cuerpo = `${cuerpoPortal(f, t, u, v, bloqueCopiar(L, i, u, t && t.n), L)}${t && t.nota ? `<p class="texto-2 peq" style="margin:10px 2px 0">${esc(t.nota)}</p>` : ''}${t && t.cta ? '<p class="texto-2 peq" style="margin:10px 2px 0">Te pedirá crear una cuenta en su página.</p>' : ''}${t ? '' : '<p class="texto-3 peq" style="margin:10px 2px 0">Esa dirección venía en tu ticket. Revisa que sea la de la tienda.</p>'}${E.facFuera === f.id || (robots()[f.id] && robots()[f.id].estado !== 'ayuda') ? '' : `<button class="btn ancho" style="margin-top:8px" data-acc="facPedida">${ic('i-check')}Ya la pedí yo</button>`}`;
  else { const txt = mensajeFactura({ ...f, campos: f.datos.campos, efectivo: f.datos.efectivo }, fiscalMio(), v); cuerpo = `<h4>Mándales tus datos</h4><div class="fa-msj">${esc(txt)}</div><a class="btn primario ancho" href="https://wa.me/?text=${encodeURIComponent(txt)}" target="_blank" rel="noopener" data-fac="1">${ic('i-enviar')}Mandar por WhatsApp</a><div class="dos" style="margin-top:8px"><button class="btn" data-acc="facCopiaMsj">Copiar</button><button class="btn" data-acc="facPedida">${ic('i-check')}Ya la pedí</button></div>`; }
  abrirHoja(`${cabHoja('Pedir la factura')}${cima}${cuerpo}${pie}`, () => { if (E.vista === 'facturas') repintar(); });
}
/* Un botón que copia lo que sigue: se pega, se regresa y ya está listo el siguiente. */
function bloqueCopiar(L, i, u, n) {
  const x = L[i];
  return `<div class="fa-copia">${x ? `<button class="fa-sig" data-acc="facCopia" data-i="${i}"><small>Toca para copiar · ${i + 1} de ${L.length}</small><b>${esc(x[0])}</b><span class="num">${esc(x[1])}</span></button>` : `<button class="fa-sig fin" data-acc="facCopia" data-i="0"><b>${ic('i-check')} Copiaste todo</b><small>Tocar para empezar otra vez</small></button>`}<div class="fa-puntos">${L.map((_, n) => `<i class="${n < i ? 'h' : n === i ? 'on' : ''}"></i>`).join('')}</div></div>
  ${u ? `<a class="btn primario ancho" href="${esc(u.href)}" target="_blank" rel="noopener">${ic('i-enviar')}<span>Abrir ${n ? `la página de ${esc(n)}` : esc(u.hostname.replace(/^www\d?\./, ''))}</span></a>${n ? `<p class="texto-3 peq centro" style="margin:6px 0 0">${esc(u.hostname)}</p>` : ''}` : ''}
  <details class="como-ec"><summary>Ver todos los datos</summary><div class="datos">${L.map(([n, w], k) => `<div><button data-acc="facCopia" data-i="${k}" data-solo="1"><span>${esc(n)}</span><b>${esc(w)}</b></button></div>`).join('')}</div></details>`;
}
/* ── Ya llegó ───────────────────────────────────────────────────────────── */
function problemasDe(f) {
  const c = f.datos && f.datos.cf; if (!c) return /cancel/i.test(f.sat || '') ? [{ t: 'Está cancelada', d: 'La tienda la canceló. Pide que te hagan otra.', mal: 1 }] : [];
  return revisarCFDI({ uuid: f.uuid, total: f.total, rr: f.rfc_receptor || '', uso: c.uso, reg: c.reg, forma: c.forma, ne: f.comercio || '', con: [{ d: (c.con || []).join(' '), k: '' }], k: c.k }, fiscalMio(), f.sat);
}
/* La página del SAT llena sola los tres campos, pero sólo si el enlace trae también el final del sello. */
const urlSat = (f) => `${SAT_VERIFICA}default.aspx?${[['id', f.uuid], ['re', f.rfc_emisor], ['rr', f.rfc_receptor], ['tt', (f.total || 0).toFixed(2)], ['fe', (f.datos.cf && f.datos.cf.fe) || '00000000']].map(([k, v]) => `${k}=${encodeURIComponent(v || '')}`).join('&')}`;
function datosSat(f) {
  const L = [['Folio fiscal', f.uuid], ['RFC emisor', f.rfc_emisor], ['RFC receptor', f.rfc_receptor]].filter((x) => x[1]); if (!L.length) return '';
  return `<h4>Para verificar en el SAT</h4><div class="fa-sat">${L.map(([n, v]) => `<div class="copiable"><span><small>${n}</small><code>${esc(v)}</code></span><button class="btn chico" data-acc="facDato" data-v="${esc(v)}" aria-label="Copiar ${n}">Copiar</button></div>`).join('')}</div>${L.length === 3 ? '<p class="texto-3 peq">«Ver en el SAT» ya los lleva escritos: sólo faltan los números de la imagen. Si llegan vacíos, cópialos de aquí.</p>' : ''}`;
}
function hojaLista(f) {
  const c = f.datos.cf || {}, P = problemasDe(f), v = c.k ? convieneFacturar({ tipo: 'compra', concepto: f.datos.concepto || c.k, m: f.total, tj: c.forma === '01' ? 'EFECTIVO' : '' }, fiscalMio()) : veredicto(f), m = E.movs.find((x) => x.id === (f.mov || facEmp().de[f.id])), mal = P.some((p) => p.mal), viva = /vigente/i.test(f.sat || '');
  abrirHoja(`${cabHoja('Tu factura')}<div class="fa-cima" data-lista="${esc(f.id)}"><span class="cat-ic" style="--c:${mal ? 'var(--critico)' : 'var(--bien)'}">${ic(mal ? 'i-alerta' : 'i-check')}</span><b>${esc(f.comercio || 'Factura')}</b><span class="num">${fmtMX2.format(f.total)}</span><small>${esc(fDiaLargo(f.f))}</small></div>
    <p class="centro"><span class="pildora ${viva ? 'bien' : /cancel/i.test(f.sat || '') ? 'mal' : 'aviso'}">${ic(viva ? 'i-check' : 'i-calendario')}${viva ? 'Válida en el SAT' : f.sat ? esc(f.sat === 'No Encontrado' ? 'El SAT aún no la muestra' : f.sat) : 'Comprobando en el SAT'}</span></p>
    ${P.map((p) => `<div class="fa-prob ${p.mal ? 'mal' : ''}"><b>${esc(p.t)}</b><span>${esc(p.d)}</span></div>`).join('')}
    ${conFiscal() && !mal ? `<div class="fa-ver">${semaforo(v.v)}<p>${esc(v.por)}</p></div>` : ''}
    <div class="datos">${[['Uso', c.uso && `${c.uso} ${USOS[c.uso] || ''}`], ['Régimen', c.reg && regDe(c.reg).n], ['IVA', c.iva && fmtMX2.format(c.iva)], ['Qué compraste', (c.con || [])[0]], ['Tu compra', m && `${m.nombre}, ${fDia(m.f)}`]].filter((x) => x[1]).map(([a, b]) => `<div><span>${a}</span><b>${esc(b)}</b></div>`).join('')}</div>
    ${datosSat(f)}
    ${f.datos.sinXml ? `<p class="texto-2 peq" style="margin:4px 2px 12px">Sólo tengo el PDF. Tu contador necesita también el archivo XML: pídeselo a la tienda.</p>` : ''}
    ${mal ? `<button class="btn primario ancho" data-acc="facCorrige" data-id="${esc(f.id)}">${ic('i-enviar')}Pedir que la corrijan</button>` : ''}
    <div class="dos" style="margin-top:8px">${f.datos.sinXml || E.demo ? '' : `<button class="btn" data-acc="facXml" data-id="${esc(f.id)}">${ic('i-descargar')}Guardar XML</button>`}<a class="btn" href="${esc(urlSat(f))}" target="_blank" rel="noopener">Ver en el SAT</a></div>
    <div class="fa-pie"><span></span><button class="enlace sube" data-acc="facBorrarLista" data-id="${esc(f.id)}">Quitar de la app</button></div>`, () => { if (E.vista === 'facturas') repintar(); });
}
/* Un renglón dentro de cada compra: conviene o no, y en qué va su factura. */
function bloqueFactura(m) {
  if (!esGasto(m) || m.credito || conceptoDe(m) === 'nada') return '';
  const f = facEmp().por[m.id], v = conFiscal() ? convieneFacturar(conConcepto(m, f), fiscalMio()) : null, sola = !f && saleSola(tiendaDe(`${m.nombre} ${m.c}`), m.f);
  if (!v && !f && !['medico', 'lentes', 'colegiatura', 'gmm'].includes(conceptoDe(m))) return '';
  const [t, s, c, i] = prestada(m) ? ['Prestaste tu tarjeta', 'Cuenta como gasto, sin factura', 'var(--texto-3)', 'i-x'] : f && f.estado === 'lista' ? ['Ya tienes su factura', problemasDe(f).some((p) => p.mal) ? 'Hay algo que corregir' : 'Guardada', 'var(--bien)', 'i-check'] : f && f.estado === 'pedida' ? ['Factura pedida', 'Esperando que llegue', 'var(--dato)', 'i-calendario'] : sola ? ['Su factura sale sola', 'Ya diste tus datos ahí', 'var(--bien)', 'i-check'] : !v ? ['Pide la factura', 'Puede regresarte dinero', 'var(--bien)', 'i-factura'] : v.v === 'si' ? ['Pide la factura: te conviene', v.n, 'var(--bien)', 'i-factura'] : v.v === 'quiza' ? ['¿Facturarla? Depende', v.n, 'var(--aviso)', 'i-factura'] : ['No hace falta facturarla', 'No te devuelve nada', 'var(--texto-3)', 'i-x'];
  return `<button class="salida" data-acc="${f ? 'abrirFac' : 'facMov'}" data-id="${esc(f ? f.id : m.id)}"><span class="cat-ic" style="--c:${c}">${ic(i)}</span><span><b>${esc(t)}</b><small>${esc(s)}</small></span>${ic('i-der')}</button>`;
}
/* Avisos del modo automático: al día siguiente de la compra y antes de que se acabe el plazo. */
function agendaFacturas(h, fin) {
  if (!facAuto()) return []; const out = [], pon = (f, t, c) => { if (f >= h && f <= fin) out.push({ f, t, c }); };
  const L = [...facPorPedir('si').map((x) => ({ f: x.m.f, n: x.m.nombre, m: totalMov(x.m), id: x.id })), ...facs().filter((x) => x.estado === 'por' && x.f && veredicto(x).v !== 'no').map((x) => ({ f: x.f, n: x.comercio, m: x.total, id: x.tienda, tk: 1 }))].slice(0, 40), dia = {};
  for (const x of L) { const v = venceFactura(x.f, x.id), man = iso(sumaDias(fecha(x.f), 1)); if (!x.tk && man >= h) pon(man, `Pide la factura de ${x.n}`, `${fmtMX.format(Math.round(x.m))}. Te conviene y toma un minuto.`); for (const t of new Set([v.tienda, v.ley])) { const a = iso(sumaDias(fecha(t), -3)); if (a > man && a >= h) crea(dia, a, []).push({ ...x, t }); } }
  for (const [f, X] of Object.entries(dia)) pon(f, X.length === 1 ? `Se acaba el plazo de ${X[0].n}` : `Se acaba el plazo de ${X.length} facturas`, `Pídela${X.length > 1 ? 's' : ''} antes del ${fDia(X[0].t)}: ${X.slice(0, 3).map((x) => x.n).join(', ')}`.slice(0, 180));
  return out;
}

/* ── Para el contador: un ZIP con los XML y una tabla ───────────────────── */
const CRC_T = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
function hacerZip(A) {
  const te = new TextEncoder(), P = [], C = []; let pos = 0; const n16 = (v) => [v & 255, (v >> 8) & 255], n32 = (v) => [...n16(v & 65535), ...n16(v >>> 16)], d = new Date(), hora = (d.getHours() << 11) | (d.getMinutes() << 5), dia = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  for (const a of A) { const nom = te.encode(a.n), b = te.encode(a.t); let c = 0xffffffff; for (const x of b) c = CRC_T[(c ^ x) & 255] ^ (c >>> 8); c = (c ^ 0xffffffff) >>> 0; const cab = [...n16(20), ...n16(2048), ...n16(0), ...n16(hora), ...n16(dia), ...n32(c), ...n32(b.length), ...n32(b.length), ...n16(nom.length), ...n16(0)]; P.push(new Uint8Array([0x50, 0x4b, 3, 4, ...cab]), nom, b); C.push(new Uint8Array([0x50, 0x4b, 1, 2, ...n16(20), ...cab, ...n16(0), ...n16(0), ...n16(0), ...n32(0), ...n32(pos)]), nom); pos += 30 + nom.length + b.length; }
  const t = C.reduce((s, x) => s + x.length, 0), todo = [...P, ...C, new Uint8Array([0x50, 0x4b, 5, 6, 0, 0, 0, 0, ...n16(A.length), ...n16(A.length), ...n32(t), ...n32(pos), 0, 0])], out = new Uint8Array(todo.reduce((s, x) => s + x.length, 0)); let i = 0; for (const x of todo) { out.set(x, i); i += x.length; } return out;
}
const celdaCsv = (v) => { let s = String(v == null ? '' : v).replace(/[\r\n]+/g, ' '); if (/^[=+\-@\t]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`; return `"${s.replace(/"/g, '""')}"`; };
async function zipContador(a) {
  const L = facs().filter((f) => f.estado === 'lista' && f.uuid && String(f.f).startsWith(a)), X = {};
  if (!E.demo) for (let i = 0; i < L.length; i += 40) { const { data, error } = await sb.from('facturas').select('id,xml').in('id', L.slice(i, i + 40).map((f) => f.id)); if (error) throw new Error('No se pudieron traer. Revisa tu internet.'); for (const d of data || []) X[d.id] = d.xml; }
  const csv = `\uFEFF${['Fecha', 'Emisor', 'RFC emisor', 'Total', 'IVA', 'Uso', 'Forma de pago', 'Concepto', 'Estado SAT', 'Folio fiscal'].map(celdaCsv).join(',')}\n${L.map((f) => { const c = f.datos.cf || {}; return [f.f, f.comercio, f.rfc_emisor, f.total, c.iva || 0, c.uso, c.forma, (c.con || []).join('; '), f.sat, f.uuid].map(celdaCsv).join(','); }).join('\n')}`;
  const A = [{ n: `resumen-${a}.csv`, t: csv }, ...L.filter((f) => X[f.id]).map((f) => ({ n: `${f.f}_${quitaTilde(f.comercio || 'factura').replace(/[^\w-]+/g, '-').slice(0, 40)}_${f.uuid.slice(0, 8)}.xml`, t: X[f.id] }))]; await compartirArchivo(hacerZip(A), `facturas-${a}.zip`, 'application/zip');
}

/* «¿Puedo facturar la gasolina?»: lo contesta el asesor, aquí mismo. */
function responderFactura(q) {
  const F = fiscalMio(), t = mayus(q), ir1 = (n) => `<button class="btn ancho" data-acc="irFacturas">${n}${ic('i-der')}</button>`, otras = ['¿Puedo facturar el dentista?', '¿Y la gasolina?'];
  if (!conFiscal()) return { h: dichoQ('Primero dime tu régimen: con eso te digo qué te conviene facturar y qué no.') + ir1('Poner mi régimen') };
  const k = conceptoDeTexto(t);
  if (k) { const v = convieneFacturar({ concepto: k, m: 100 }, F); return { h: dichoQ(`<b>${{ si: 'Sí te conviene.', quiza: 'Depende.', no: 'No te devuelve nada.' }[v.v]}</b> ${esc(v.por)}${v.v === 'si' ? ' Págalo con tarjeta o transferencia.' : ''}`) + ir1('Ver mis facturas'), s: otras.filter((x) => conceptoDeTexto(mayus(x)) !== k) }; }
  const L = facPorPedir('si'), R = F.reg.map((r) => regDe(r).n).join(' y ');
  return { h: dichoQ(`${L.length ? `Este año te ${L.length === 1 ? 'conviene pedir <b>1 factura</b>' : `conviene pedir <b>${L.length} facturas</b>`}: ${L.slice(0, 3).map((x) => esc(x.m.nombre)).join(', ')}${L.length > 3 ? '…' : ''}.` : 'No tienes facturas por pedir.'} Tu régimen: ${esc(R)}.`) + ir1('Ver qué me conviene'), s: otras };
}

/* ── Hojas de apoyo ─────────────────────────────────────────────────────── */
function hojaQueja() {
  const f = E.facTmp, x = f && f.comercio ? ` de ${f.comercio}` : '';
  abrirHoja(`${cabHoja('No me quieren facturar')}<h2 class="fa-t">Tienen que dártela${esc(x)}</h2><ul class="fa-li b">${['Puedes pedirla durante todo el año de tu compra, aunque ya haya pasado el mes.', 'Basta con RFC, nombre, código postal, régimen y uso. No te pueden exigir tu constancia.', 'Se vale aunque hayas pagado en efectivo.'].map((t) => `<li>${ic('i-check')}<span>${t}</span></li>`).join('')}</ul>
    <h4>Si siguen sin querer</h4><ol class="pasos"><li><div>Guarda tu ticket o el cargo de tu tarjeta.</div></li><li><div>Haz una <b>solicitud de conciliación de factura</b> en el SAT. Es gratis y el SAT le avisa a la tienda.</div></li></ol>
    <a class="btn primario ancho" href="${SAT_CONCILIA}" target="_blank" rel="noopener">Abrir la solicitud del SAT</a><a class="btn ancho" style="margin-top:8px" href="tel:5588522222">Llamar a quejas: 55 8852 2222</a>`, () => { if (E.vista === 'facturas') repintar(); });
}
function hojaDepende() {
  const L = facPorPedir('quiza').slice(0, 40), trabaja = fiscalMio().reg.some((r) => ['negocio', 'resico', 'plataformas', 'empresa'].includes(regDe(r).g));
  abrirHoja(`${cabHoja('Depende de para qué fue')}<p class="texto-2" style="margin:0 2px 10px">${trabaja ? 'Marca las que fueron para tu trabajo. Me acuerdo para la próxima.' : 'Dime qué fue y te digo si te conviene.'}</p>${L.length ? `<div class="fa-dep">${L.map((x) => `<div class="fila"><span class="cat-ic" style="--c:${(CATS[x.m.cat] || CATS.otros).c}">${ic(`c-${x.m.cat}`)}</span><button class="cuerpo" data-acc="facMov" data-id="${esc(x.m.id)}"><span class="t1">${esc(x.m.nombre)}</span><span class="t2">${esc(fDia(x.m.f))} · <span class="num">${fmt2(totalMov(x.m))}</span></span></button>${trabaja ? `<button class="chip" data-acc="facTrabajo" data-g="${esc(x.m.g)}">Trabajo</button>` : `<button class="chip" data-acc="facSalud" data-g="${esc(x.m.g)}">Salud</button>`}<button class="chip" data-acc="facPersonal" data-g="${esc(x.m.g)}">Personal</button></div>`).join('')}</div>` : vacio('i-check', 'Todo claro', 'No queda ninguna por revisar.')}`, () => repintar());
}
function hojaSaltar() {
  const F = fiscalMio(), k = mesDe(iso(hoy())), C = {}; for (const m of comprasFac()) if (mesDe(m.f) === k && !facEmp().por[m.id] && conceptoDe(m) !== 'nada') { const v = convieneFacturar(conConcepto(m), F); if (v.v === 'no') { const x = crea(C, v.n, { n: 0, t: 0, por: v.por }); x.n++; x.t += totalMov(m); } }
  abrirHoja(`${cabHoja('Éstas sáltatelas')}<p class="texto-2" style="margin:0 2px 6px">Pedir su factura no te regresa ni un peso con tu régimen.</p>${Object.entries(C).sort((a, b) => b[1].t - a[1].t).map(([n, x]) => `<div class="fa-prob"><b>${esc(n)} <span class="num">${fmt(x.t)}</span></b><span>${esc(x.por)}</span></div>`).join('')}<button class="btn primario ancho" style="margin-top:12px" data-acc="cerrar">Entendido</button>`);
}
/* Los archivos no pasan por los clics de la app: se escuchan aquí. */
document.addEventListener('change', (e) => {
  const id = e.target && e.target.id, L = e.target && e.target.files ? [...e.target.files] : []; if (!L.length) return;
  if (id === 'faArch') recibirArchivos(L); else if (id === 'faCons') recibirArchivos(L.slice(0, 1), 'constancia');
  else if (id === 'faLlego' || id === 'faLlegoB') { const f = E.facTmp; hojaLeyendo('Tu factura'); leerParaFactura(L.find((a) => /xml$/i.test(a.name)) || L[0]).then(async (r) => { if (r.tipo !== 'factura') throw new Error('Ese archivo no es la factura. Sube el XML o el PDF que te mandó la tienda.'); if (f && !f.datos.nuevo && r.x && Math.abs(r.x.total - f.total) >= 0.02) { f.total = r.x.total; await guardaFac(f); } if (f && f.datos.nuevo) { delete f.datos.nuevo; await guardaFac(f); } const g = await guardarFactura(r); comprobarSat(); hojaLista(g); }).catch((er) => { if (f) hojaPedir(f); decirError(er.message); }); }
});

/* ── Acciones ───────────────────────────────────────────────────────────── */
const copiarTxt = async (t) => { try { await navigator.clipboard.writeText(t); return true; } catch { avisar('No se pudo copiar'); return false; } };
const deTmp = () => { const f = E.facTmp; if (f && f.datos.nuevo) delete f.datos.nuevo; return f; };
const recordarQue = (g, k) => { const F = fiscalMio(); E.aj.fiscal = { ...F, que: { ...(F.que || {}), [g]: k } }; tocarFac(); guardarAjustes(); };
const ACC_FACTURAS = {
  irFacturas: () => { cerrarHojaSinGuardar(); ir('facturas'); },
  noFac: () => { guardar('mf_no_fac', '1'); repintar(); }, noFacN: () => { guardar('mf_no_fac_n', String(facPorPedir('si').length + facs().filter((f) => f.estado === 'por').length)); repintar(); },
  facFoto: () => fotoTicket(), facFotoDe: () => fotoTicket(E.facTmp.id), facQR: () => fotoConstancia(), facMano: () => hojaTicket(nuevoFac({ origen: 'mano' })),
  facOtraFoto: async () => { const f = leerHojaTicket(); deTmp(); await guardaFac(f); fotoTicket(f.id); },
  facRegimen: () => hojaRegimen(), facElegir: () => { if ($('#faRfc')) E.facBor = leerDatosHoja(); E.regSel = new Set((E.facBor && E.facBor.reg && E.facBor.reg.length ? E.facBor : fiscalMio()).reg || []); hojaElegirReg(); }, facRegTodos: () => hojaElegirReg(true),
  facReg: (d, b) => { const R = E.regSel; if (R.has(d.r)) R.delete(d.r); else { if (d.r === '616') R.clear(); else R.delete('616'); if (d.r === '626') R.delete('612'); if (d.r === '612') R.delete('626'); R.add(d.r); } const s = $('#hoja').scrollTop; hojaElegirReg(!!d.t); $('#hoja').scrollTop = s; },
  facRegOk: () => { const reg = [...E.regSel], editando = E.facBor && (E.facBor.rfc || E.facBor.nombre); E.regSel = null; if (editando) { hojaDatosFiscales({ ...E.facBor, reg }); return; } guardaFiscal({ ...fiscalMio(), reg }); if (E.vista === 'facturas') repintar(); hojaExplica(); },
  facDatos: () => { E.facBor = null; hojaDatosFiscales(); }, facBorCorreo: (d, b) => { E.facBor.correo_on = E.facBor.correo_on === false; b.setAttribute('aria-pressed', E.facBor.correo_on); b.querySelector('.sw').classList.toggle('on', E.facBor.correo_on); },
  facGuardaDatos: (d, b) => {
    const x = leerDatosHoja(); if (!rfcForma(x.rfc)) return decirError('Revisa tu RFC: son 13 letras y números (12 si es empresa).'); if (!rfcCuadra(x.rfc) && b.dataset.va !== x.rfc) { b.dataset.va = x.rfc; b.textContent = 'Está bien, guardar'; return decirError('Ese RFC no cuadra: parece que cambió una letra. Compáralo con tu constancia.'); }
    if (!x.nombre) return decirError('Falta tu nombre, como viene en tu constancia.'); if (!/^\d{5}$/.test(x.cp)) return decirError('El código postal son 5 números.'); if (!(x.reg || []).length) return decirError('Falta tu régimen.'); if (x.correo && !/^\S+@\S+\.\S+$/.test(x.correo)) return decirError('Revisa el correo.');
    const antes = conFiscal() && JSON.stringify(fiscalMio().reg) === JSON.stringify(x.reg); if (conCorreo() && x.correo_on == null) x.correo_on = true; guardaFiscal(x); E.facBor = null; if (E.vista === 'facturas') repintar(); const f = E.facTmp; if (f && f.estado === 'por' && !f.uuid && (f.datos.nuevo || facPorId(f.id))) hojaPedir(f); else if (antes) { cerrarHoja(); avisar('Guardado'); } else hojaExplica();
    return null;
  },
  facExplica: (d) => hojaExplica(d.g), facModo: () => { E.aj.fiscal = { ...fiscalMio(), modo: facAuto() ? 'manual' : 'auto' }; guardarAjustes(); repintar(); if (facAuto() && !conRecordatorios() && !E.demo) avisar('Para avisarte, enciende los avisos en Tu cuenta'); },
  facCorreo: () => { const F = fiscalMio(); if (!F.correo_on && !E.demo && !conCorreo()) { avisar('Primero conecta tu correo'); return; } if (!F.correo_on && !F.rfc) { hojaDatosFiscales(); return; } E.aj.fiscal = { ...F, correo_on: !F.correo_on }; guardarAjustes(); repintar(); avisar(E.aj.fiscal.correo_on ? 'Listo. Las busco en la próxima actualización.' : 'Ya no las busco en tu correo'); },
  facMov: (d) => { const m = E.movs.find((x) => x.id === d.id); if (!m) return; const f = facEmp().por[m.id]; if (f && f.estado === 'lista') hojaLista(f); else hojaPedir(f || facDeMov(m)); },
  abrirFac: (d) => { const f = facPorId(d.id); if (!f) return; if (f.estado === 'lista') hojaLista(f); else if (f.estado === 'no') { f.estado = 'por'; guardaFac(f); hojaPedir(f); } else if (!f.total || !f.comercio) hojaTicket(f); else hojaPedir(f); },
  facQue: (d) => { const f = leerHojaTicket(); f.datos.concepto = d.k; const m = E.movs.find((x) => x.id === f.mov); if (m && m.g) recordarQue(m.g, d.k); hojaTicket(f); },
  facSeguir: async () => { const f = leerHojaTicket(); if (!f.comercio) return decirError('¿De qué tienda es?'); if (!f.total) return decirError('Falta el total del ticket.'); if (!f.f) return decirError('Falta la fecha del ticket.'); deTmp(); await guardaFac(f).catch((e) => avisar(e.message)); if (E.vista === 'facturas') repintar(); return hojaPedir(f); },
  facSinCaso: async () => { const f = leerHojaTicket(); if (f.mov) { deTmp(); f.estado = 'no'; await guardaFac(f); } else await borraFac(f); cerrarHoja(); if (E.vista === 'facturas') repintar(); avisar('Listo, un trámite menos'); },
  facEditar: () => hojaTicket(E.facTmp), facVerFoto: () => { const u = $('#faFoto img').src, d = document.createElement('div'); d.className = 'fa-zoom'; d.innerHTML = `<img alt="Tu ticket" src="${u}"><button class="cam-btn" aria-label="Cerrar foto">${ic('i-x')}</button>`; d.addEventListener('click', (e) => { e.stopPropagation(); if (e.target.closest('button') || e.target === d) d.remove(); }); document.body.append(d); d.querySelector('button').focus(); },
  facBorrar: () => { const f = E.facTmp; borraFac(f); cerrarHojaSinGuardar(); if (E.vista === 'facturas') repintar(); avisar('Borrado', () => { guardaFac(f); if (E.vista === 'facturas') repintar(); }); },
  facBorrarLista: (d) => { if (!confirm('Se quita de la app. La factura sigue existiendo en el SAT. ¿Quitarla?')) return; borraFac(facPorId(d.id)); cerrarHoja(); },
  facCopia: async (d) => { const f = E.facTmp, t = tiendaF(f.tienda), v = veredicto(f); let L = listaCopiar(f, v); if (t && t.modo) L = L.filter((x) => ['RFC', 'Nombre', 'Código postal', 'Régimen', 'Uso de la factura', 'Correo'].includes(x[0])); const x = L[+d.i]; if (!x) return; if (!await copiarTxt(String(x[2] || x[1]))) return; if (d.solo) { avisar(`${x[0]}: copiado`); return; } E.copiaI = +d.i + 1; const s = $('#hoja').scrollTop; hojaPedir(f); $('#hoja').scrollTop = s; avisar(`${x[0]}: copiado. Pégalo y regresa por el siguiente.`, null, 2500); },
  facCopiaMsj: async () => { if (await copiarTxt($('.fa-msj').textContent)) avisar('Copiado'); },
  facPedida: async () => { const f = deTmp(); f.estado = 'pedida'; f.datos.pedida = iso(hoy()); await guardaFac(f); hojaPedir(f); avisar('Anotado'); }, facReabrir: async () => { const f = E.facTmp; f.estado = 'por'; E.copiaI = 0; await guardaFac(f); hojaPedir(f); },
  facSolas: async () => { const f = deTmp(), F = fiscalMio(); E.aj.fiscal = { ...F, solas: { ...(F.solas || {}), [f.tienda]: iso(hoy()) } }; guardarAjustes(); f.estado = 'pedida'; f.datos.pedida = iso(hoy()); await guardaFac(f); cerrarHoja(); avisar(`Listo. Las de ${TIENDAS_F[f.tienda].n} ya salen solas.`); },
  facNoQuiero: async () => { const f = deTmp(); f.estado = 'no'; await guardaFac(f); cerrarHoja(); avisar('No te la vuelvo a recordar', async () => { f.estado = 'por'; await guardaFac(f); if (E.vista === 'facturas') repintar(); }); },
  facPreste: async () => { const f = deTmp(), antes = f.estado; f.estado = 'no'; f.datos = { ...f.datos, prestada: 1 }; await guardaFac(f); cerrarHoja(); if (E.vista === 'facturas') repintar(); avisar('Cuenta como gasto, sin factura ni garantía', async () => { delete f.datos.prestada; f.estado = antes; await guardaFac(f); if (E.vista === 'facturas') repintar(); }); },
  facQueja: () => hojaQueja(), facDepende: () => hojaDepende(), facSaltar: () => hojaSaltar(), facTodoSi: () => verTodoFac('facTodoSi'), facTodoPor: () => verTodoFac('facTodoPor'), facTodoPed: () => verTodoFac('facTodoPed'), facTodoLis: () => verTodoFac('facTodoLis'),
  facTrabajo: (d) => { recordarQue(d.g, 'trabajo'); hojaDepende(); }, facSalud: (d) => { recordarQue(d.g, 'medico'); hojaDepende(); }, facPersonal: (d) => { recordarQue(d.g, 'personal'); hojaDepende(); },
  facCorrige: async (d) => { const f = facPorId(d.id), F = fiscalMio(), P = problemasDe(f).filter((p) => p.mal), c = f.datos.cf || {}, v = convieneFacturar({ tipo: 'compra', concepto: f.datos.concepto || c.k, m: f.total, tj: '' }, F), t = `Hola, ¿me ayudan a corregir mi factura ${f.uuid || ''} por ${fmtMX2.format(f.total)}?\n\n${P.map((p) => `• ${p.t}`).join('\n')}\n\nDebe llevar:\nRFC: ${F.rfc}\nNombre: ${F.nombre}\nCódigo postal: ${F.cp}\nRégimen: ${v.reg} ${regDe(v.reg).n}\nUso: ${v.uso} ${USOS[v.uso]}\n\nGracias.`; if (navigator.share) { try { await navigator.share({ text: t }); return; } catch (e) { if (e.name === 'AbortError') return; } } if (await copiarTxt(t)) avisar('Mensaje copiado: mándaselo a la tienda'); },
  facDato: async (d, b) => { if (!await copiarTxt(d.v)) return; vibrar(8); b.textContent = 'Copiado'; b.classList.add('ok'); setTimeout(() => { b.textContent = 'Copiar'; b.classList.remove('ok'); }, 2200); },
  facXml: async (d) => { const f = facPorId(d.id), { data } = await sb.from('facturas').select('xml').eq('id', f.id).maybeSingle(); if (!data || !data.xml) { avisar('No pude traer el archivo'); return; } compartirArchivo(data.xml, `${f.f}_${quitaTilde(f.comercio || 'factura').replace(/[^\w-]+/g, '-').slice(0, 40)}.xml`, 'text/xml'); },
  facZip: async (d, b) => { b.disabled = true; try { const A = [...new Set(facs().filter((f) => f.estado === 'lista' && f.uuid).map((f) => String(f.f).slice(0, 4)))].sort(), h = iso(hoy()); await zipContador(A.includes(h.slice(0, 4)) && h.slice(5) > '05-00' ? h.slice(0, 4) : A.includes(String(+h.slice(0, 4) - 1)) ? String(+h.slice(0, 4) - 1) : A[A.length - 1]); } catch (e) { avisar(e.message); } b.disabled = false; },
};
const verTodoFac = (a) => { E.facTodo = E.facTodo === a ? null : a; repintar(true); };
