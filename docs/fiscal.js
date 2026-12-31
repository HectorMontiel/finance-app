/* Mis Finanzas — reglas para facturar: regímenes, qué conviene pedir, constancia, tickets y facturas (CFDI).
   Todo se calcula en el teléfono. Fuentes: SAT (deducciones personales y catálogo CFDI 4.0) y Ley del ISR, arts. 27, 28, 103, 111-113, 115 y 151. */
'use strict';

const quitaTilde = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, (c) => (c === '\u0303' ? c : '')).normalize('NFC');
const mayus = (s) => quitaTilde(s).toUpperCase();

/* ── Regímenes ──────────────────────────────────────────────────────────── */
// g: cómo se comporta para facturar. re: cómo viene escrito en la constancia.
const REGIMENES = {
  605: { n: 'Sueldos y salarios', q: 'Te pagan por nómina', g: 'personal', ic: 'cr-nomina', re: /SUELDOS Y SALARIOS/ },
  612: { n: 'Actividad empresarial y profesional', q: 'Tienes negocio o cobras honorarios', g: 'negocio', ic: 'cr-tienda', re: /ACTIVIDADES EMPRESARIALES Y PROFESIONALES/ },
  626: { n: 'RESICO', q: 'Negocio u honorarios, régimen simplificado', g: 'resico', ic: 'i-chispa', re: /SIMPLIFICADO DE CONFIANZA/ },
  625: { n: 'Plataformas digitales', q: 'Uber, DiDi, Rappi, Airbnb, Mercado Libre…', g: 'plataformas', ic: 'cr-auto', re: /PLATAFORMAS TECNOL/ },
  606: { n: 'Arrendamiento', q: 'Rentas una casa, un local…', g: 'renta', ic: 'cr-casa', re: /REGIMEN DE ARRENDAMIENTO|^ARRENDAMIENTO/ },
  616: { n: 'Sin obligaciones fiscales', q: 'Tienes RFC pero no declaras', g: 'nada', ic: 'cr-persona', re: /SIN OBLIGACIONES FISCALES/ },
  621: { n: 'Incorporación fiscal', q: 'El antiguo RIF', g: 'negocio', ic: 'cr-tienda', re: /INCORPORACION FISCAL/ },
  608: { n: 'Demás ingresos', q: 'Otros ingresos', g: 'personal', ic: 'i-cartera', re: /DEMAS INGRESOS/ },
  614: { n: 'Ingresos por intereses', q: 'Tus ahorros o inversiones te pagan', g: 'personal', ic: 'i-sube', re: /INGRESOS POR INTERESES/ },
  611: { n: 'Dividendos', q: 'Eres socio de una empresa', g: 'personal', ic: 'i-grupo', re: /INGRESOS POR DIVIDENDOS/ },
  615: { n: 'Premios', q: 'Ganaste un premio', g: 'personal', ic: 'i-chispa', re: /OBTENCION DE PREMIOS/ },
  607: { n: 'Venta de bienes', q: 'Vendiste una casa o un terreno', g: 'personal', ic: 'cr-casa', re: /ENAJENACION O ADQUISICION/ },
  610: { n: 'Residente en el extranjero', q: 'Vives fuera de México', g: 'nada', ic: 'c-viajes', re: /RESIDENTES EN EL EXTRANJERO/ },
  601: { n: 'Empresa, régimen general', q: 'Tu empresa', g: 'empresa', ic: 'cr-tienda', re: /GENERAL DE LEY/ },
  603: { n: 'Asociación sin fines de lucro', q: 'Tu organización', g: 'empresa', ic: 'i-grupo', re: /FINES NO LUCRATIVOS/ },
  620: { n: 'Cooperativa', q: 'Tu cooperativa', g: 'empresa', ic: 'i-grupo', re: /SOCIEDADES COOPERATIVAS/ },
  622: { n: 'Agrícola, ganadero o pesquero', q: 'Tu actividad del campo', g: 'empresa', ic: 'cr-tienda', re: /AGRICOLAS|SILVICOLAS/ },
  623: { n: 'Grupo de sociedades', q: 'Tu grupo de empresas', g: 'empresa', ic: 'cr-tienda', re: /GRUPOS DE SOCIEDADES/ },
  624: { n: 'Coordinados', q: 'Transporte coordinado', g: 'empresa', ic: 'cr-auto', re: /COORDINADOS/ },
};
const REG_COMUNES = ['605', '612', '626', '625', '606', '616'];
const regDe = (r) => REGIMENES[r] || { n: `Régimen ${r}`, q: '', g: 'nada', ic: 'i-regla' };

/* Lo que se le explica a la persona. Corto y con ejemplos. */
const EXPLICA = {
  personal: { t: 'Puedes recuperar dinero por salud, escuela y casa', d: 'En abril, con tu declaración anual. Lo demás puedes facturarlo, pero no te devuelve nada.',
    si: ['Doctor, dentista, psicólogo y nutriólogo', 'Hospital, análisis y estudios', 'Lentes graduados, hasta $2,500 al año', 'Seguro de gastos médicos', 'Colegiaturas, de kínder a prepa', 'Intereses de tu hipoteca', 'Donativos, funeral y ahorro para tu retiro'],
    no: ['Súper, ropa y restaurantes', 'Gasolina y estacionamiento', 'Medicinas de la farmacia', 'Teléfono, internet y suscripciones', 'Todo lo que pagues en efectivo'] },
  negocio: { t: 'Bajas tus impuestos con lo que usas para trabajar', d: 'Cada mes restas los gastos de tu actividad. En abril, además, los de salud y escuela.',
    si: ['Lo que compras para vender o producir', 'Gasolina con tarjeta', 'Teléfono, internet, programas y publicidad', 'Papelería, computadora y herramientas', 'Renta y luz de tu local', 'Doctor, dentista y colegiaturas (en la anual)'],
    quiza: ['Restaurantes: sólo 8.5 %, y con tarjeta', 'Hotel y vuelos: si el viaje es de trabajo', 'Tu coche: hasta $175,000 de su precio'],
    no: ['Súper, ropa y diversión', 'Medicinas de la farmacia', 'Más de $2,000 en efectivo', 'Gasolina en efectivo'] },
  resico: { t: 'Aquí las facturas no bajan tu ISR', d: 'Pagas un porcentaje fijo de lo que cobras. Sólo sirven para recuperar el IVA de lo que usas para trabajar.',
    quiza: ['Lo que compras para tu actividad: recuperas su IVA', 'Gasolina, teléfono e internet del trabajo, con tarjeta'],
    no: ['Doctor, dentista, colegiaturas y lentes', 'Súper, ropa, restaurantes personales', 'Cualquier gasto que no sea de tu actividad'] },
  plataformas: { t: 'Depende de cómo pagas tus impuestos', d: 'Si la plataforma te retiene y es tu «pago definitivo», las facturas no te devuelven nada. Si presentas declaración, sí.',
    quiza: ['Gasolina con tarjeta', 'Teléfono, internet y mantenimiento del coche', 'Doctor, dentista y colegiaturas (en la anual)'],
    no: ['Súper, ropa y diversión', 'Medicinas de la farmacia', 'Todo, si elegiste pagos definitivos'] },
  renta: { t: 'Elige: 35 % sin facturas, o tus gastos con factura', d: 'La mayoría resta 35 % de lo que cobra de renta sin comprobar nada, más el predial.',
    si: ['Predial de la casa que rentas', 'Doctor, dentista, colegiaturas (en la anual)'],
    quiza: ['Mantenimiento, seguro e intereses de esa casa: sólo si no usas el 35 %'],
    no: ['Gasolina, súper, ropa y restaurantes', 'Medicinas de la farmacia'] },
  empresa: { t: 'Tu empresa resta lo que necesita para operar', d: 'Todo gasto indispensable, con factura y pagado desde la cuenta de la empresa.',
    si: ['Mercancía, insumos y servicios', 'Gasolina con tarjeta', 'Renta, luz, teléfono e internet', 'Publicidad y programas'],
    quiza: ['Restaurantes: sólo 8.5 %, y con tarjeta', 'Viajes de trabajo'],
    no: ['Gastos personales de los socios', 'Más de $2,000 en efectivo'] },
  nada: { t: 'Hoy ninguna factura te devuelve dinero', d: 'Como no declaras, no hay impuesto que bajar. Puedes ahorrarte el trámite, salvo que te la pidan para una garantía o un reembolso.', si: [], no: ['Ninguna compra te regresa dinero en este régimen'] },
};

/* ── Uso del CFDI ───────────────────────────────────────────────────────── */
const USOS = { G01: 'Adquisición de mercancías', G02: 'Devoluciones, descuentos o bonificaciones', G03: 'Gastos en general', I01: 'Construcciones', I02: 'Mobiliario y equipo de oficina', I03: 'Equipo de transporte', I04: 'Equipo de cómputo y accesorios', I05: 'Moldes y herramental', I06: 'Comunicaciones telefónicas', I07: 'Comunicaciones satelitales', I08: 'Otra maquinaria y equipo',
  D01: 'Honorarios médicos, dentales y gastos hospitalarios', D02: 'Gastos médicos por incapacidad o discapacidad', D03: 'Gastos funerales', D04: 'Donativos', D05: 'Intereses reales por créditos hipotecarios', D06: 'Aportaciones voluntarias al SAR', D07: 'Primas por seguros de gastos médicos', D08: 'Gastos de transportación escolar obligatoria', D09: 'Depósitos en cuentas especiales para el ahorro', D10: 'Pagos por servicios educativos (colegiaturas)', S01: 'Sin efectos fiscales', CP01: 'Pagos', CN01: 'Nómina' };
const REG_G = ['601', '603', '606', '612', '620', '621', '622', '623', '624', '625', '626'], REG_D = ['605', '606', '607', '608', '611', '612', '614', '615', '625'];
const usoVale = (uso, reg) => { reg = String(reg); return uso[0] === 'D' ? REG_D.includes(reg) : /^[GI]/.test(uso) ? REG_G.includes(reg) || (uso === 'G02' && reg === '616') : uso === 'CN01' ? reg === '605' : true; };

/* ── Qué es cada compra para el SAT ─────────────────────────────────────── */
// per: 'si' | 'no' → deducción personal con su uso. neg: 'si' | 'quiza' | 'no' → gasto de tu actividad.
const CONCEPTOS = {
  medico: { n: 'Salud', per: 'D01', neg: 'no', d: 'Consultas, dentista, hospital y análisis se restan en tu declaración anual.' },
  lentes: { n: 'Lentes graduados', per: 'D01', neg: 'no', d: 'Hasta $2,500 al año. Pide que la factura diga la graduación o guarda la receta.' },
  farmacia: { n: 'Farmacia', per: '', neg: 'no', d: 'Las medicinas de farmacia no se deducen; sólo las que vienen en la factura de un hospital.' },
  gmm: { n: 'Seguro de gastos médicos', per: 'D07', neg: 'no', d: 'Lo que pagas de tu seguro médico se resta en tu declaración anual.' },
  colegiatura: { n: 'Escuela', per: 'D10', neg: 'no', d: 'Sólo la colegiatura, de kínder a prepa y en escuela con RVOE. La inscripción no. La factura debe traer el nombre y la CURP del alumno.' },
  transporteEsc: { n: 'Transporte escolar', per: 'D08', neg: 'no', d: 'Sólo si la escuela obliga a todos a usarlo.' },
  hipoteca: { n: 'Hipoteca', per: 'D05', neg: 'no', sola: 1, d: 'Se restan los intereses. Tu banco te da una constancia cada febrero; no hay que facturar cada pago.' },
  donativo: { n: 'Donativo', per: 'D04', neg: 'no', d: 'Sólo a instituciones autorizadas por el SAT.' },
  funeral: { n: 'Gastos funerarios', per: 'D03', neg: 'no', d: 'Los de tu pareja, padres, abuelos, hijos o nietos.' },
  retiro: { n: 'Ahorro para el retiro', per: 'D06', neg: 'no', sola: 1, d: 'Aportaciones voluntarias que dejas hasta los 65 años. Tu Afore te da la constancia.' },
  gasolina: { n: 'Gasolina', per: '', neg: 'si', elec: 1, d: 'Sólo si el coche es para trabajar, y nunca en efectivo.' },
  auto: { n: 'Mantenimiento del coche', per: '', neg: 'quiza', d: 'Si el coche es de tu actividad.' },
  casetas: { n: 'Casetas y estacionamiento', per: '', neg: 'quiza', d: 'Si el viaje fue de trabajo.' },
  viajeApp: { n: 'Viajes en app', per: '', neg: 'quiza', d: 'Si el viaje fue de trabajo.' },
  restaurante: { n: 'Restaurante', per: '', neg: 'quiza', elec: 1, d: 'Sólo cuenta el 8.5 % de lo que pagas, y con tarjeta. En un viaje de trabajo, hasta $750 al día completos.' },
  viaje: { n: 'Viaje', per: '', neg: 'quiza', d: 'Si el viaje es de trabajo.' },
  telefono: { n: 'Teléfono e internet', per: '', neg: 'si', d: 'La parte que usas para trabajar.' },
  software: { n: 'Programas', per: '', neg: 'si', d: 'Si lo usas para trabajar.' },
  oficina: { n: 'Oficina y papelería', per: '', neg: 'si', d: 'Lo que usas para trabajar.' },
  computo: { n: 'Equipo y electrónica', per: '', neg: 'quiza', uso: 'I04', d: 'Si es equipo para trabajar.' },
  ferreteria: { n: 'Herramienta y materiales', per: '', neg: 'quiza', d: 'Si es material o herramienta de tu actividad.' },
  local: { n: 'Renta y luz', per: '', neg: 'quiza', d: 'Las de tu local u oficina; las de tu casa no.' },
  seguro: { n: 'Seguro', per: '', neg: 'quiza', d: 'El de gastos médicos sí se resta; el de auto, sólo si el coche es de tu actividad.' },
  curso: { n: 'Curso', per: '', neg: 'quiza', d: 'Si te prepara para tu actividad. Idiomas, carrera y maestría no son deducción personal.' },
  trabajo: { n: 'Para trabajar', per: '', neg: 'si', d: 'Lo que tu actividad necesita se resta de tus impuestos.' },
  linea: { n: 'Tienda en línea', per: '', neg: 'quiza', d: 'Si lo compraste para trabajar.' },
  super: { n: 'Súper', per: '', neg: 'no', d: 'La despensa de tu casa no se deduce en ningún régimen.' },
  personal: { n: 'Gasto personal', per: '', neg: 'no', d: 'Es un gasto personal: no se deduce en ningún régimen.' },
  nada: { n: 'Sin factura', per: '', neg: 'no', nunca: 1, d: 'Este movimiento no se factura.' },
  otro: { n: 'Compra', per: '', neg: 'quiza', duda: 1, d: 'No sé qué compraste. Si fue salud o escuela, cámbiale la categoría.' },
};
const PISTAS = [
  ['gmm', /GASTOS MEDICOS|SEGURO MEDICO|\bGMM\b|\bGNP\b.*(MED|SALUD)|BUPA|PLAN SEGURO|\bAXA SALUD/],
  ['lentes', /OPTICA|\bLENTES?\b|DEVLYN|BEN ?& ?FRANK|LUX ?OPTIC|OPTOMETR/],
  ['medico', /DENTIST|DENTAL|ODONTO|ORTODON|HOSPITAL|CLINICA|LABORATORIO|\bCHOPO\b|SALUD DIGNA|\bLAPI\b|MEDICO|MEDICA|\bDRA?\.? [A-Z]|PSICOLOG|NUTRIOLOG|NUTRICION|FISIOTER|TERAPIA|DOCTORALIA|RADIOGRAF|PEDIATR|GINECOLOG|DERMATOLOG|CARDIOLOG|ANGELES|MEDICA SUR|MEDICINA PRIVADA/],
  ['farmacia', /FARMACI|SIMILARES|BENAVIDES|FARMATODO/],
  ['transporteEsc', /TRANSPORTE ESCOLAR/],
  ['colegiatura', /COLEGIO|COLEGIATURA|KINDER|JARDIN DE NI|INSTITUTO .*(ESC|EDU)|PREPARATORIA|ESCUELA|MONTESSORI|\bLICEO\b/],
  ['funeral', /FUNERA|FUNERAL|CREMATORIO|GAYOSSO/],
  ['donativo', /DONATIV|TELETON|CRUZ ROJA|UNICEF|CARITAS|FUNDACION/],
  ['retiro', /AFORE|RETIRO VOLUNTARI|APORTACION VOLUNTARIA/],
  ['gasolina', /GASOLIN|\bPEMEX\b|\bBP\b|\bG500\b|OXXO ?GAS|HIDROSINA|PETRO ?7|PETRO ?SEVEN|\bSHELL\b|\bMOBIL\b|\bREPSOL\b|SERVICIO .*ESTACION|\bARCO\b/],
  ['casetas', /CAPUFE|CASETA|PEAJE|\bPASE\b|\bTAG\b|ALEATICA|ESTACIONAMIENT|PARKING|\bPARCO\b/],
  ['oficina', /OFFICE ?DEPOT|OFFICE ?MAX|PAPELERI|LUMEN/],
  ['computo', /RADIO ?SHACK|STEREN|BEST ?BUY|APPLE STORE|CYBERPUERTA|DDTECH|MACSTORE|ISHOP/],
  ['ferreteria', /HOME ?DEPOT|FERRETER|TRUPER|CONSTRURAMA|AUTOZONE/],
  ['software', /MICROSOFT|GOOGLE ?(ONE|WORKSPACE|CLOUD)|ADOBE|OPENAI|CHATGPT|ANTHROPIC|CLAUDE|CANVA|NOTION|GITHUB|ZOOM|DROPBOX|HOSTING|DOMINIO|FACEBK|META ADS|GOOGLE ADS/],
];
const POR_SUB = { gasolina: 'gasolina', 'apps de viaje': 'viajeApp', estacionamiento: 'casetas', casetas: 'casetas', 'transporte público': 'viajeApp', 'mantenimiento de auto': 'auto', farmacia: 'farmacia', 'médico': 'medico', dentista: 'medico', laboratorio: 'medico', 'óptica': 'lentes', 'teléfono e internet': 'telefono', 'renta y hogar': 'local', 'luz, agua o gas': 'local', seguros: 'seguro', escuela: 'colegiatura', gobierno: 'nada', 'software o IA': 'software', 'electrónica': 'computo', 'hogar y ferretería': 'ferreteria', 'tienda en línea': 'linea', 'crédito de casa': 'hipoteca' };
const POR_CAT = { super: 'super', comida: 'restaurante', transporte: 'viajeApp', suscripciones: 'personal', entretenimiento: 'personal', apuestas: 'nada', salud: 'medico', servicios: 'otro', creditos: 'nada', compras: 'personal', viajes: 'viaje', transferencias: 'nada', efectivo: 'nada', propias: 'nada', ingreso: 'nada' };
/* Un movimiento (o un ticket) → de qué es para el SAT. */
function conceptoDe(m) {
  if (m.concepto && CONCEPTOS[m.concepto]) return m.concepto;
  if (m.tipo === 'deposito' || m.tipo === 'retiro' || m.cat === 'propias' || m.cat === 'ingreso') return 'nada';
  const t = mayus(`${m.nombre || ''} ${m.c || ''}`);
  if (POR_SUB[m.sub]) { // lo que ya se sabe manda, salvo que el nombre sea más exacto
    const p = m.sub === 'seguros' || m.sub === 'renta y hogar' || m.sub === 'farmacia' ? PISTAS.find(([k, re]) => ['gmm', 'colegiatura'].includes(k) && re.test(t)) : null;
    return p ? p[0] : POR_SUB[m.sub];
  }
  const p = ['comida', 'entretenimiento', 'apuestas'].includes(m.cat) ? null : PISTAS.find(([, re]) => re.test(t));
  if (p) return p[0];
  if (m.tipo === 'transferencia' && ['transferencias', 'otros'].includes(m.cat)) return 'otro';
  return POR_CAT[m.cat] || 'otro';
}

/* Lo que se pregunta con palabras: «¿puedo facturar el dentista?» */
const DICHOS = [['gmm', /SEGURO (DE )?(GASTOS|MEDICO)/], ['medico', /DENTISTA|DOCTOR|MEDICO|HOSPITAL|PSICOLOG|NUTRIOLOG|ANALISIS|LABORATORIO|CONSULTA/], ['lentes', /LENTES|ANTEOJOS/], ['farmacia', /MEDICINA|FARMACIA/], ['colegiatura', /COLEGIATURA|ESCUELA|KINDER|PREPA/], ['hipoteca', /HIPOTECA/], ['donativo', /DONA/], ['funeral', /FUNER/], ['retiro', /RETIRO|AFORE/],
  ['gasolina', /GASOLINA/], ['casetas', /CASETA|ESTACIONAMIENTO|PEAJE/], ['viajeApp', /\bUBER\b(?! EATS)|\bDIDI\b(?! FOOD)|TAXI/], ['restaurante', /RESTAURANT|COMIDA|CENA|UBER EATS|RAPPI|DIDI FOOD/], ['super', /SUPER\b|DESPENSA|MANDADO|WALMART|SORIANA/], ['telefono', /CELULAR|TELEFONO|INTERNET/], ['auto', /TALLER|REFACCION|LLANTAS/]];
const conceptoDeTexto = (t) => { const d = DICHOS.find(([k, re]) => CONCEPTOS[k] && re.test(t)) || PISTAS.find(([, re]) => re.test(t)); return d ? d[0] : ''; };

/* ── ¿Me conviene? ──────────────────────────────────────────────────────── */
/* v: 'si' | 'quiza' | 'no'. Da también el uso y el régimen correctos para pedirla. */
function convieneFacturar(m, F) {
  const k = conceptoDe(m), c = CONCEPTOS[k], R = (F && F.reg) || [], G = new Set(R.map((r) => regDe(r).g)), efe = m.tj === 'EFECTIVO' || m.efectivo === true, tot = m.bruto || (m.msi && m.msi.total) || m.m || m.total || 0;
  const con = (v, por, uso) => { uso = uso || 'S01'; const reg = (F && F.principal && usoVale(uso, F.principal) && (uso !== 'S01' || R.length === 1) ? F.principal : R.find((r) => usoVale(uso, r))) || R[0] || ''; return { v, por, uso: usoVale(uso, reg) ? uso : 'S01', reg: String(reg), k, n: c.n }; };
  if (c.nunca) return con('no', c.d);
  if (!R.length) return con('quiza', 'Dime tu régimen y te digo si te conviene.');
  const otros = [...G].filter((g) => ['personal', 'negocio', 'renta'].includes(g)).length;
  if (c.per && (otros || G.has('plataformas') || G.has('resico'))) {
    if (efe) return con('no', 'La pagaste en efectivo: así no se puede deducir. La próxima, con tarjeta o transferencia.', 'S01');
    if (c.sola) return con('no', c.d);
    if (otros) return con(G.has('resico') && !G.has('personal') ? 'quiza' : 'si', !G.has('resico') ? c.d : G.has('personal') ? `${c.d} Cuenta contra tu sueldo, no contra RESICO.` : `${c.d} Sólo contra tus otros ingresos, no contra RESICO.`, c.per);
    if (G.has('plataformas')) return con('quiza', `${c.d} Sólo si presentas declaración anual.`, c.per);
    if (G.size === 1) return con('no', 'En RESICO no hay deducciones personales: esta factura no te devuelve nada.');
  }
  if (c.neg !== 'no') {
    const uso = c.uso || 'G03', deNeg = G.has('negocio') || G.has('empresa');
    if ((deNeg || G.has('resico') || G.has('plataformas')) && efe && (c.elec || tot > 2000)) return con('no', c.elec ? `${c.n} en efectivo no se deduce. La próxima, con tarjeta.` : 'Más de $2,000 en efectivo no se deduce. La próxima, con tarjeta.');
    if (deNeg) return con(c.neg, c.d, uso);
    if (G.has('resico') && k !== 'restaurante') return con('quiza', 'No baja tu ISR, pero recuperas su IVA si es para tu actividad.', uso);
    if (G.has('plataformas')) return con('quiza', `${c.d} Sólo si presentas declaración; con «pagos definitivos» no te devuelve nada.`, uso);
    if (G.has('renta') && ['ferreteria', 'seguro', 'local'].includes(k)) return con('quiza', 'Sólo si es para la casa que rentas y no usas la deducción de 35 %.', uso);
  }
  if (G.has('nada') && G.size === 1) return con('no', 'En tu régimen no declaras: ninguna factura te devuelve dinero.');
  if (c.neg === 'no') return con('no', c.d);
  if (c.duda) return con('quiza', c.d);
  return con('no', G.has('personal') || G.has('renta') ? 'Sólo la puede restar quien tiene un negocio o cobra honorarios.' : 'En tu régimen no te devuelve nada.');
}

/* Tope de las deducciones personales: 5 UMA al año o 15 % de lo que ganas, lo que sea menor. Colegiaturas y retiro van aparte. */
const UMA5 = { 2025: 206367.36, 2026: 213973.2 };
const topePersonal = (anio, ingreso) => { const u = UMA5[anio] || UMA5[2026]; return ingreso > 0 ? Math.min(u, ingreso * 0.15) : u; };
const FUERA_TOPE = ['D02', 'D06', 'D09', 'D10'];

/* ── RFC ────────────────────────────────────────────────────────────────── */
const RFC_RE = /\b([A-ZÑ&]{3,4})[ -]?(\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01]))[ -]?([A-Z\d]{2}[A\d])(?![A-Z\d])/;
/* El último carácter es una comprobación: descubre letras mal leídas. */
function rfcCuadra(r) {
  r = String(r || '').toUpperCase(); if (!/^[A-ZÑ&]{3,4}\d{6}[A-Z\d]{2}[A\d]$/.test(r)) return false;
  const D = '0123456789ABCDEFGHIJKLMN&OPQRSTUVWXYZ Ñ', t = r.length === 12 ? ` ${r}` : r; let s = 0;
  for (let i = 0; i < 12; i++) s += D.indexOf(t[i]) * (13 - i);
  const d = 11 - (s % 11); return t[12] === (d === 11 ? '0' : d === 10 ? 'A' : String(d));
}
const rfcForma = (r) => RFC_RE.test(` ${String(r || '').toUpperCase()} `) && /^.{12,13}$/.test(String(r).trim());
const nombreFiscal = (s) => mayus(s).replace(/[^A-ZÑ&0-9 .,'-]/g, ' ').replace(/\s+/g, ' ').trim();
const sinSociedad = (s) => nombreFiscal(s).replace(/[ ,]+(S\.? ?A\.?( ?P\.? ?I\.?)?|S\.? ?DE ?R\.? ?L\.?|S\.? ?A\.? ?S\.?|S\.? ?C\.?|A\.? ?C\.?)( ?DE ?C\.? ?V\.?)?( ?S\.? ?O\.? ?F\.? ?O\.? ?M\.?.*)?\.?$/, '').trim();

/* ── Constancia de Situación Fiscal (PDF, foto o página de su QR) ─────────── */
function leerConstancia(texto) {
  const L = String(texto || '').split(/\n/).map((s) => mayus(s).replace(/\s+/g, ' ').trim()).filter(Boolean), T = L.join('\n'), P = L.join(' ');
  const de = (re) => { const m = T.match(re); return m ? m[1].trim() : ''; };
  const m = T.match(new RegExp(`RFC\\s*:?\\s*${RFC_RE.source.replace(/^\\b/, '')}`)) || T.match(RFC_RE), rfc = m ? m[1] + m[2] + m[3] : '';
  const corta = (s) => s.replace(/\b(PRIMER APELLIDO|SEGUNDO APELLIDO|APELLIDO|CURP|FECHA|NOMBRE COMERCIAL|REGIMEN CAPITAL|ESTATUS|DATOS|TIPO DE|NOMBRE DE)\b.*$/, '').replace(/[:|]/g, ' ').replace(/\s+/g, ' ').trim();
  let nombre;
  const nom = corta(de(/NOMBRE ?\(S\) ?:? ?(.+)/) || de(/^NOMBRE ?: ?(.+)/m)), a1 = corta(de(/PRIMER APELLIDO ?:? ?(.+)/) || de(/APELLIDO PATERNO ?:? ?(.+)/)), a2 = corta(de(/SEGUNDO APELLIDO ?:? ?(.+)/) || de(/APELLIDO MATERNO ?:? ?(.+)/));
  if (nom && a1) nombre = [nom, a1, a2].filter(Boolean).join(' ');
  else { // cédula: el nombre va suelto entre «Registro Federal de Contribuyentes» y «Nombre, denominación o razón social»
    nombre = corta(de(/DENOMINACION(?:\/| O )RAZON SOCIAL ?: ?(.+)/));
    if (!nombre) { const i = L.findIndex((s) => /REGISTRO FEDERAL DE CONTRIBUYENTES$/.test(s)), j = L.findIndex((s, n) => n > i && /NOMBRE, DENOMINACION/.test(s)); if (i >= 0 && j > i && j - i < 6) nombre = L.slice(i + 1, j).join(' '); }
  }
  nombre = nombreFiscal(nombre || ''); if (rfc.length === 12) nombre = sinSociedad(nombre);
  const cp = de(/(?:CODIGO POSTAL|\bC\.?P\.?)\s*:?\s*(\d{5})\b/);
  // Regímenes: el nombre puede partirse en dos renglones; los que ya terminaron traen dos fechas.
  const reg = [], desde = P.search(/REGIMENES ?:?|CARACTERISTICAS FISCALES/), Z = desde >= 0 ? P.slice(desde) : P, fin = Z.search(/OBLIGACIONES ?: |DESCRIPCION DE LA OBLIGACION|SUS DATOS PERSONALES|CADENA ORIGINAL/), zona = fin > 0 ? Z.slice(0, fin) : Z;
  for (const [k, r] of Object.entries(REGIMENES)) {
    const re = new RegExp(r.re.source.replace(/\|\^[^|]+$/, '')), x = zona.match(re); if (!x) continue;
    const sig = zona.slice(x.index + x[0].length).split(/REGIMEN (?:DE|GENERAL|SIMPL)|SIN OBLIG|FECHA DE ALTA/)[0].slice(0, 160), f = sig.match(/\d{2}\/\d{2}\/\d{4}/g) || [];
    if (f.length < 2) reg.push(k);
  }
  const id = P.match(/IDCIF ?:? ?(\d{9,12})/);
  return { rfc, nombre, cp, reg, idcif: id ? id[1] : '', moral: rfc.length === 12 };
}
/* El QR de la constancia y de la cédula abre una página pública del SAT con esos mismos datos. */
const qrDelSat = (t) => { try { const u = new URL(String(t).trim()); return /^siat\.sat\.gob\.mx$/i.test(u.hostname) && /validadorqr/i.test(u.pathname) ? u.href.replace(/^http:/, 'https:') : ''; } catch { return ''; } };
/* El QR de una factura trae lo necesario para comprobarla. */
function qrDeFactura(t) {
  try { const u = new URL(String(t).trim()); if (!/facturaelectronica\.sat\.gob\.mx$/i.test(u.hostname)) return null; const q = (k) => u.searchParams.get(k) || ''; const uuid = q('id').toUpperCase(); return UUID_RE.test(uuid) ? { uuid, re: q('re').toUpperCase(), rr: q('rr').toUpperCase(), total: parseFloat(q('tt')) || 0 } : null; } catch { return null; }
}
const UUID_RE = /^[0-9A-F]{8}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{12}$/;

/* ── Tiendas: dónde se factura, qué pide y hasta cuándo ─────────────────── */
// modo: portal (con el ticket) · cuenta (pones tu RFC una vez y salen solas) · app (se pide dentro de la app en cada compra).
// plazo: días, 'mes' (dentro del mes) o 'mes10' (hasta el 10 del siguiente). Es la regla de la tienda, no la ley.
const CAMPO = {
  tc: ['TC#', /\bT[C0G]\s*#?\s*[:.]?\s*(\d[\d ]{14,30}\d)/], tr: ['TR#', /\bTR\s*#?\s*[:.]?\s*(\d{3,6})\b/],
  folioV: ['Folio de venta', /FOLIO(?: DE)? VENTA\s*[#:.]*\s*([A-Z0-9-]{3,30})/], idV: ['ID de venta', /\bID(?: DE)? VENTA\s*[#:.]*\s*([A-Z0-9-]{2,30})/],
  folioF: ['Folio para facturar', /(?:FOLIO|CODIGO|CLAVE|NUMERO|REFERENCIA|REF|ID|DATO)\.? (?:PARA |DE |P\/ ?)?(?:FACTURAR|FACTURACION|FACTURA|FACT)\b\s*[#:.]*\s*([A-Z0-9-]*\d[A-Z0-9-]{2,35})/],
  folio: ['Folio', /\bFOLIO\s*[#:.]*\s*([A-Z0-9-]*\d[A-Z0-9-]*)/], ticket: ['Número de ticket', /\b(?:NO\.?|NUM\.?|NUMERO|N[°º])? ?(?:DE )?(?:TICKET|TKT|NOTA|TRANS(?:ACCION)?)\s*(?:NO\.?|NUM\.?|N[°º])?\s*[#:.]*\s*([A-Z0-9-]*\d[A-Z0-9-]*)/],
  barras: ['Número bajo el código de barras', /(?:^|\s)((?:\d[ -]?){14,40})(?:\s|$)/], tienda: ['Tienda', /\b(?:TIENDA|SUCURSAL|SUC\.?|UNIDAD|TDA\.?)\s*(?:NO\.?)?\s*[#:.]*\s*(\d{1,8})\b/],
  caja: ['Caja', /\b(?:CAJA|TERMINAL|POS)\s*(?:NO\.?)?\s*[#:.]*\s*(\d{1,6})\b/], cajero: ['Cajero', /\b(?:CAJERO|CAJER@|OPERADOR|EMPLEADO)\s*(?:NO\.?)?\s*[#:.]*\s*(\d{1,10})\b/],
  orden: ['Orden', /\b(?:ORDEN|PEDIDO|ORDER)\s*(?:NO\.?|NUM\.?)?\s*[#:.]*\s*([A-Z0-9-]*\d[A-Z0-9-]*)/], estacion: ['Estación', /\b(?:ESTACION|E\.?S\.?|PERMISO CRE)\s*(?:NO\.?)?\s*[#:.]*\s*([A-Z0-9/-]*\d[A-Z0-9/-]*)/],
  web: ['Web ID', /\bWEB ?ID\s*[#:.]*\s*([A-Z0-9-]{4,30})/], reserva: ['Código de reservación', /\b(?:RESERVACION|RESERVA|PNR|CLAVE DE RESERV\w*)\s*[#:.]*\s*([A-Z0-9]{6})\b/], asiento: ['Asiento', /\bASIENTO\s*[#:.]*\s*(\d{1,3})\b/],
};
const ALSEA = (o) => `https://alsea.interfactura.com/RegistroDocumento.aspx?opc=${o}`;
const TIENDAS_F = {
  oxxogas: { n: 'OXXO Gas', re: /OXXO ?GAS/, url: 'https://facturacion.oxxogas.com/', pide: ['folio', 'estacion'], plazo: 'mes', cta: 1, k: 'gasolina' },
  oxxo: { n: 'OXXO', re: /\bOXXO\b|CADENA COMERCIAL OXXO/, url: 'https://www4.oxxo.com/facturacionElectronica-web/views/layout/inicio.do', pide: ['folioV', 'idV'], plazo: 'mes', k: 'super' },
  eleven: { n: '7-Eleven', re: /7 ?-? ?ELEVEN|SEVEN ELEVEN/, url: 'https://www.e7-eleven.com.mx/facturacion/KPortalExterno/', pide: ['barras'], plazo: 'mes', k: 'super' },
  sams: { n: "Sam's Club", re: /SAM ?'?S CLUB|\bSAMS\b/, url: 'https://facturacion-clientes.walmart.com/ticket', pide: ['tc', 'tr'], plazo: 30, k: 'super' },
  bodega: { n: 'Bodega Aurrera', re: /AURRERA/, url: 'https://facturacion-clientes.walmart.com/ticket', pide: ['tc', 'tr'], plazo: 30, k: 'super' },
  walmart: { n: 'Walmart', re: /WAL ?-?MART|NUEVA WAL|WM ?EXPRESS/, url: 'https://facturacion-clientes.walmart.com/ticket', pide: ['tc', 'tr'], plazo: 30, k: 'super' },
  cityclub: { n: 'City Club', re: /CITY ?CLUB/, url: 'https://www.cityclub.com.mx/facturacionelectronica', pide: ['ticket'], plazo: 70, cta: 1, k: 'super' },
  soriana: { n: 'Soriana', re: /SORIANA/, url: 'https://www.soriana.com/facturacion-login', pide: ['tienda', 'caja', 'ticket'], plazo: 70, cta: 1, k: 'super' },
  chedraui: { n: 'Chedraui', re: /CHEDRAUI/, url: 'https://www.masfacturaweb.com.mx/chedraui/chedraui_mfw.aspx', pide: ['ticket'], plazo: 'mes10', k: 'super' },
  lacomer: { n: 'La Comer', re: /LA COMER|CITY ?MARKET|\bFRESKO\b|\bSUMESA\b/, url: 'https://www.lacomer.com.mx/emision-cfdiwebangular/#/lacomer', pide: ['barras'], plazo: 'mes', k: 'super' },
  heb: { n: 'H-E-B', re: /\bH ?-? ?E ?-? ?B\b/, url: 'https://facturacion.heb.com.mx/', pide: ['ticket', 'tienda', 'caja'], plazo: 'mes', gringa: 1, k: 'super', nota: 'Su ticket pone la fecha como mes/día.' },
  costco: { n: 'Costco', re: /COSTCO/, url: 'https://www3.costco.com.mx/facturacion', pide: ['ticket'], plazo: 60, k: 'super' },
  ley: { n: 'Casa Ley', re: /CASA LEY|\bLEY EXPRESS/, url: 'https://aplicaciones.casaley.com.mx/facturacionelectronica/CapturaFacturacion.aspx', pide: ['barras'], plazo: 'mes', k: 'super' },
  smart: { n: 'Smart & Final', re: /SMART ?(&|Y|AND)? ?FINAL/, url: 'https://www.smartnfinal.com.mx/facturacion/', pide: ['barras'], plazo: 10, k: 'super' },
  waldos: { n: "Waldo's", re: /WALDO/, url: 'https://facturacion.waldos.com/', pide: ['tienda', 'caja', 'cajero', 'ticket'], plazo: 90, k: 'super' },
  fguad: { n: 'Farmacias Guadalajara', re: /FARMACIAS? GUADALAJARA|\bFRAGUA\b/, url: 'https://www.movil.farmaciasguadalajara.com/facturacion/', pide: ['folio', 'caja'], plazo: 'mes', k: 'farmacia' },
  fahorro: { n: 'Farmacias del Ahorro', re: /FARMACIAS? DEL AHORRO|FAHORRO/, url: 'https://fahorro.masfacturaweb.com.mx/creafactura', pide: ['folioF'], plazo: 'mes', k: 'farmacia' },
  benavides: { n: 'Farmacias Benavides', re: /BENAVIDES/, url: 'https://e-facturate.com/benavides/', pide: ['folioF', 'folio'], plazo: 'mes', k: 'farmacia', nota: 'Su portal encuentra tu compra a los 2 días hábiles.' },
  sanpablo: { n: 'Farmacia San Pablo', re: /FARMACIAS? SAN PABLO/, url: 'https://emision-sanpablo-portal-auto-prod.pegasotecnologia.mx/', pide: ['folio'], plazo: 'mes', k: 'farmacia' },
  similares: { n: 'Farmacias Similares', re: /SIMILARES|DR\.? ?SIMI/, url: 'https://facturacion.gpupm.com/simifactura/facturacion', pide: ['folioF'], plazo: 'mes', k: 'farmacia' },
  homedepot: { n: 'The Home Depot', re: /HOME ?DEPOT/, url: 'https://facturacion.homedepot.com.mx/', pide: ['ticket'], plazo: 'mes', k: 'ferreteria' },
  suburbia: { n: 'Suburbia', re: /SUBURBIA/, url: 'https://facturacionclientes.liverpool.com.mx/', pide: ['folioF'], plazo: 'mes', k: 'personal' },
  liverpool: { n: 'Liverpool', re: /LIVERPOOL/, url: 'https://facturacionclientes.liverpool.com.mx/', pide: ['folioF'], plazo: 'mes', k: 'personal' },
  palacio: { n: 'El Palacio de Hierro', re: /PALACIO DE HIERRO/, url: 'https://palaciodehierro.cfdinova.com.mx/PortalFacturacionPH/', pide: ['folioF', 'ticket'], plazo: 'mes', k: 'personal' },
  sanborns: { n: 'Sanborns', re: /SANBORN/, url: 'https://facturaelectronica.sanborns.com.mx/', pide: ['ticket', 'caja', 'tienda'], plazo: 7, k: 'personal' },
  sears: { n: 'Sears', re: /\bSEARS\b/, url: 'https://facturaelectronica.sears.com.mx/', pide: ['ticket', 'caja', 'tienda'], plazo: 'mes', k: 'personal' },
  odepot: { n: 'Office Depot', re: /OFFICE ?DEPOT/, url: 'https://facturacion.officedepot.com.mx/', pide: ['folioF', 'folio'], plazo: 'mes', k: 'oficina' },
  omax: { n: 'OfficeMax', re: /OFFICE ?MAX/, url: 'https://facturacion.officemax.com.mx/Factura_WS_48/', pide: ['folioF'], plazo: 'mes', k: 'oficina' },
  radioshack: { n: 'RadioShack', re: /RADIO ?SHACK/, url: 'https://facturacion.radioshack.com.mx/', pide: ['folioF', 'folio'], plazo: 'mes', k: 'computo' },
  steren: { n: 'Steren', re: /\bSTEREN\b/, url: 'https://facturacion.steren.com.mx/', pide: ['tienda', 'ticket'], plazo: 'mes', k: 'computo' },
  autozone: { n: 'AutoZone', re: /AUTO ?ZONE/, url: 'https://autozone.cdc.origon.cloud/facturacion', pide: ['ticket'], plazo: 'mes', k: 'auto' },
  petco: { n: 'Petco', re: /\bPETCO\b/, url: 'https://factura.petco.com.mx/', pide: ['folioF', 'ticket'], plazo: 30, k: 'personal' },
  starbucks: { n: 'Starbucks', re: /STARBUCKS|CAFE SIRENA/, url: ALSEA('Starbucks'), pide: ['tienda', 'ticket'], plazo: 30, k: 'restaurante' },
  burger: { n: 'Burger King', re: /BURGER ?KING/, url: ALSEA('BurgerKing'), pide: ['ticket', 'tienda'], plazo: 30, k: 'restaurante' },
  vips: { n: 'Vips', re: /\bVIPS\b/, url: ALSEA('Vips'), pide: ['ticket'], plazo: 30, k: 'restaurante' },
  chilis: { n: "Chili's", re: /CHILI'?S/, url: ALSEA('Chilis'), pide: ['ticket'], plazo: 30, k: 'restaurante' },
  dominos: { n: "Domino's Pizza", re: /DOMINO'?S/, url: 'https://www.facturadominos.com/', pide: ['tienda', 'orden'], plazo: 30, k: 'restaurante' },
  mcd: { n: "McDonald's", re: /MC ?DONALD/, url: 'https://www.facturacionmcdonalds.com.mx/', pide: ['tienda', 'caja', 'ticket'], plazo: 'mes', k: 'restaurante' },
  subway: { n: 'Subway', re: /\bSUBWAY\b/, url: 'https://clientes.facturassubway.mx/', pide: ['ticket', 'tienda'], plazo: 'mes', k: 'restaurante' },
  toks: { n: 'Toks', re: /\bTOKS\b/, url: 'https://efactura.toks.com.mx/', pide: ['ticket', 'folio'], plazo: 'mes', k: 'restaurante' },
  cinepolis: { n: 'Cinépolis', re: /CINEPOLIS/, url: 'https://cinepolis.cdc.origon.cloud/facturacion', pide: ['folio', 'ticket'], plazo: 'mes', k: 'personal', nota: 'Escribe el total sin cargo por servicio ni donativo.' },
  petro7: { n: 'Petro Seven', re: /PETRO ?-?(7|SEVEN)/, url: 'https://tarjetapetro-7.com.mx:8443/KPortalExterno/express', pide: ['estacion', 'folio', 'web'], plazo: 'mes', k: 'gasolina', facil: ['También por WhatsApp', 'Mándales la foto del ticket y tu constancia. O activa la facturación automática en su app Sevenly y tus cargas salen solas.', 'https://wa.me/528112273410'] },
  bp: { n: 'BP', re: /\bBP\b/, url: 'https://gasolineriabp.com.mx/facturagasbpme/', pide: ['folio', 'estacion', 'web'], plazo: 'mes', k: 'gasolina' },
  g500: { n: 'G500', re: /\bG ?500\b/, url: 'https://g500network.com/facturacion-en-linea/', pide: ['estacion', 'folio', 'web'], plazo: 'mes', k: 'gasolina', nota: 'Primero busca tu estación; cada una tiene su portal.' },
  capufe: { n: 'CAPUFE', re: /CAPUFE|CAMINOS Y PUENTES/, url: 'https://facturacioncapufe.com.mx/Capufe/', pide: ['folio'], plazo: 30, k: 'casetas' },
  pase: { n: 'PASE', re: /\bPASE\b|\bI ?D MEXICO\b/, url: 'https://apps.pase.com.mx/fc/', modo: 'cuenta', plazo: 'mes', k: 'casetas', pasos: ['Entra a tu cuenta PASE y registra tus <b>datos fiscales</b>.', 'Si pagas después de cruzar, elige <b>factura mensual</b>.', 'Si recargas saldo, cada recarga sale con su factura.'] },
  ado: { n: 'ADO', re: /\bADO\b|GRUPO ADO/, url: 'https://factura.grupoado.com.mx/FETFS/', pide: ['folio', 'asiento'], plazo: 'mes', k: 'viaje' },
  volaris: { n: 'Volaris', re: /VOLARIS/, url: 'https://factura.volaris.com/', pide: ['reserva'], plazo: 'mes', k: 'viaje' },
  viva: { n: 'Viva', re: /VIVA ?AEROBUS|\bVIVA AERO/, url: 'https://facturacion.vivaaerobus.com/', pide: ['reserva'], plazo: 'mes', k: 'viaje' },
  kfc: { n: 'KFC', re: /\bKFC\b|KENTUCKY/, url: 'https://facturacion.prb.com.mx:444/', pide: ['folio'], plazo: 'mes', k: 'restaurante' },
  littlecaesars: { n: 'Little Caesars', re: /LITTLE CAE?SAR'?S?/, url: 'https://littlecaesars.libellum.com.mx/ticket.aspx', pide: ['ticket'], plazo: 'mes', k: 'restaurante' },
  carlsjr: { n: "Carl's Jr", re: /CARL'?S JR/, url: 'https://carlsjr.cdc.origon.cloud/facturacion', pide: ['ticket', 'tienda'], plazo: 'mes', k: 'restaurante' },
  krispy: { n: 'Krispy Kreme', re: /KRISPY ?KREME/, url: 'https://facturacion.krispykreme.com.mx/', pide: ['ticket'], plazo: 'mes', k: 'restaurante' },
  panda: { n: 'Panda Express', re: /PANDA EXPRESS/, url: 'https://efactura.pandaexpress.com.mx/facturacion', pide: ['folioF'], plazo: 'mes', k: 'restaurante' },
  hooters: { n: 'Hooters', re: /\bHOOTERS\b/, url: 'https://hooters.pv1.mx/autofactura', pide: ['ticket'], plazo: 'mes', k: 'restaurante' },
  friends50: { n: '50 Friends', re: /\b50 FRIENDS\b/, url: 'https://50friends.pv1.mx/factura', pide: ['ticket'], plazo: 'mes', k: 'restaurante' },
  sushiroll: { n: 'Sushi Roll', re: /SUSHI ?ROLL/, url: 'https://sushiroll.com.mx/facturacion', pide: ['folioF'], plazo: 'mes', k: 'restaurante' },
  garat: { n: 'Tierra Garat', re: /TIERRA GARAT/, url: 'https://tierragarat.cdc.origon.cloud/facturacion', pide: ['ticket'], plazo: 'mes', k: 'restaurante' },
  esperanza: { n: 'La Esperanza', re: /PASTELERIA LA ESPERANZA|PANADERIA LA ESPERANZA/, url: 'https://cfdi.esperanza.mx/Facturar', pide: ['folio'], plazo: 'mes', k: 'restaurante' },
  tresb: { n: 'Tiendas 3B', re: /\bTIENDAS? (3 ?B|TRES B)\b/, url: 'https://clientes.3bfactura.com/', pide: ['ticket', 'tienda'], plazo: 'mes', k: 'super' },
  circlek: { n: 'Circle K', re: /\bCIRCLE ?K\b/, url: 'https://facturacion.portalcck.com/', pide: ['ticket', 'tienda'], plazo: 'mes', k: 'super' },
  calimax: { n: 'Calimax', re: /\bCALIMAX\b/, url: 'https://facturas.calimaxjs.com/#/facturacion', pide: ['ticket'], plazo: 'mes', k: 'super' },
  merza: { n: 'Merza', re: /\bMERZA\b/, url: 'https://facturacionmerza.com/', pide: ['ticket'], plazo: 'mes', k: 'super' },
  alsuper: { n: 'Alsuper', re: /\bAL ?SUPER\b/, url: 'https://facturacion.alsuper.com/', pide: ['folio'], plazo: 'mes', k: 'super' },
  merco: { n: 'Merco', re: /\bMERCO\b/, url: 'https://factura33.merco.mx/cfdWebMerco/asp/Facturacion.aspx', pide: ['ticket', 'tienda'], plazo: 'mes', k: 'super' },
  gzorro: { n: 'Grupo Zorro', re: /ZORRO ABARROTERO|GRUPO ZORRO|\bEL ZORRO\b/, url: 'https://www.facturagrupozorro.com.mx/manualBilling', pide: ['ticket', 'tienda'], plazo: 'mes', k: 'super' },
  europea: { n: 'La Europea', re: /\bLA EUROPEA\b/, url: 'https://factura.laeuropea.com.mx/cfdi/facturador/fast-billing', pide: ['ticket'], plazo: 'mes', k: 'super' },
  yza: { n: 'Farmacias YZA', re: /\bYZA\b/, url: 'https://tickets.diverza.com/farmacias-yza/facturar-ticket', pide: ['ticket'], plazo: 'mes', k: 'farmacia' },
  devlyn: { n: 'Devlyn', re: /\bDEVLYN\b/, url: 'https://posap.devlyn.me/facturacionWeb/', pide: ['ticket'], plazo: 'mes', k: 'lentes' },
  starmedica: { n: 'Star Médica', re: /STAR ?MEDICA/, url: 'https://facturacion.starmedica.com:8098/', pide: ['folio'], plazo: 'mes', k: 'medico' },
  sally: { n: 'Sally Beauty', re: /\bSALLY\b/, url: 'https://facturacion.sallymexico.com/facturacion', pide: ['ticket'], plazo: 'mes', k: 'personal' },
  miniso: { n: 'Miniso', re: /\bMINISO\b/, url: 'https://tickets.diverza.com/miniso-mexico/facturar-ticket', pide: ['ticket'], plazo: 'mes', k: 'personal' },
  cya: { n: 'C&A', re: /\bC ?& ?A\b|\bCYA MODA\b/, url: 'https://facturacion.cyamoda.com/', pide: ['ticket', 'tienda'], plazo: 'mes', k: 'personal' },
  cuidado: { n: 'Cuidado con el Perro', re: /CUIDADO CON EL PERRO/, url: 'https://www.masfacturaweb.com.mx:73/Garcia', pide: ['ticket', 'tienda', 'caja'], plazo: 'mes', k: 'personal' },
  shasa: { n: 'Shasa', re: /\bSHASA\b/, url: 'https://solutions.cepdi.mx/Hypsters_Portal_Tickets/Receptor/CapturaTicketShasa', pide: ['ticket'], plazo: 'mes', k: 'personal' },
  marti: { n: 'Martí', re: /DEPORTES MARTI|\bMARTI\.MX\b|GRUPO MARTI\b/, url: 'https://portalcfdi.masnegocio.com/bienvenida/index/2', pide: ['folioF'], plazo: 'mes', k: 'personal' },
  juguetron: { n: 'Juguetrón', re: /\bJUGUETRON\b/, url: 'https://facturacionjuguetron.azurewebsites.net/', pide: ['ticket'], plazo: 'mes', k: 'personal' },
  gandhi: { n: 'Gandhi', re: /\bGANDHI\b/, url: 'https://www.gandhi.com.mx/facturacion', pide: ['ticket'], plazo: 'mes', k: 'personal' },
  maskota: { n: '+Kota', re: /\+ ?KOTA\b|\bMASKOTA\b/, url: 'https://cw.pos.mx/factura/maskota', pide: ['folioF'], plazo: 'mes', k: 'personal' },
  fantasias: { n: 'Fantasías Miguel', re: /FANTASIAS MIGUEL/, url: 'https://fact.fantasiasmiguel.mx/facturacion/facturas.aspx', pide: ['ticket'], plazo: 'mes', k: 'personal' },
  parisina: { n: 'La Parisina', re: /\bPARISINA\b/, url: 'https://facturacion.laparisina.com.mx/', pide: ['ticket'], plazo: 'mes', k: 'personal' },
  ikea: { n: 'IKEA', re: /\bIKEA\b/, url: 'https://ikea.cdc.origon.cloud/facturacion', pide: ['ticket'], plazo: 'mes', k: 'ferreteria' },
  sodimac: { n: 'Sodimac', re: /\bSODIMAC\b/, url: 'https://sodimac.detickets.mx/#/ticket/buscar', pide: ['caja', 'tr'], plazo: 'mes', k: 'ferreteria' },
  interceramic: { n: 'Interceramic', re: /\bINTERCERAMIC\b/, url: 'https://solucionfactible.com/facturacion/interceramic/m/generate.jsp', pide: ['folioF'], plazo: 'mes', k: 'ferreteria' },
  mobil: { n: 'Mobil', re: /\bMOBIL\b/, url: 'https://mobil.efectifactura.com/', pide: ['ticket', 'estacion'], plazo: 'mes', k: 'gasolina' },
  repsol: { n: 'Repsol', re: /\bREPSOL\b/, url: 'https://repsolfacturacion.nexusfuel.com/', pide: ['folioF', 'ticket'], plazo: 'mes', k: 'gasolina' },
  totalgas: { n: 'TotalGas', re: /\bTOTAL ?GAS\b/, url: 'https://totalgasfactura.nexusfuel.mx/', pide: ['folioF', 'ticket'], plazo: 'mes', k: 'gasolina' },
  conmex: { n: 'Circuito Exterior Mexiquense', re: /CIRCUITO EXTERIOR|\bCONMEX\b/, url: 'https://portalfacturacion.circuitoexterior.mx/PortalWEBCONMEX', pide: ['ticket'], plazo: 'mes', k: 'casetas' },
  golfo: { n: 'Autopista Golfo Centro', re: /GOLFO CENTRO/, url: 'https://facturaciongolfocentro.com/peajeclic/index.php', pide: ['folio'], plazo: 'mes', k: 'casetas' },
  redvia: { n: 'Red Vía Corta', re: /RED ?VIA ?CORTA/, url: 'https://redviacorta.mx/es/factura', pide: ['ticket'], plazo: 'mes', k: 'casetas' },
  copexa: { n: 'Autopista Perote-Xalapa (Copexa)', re: /\bCOPEXA\b|PEROTE.{0,3}XALAPA/, url: 'https://www.csticket.mx/copexa/', pide: ['ticket'], plazo: 'mes', k: 'casetas' },
  etn: { n: 'ETN', re: /\bETN\b/, url: 'https://venta.etn.com.mx/facturacionelectronica', pide: ['folio'], plazo: 'mes', k: 'viaje' },
  omnibus: { n: 'Ómnibus de México', re: /OMNIBUS DE MEXICO/, url: 'https://venta.odm.com.mx/FacturacionElectronica/IndexFacturaElec.html', pide: ['folio'], plazo: 'mes', k: 'viaje' },
  estrellablanca: { n: 'Estrella Blanca', re: /ESTRELLA BLANCA/, url: 'https://factura.estrellablanca.com.mx/generar-factura', pide: ['folio'], plazo: 'mes', k: 'viaje' },
  estrellaroja: { n: 'Estrella Roja', re: /ESTRELLA ROJA/, url: 'https://facturas.estrellaroja.com.mx/generar-factura', pide: ['folioF'], plazo: 'mes', k: 'viaje' },
  flechaamarilla: { n: 'Primera Plus y Flecha Amarilla', re: /PRIMERA PLUS|FLECHA AMARILLA/, url: 'https://www.facturaelectronicagfa.mx/#/emision/servicio', pide: ['folio'], plazo: 'mes', k: 'viaje' },
  autovias: { n: 'Autovías', re: /\bAUTOVIAS\b/, url: 'https://venta.autovias.com.mx/request.aspx?PRGNAME=Facturacion', pide: ['folio'], plazo: 'mes', k: 'viaje' },
  estafeta: { n: 'Estafeta', re: /\bESTAFETA\b/, url: 'https://www.estafeta.com/FACTURACION', pide: ['ticket'], plazo: 'mes', k: 'oficina' },
  uber: { n: 'Uber', re: /\bUBER\b/, url: 'https://riders.uber.com/', modo: 'cuenta', plazo: 'mes', k: 'viajeApp', pasos: ['En la app de Uber abre <b>Cuenta</b> y busca <b>Perfil fiscal</b> o <b>Facturación</b>.', 'Escribe tus datos una vez.', 'Tus siguientes viajes y pedidos llegan facturados a tu correo.'] },
  didi: { n: 'DiDi', re: /\bDIDI\b/, url: '', modo: 'app', plazo: 'mes', k: 'viajeApp', pasos: ['En la app de DiDi abre tu <b>historial</b> y elige el viaje.', 'Toca <b>Facturar</b> y pon tus datos la primera vez.'] },
  amazon: { n: 'Amazon', re: /AMAZON|\bAMZN?\b/, url: 'https://www.amazon.com.mx/hz/taxidregistration', modo: 'cuenta', plazo: 'mes', k: 'linea', pasos: ['En Amazon abre <b>Cuenta</b> y luego <b>Registro de RFC</b>.', 'Escribe tus datos una vez.', 'Lo que vende Amazon se factura solo. Lo de otros vendedores se le pide a cada uno desde el pedido.'] },
  mercadolibre: { n: 'Mercado Libre', re: /MERCADO ?LIBRE|MERCADOLIBRE/, url: 'https://www.mercadolibre.com.mx/ayuda/25869', modo: 'cuenta', plazo: 'mes', k: 'linea', pasos: ['En Mercado Libre abre <b>Mi perfil</b> y luego <b>Datos fiscales</b>.', 'Escríbelos antes de comprar.', 'La factura aparece en cada compra, en <b>Mis compras</b>.'] },
  telcel: { n: 'Telcel', re: /TELCEL/, url: '', modo: 'cuenta', k: 'telefono', pasos: ['En <b>Mi Telcel</b> abre <b>Factura</b> y registra tu RFC.', 'Desde el siguiente mes tu recibo sale con tus datos.'] },
  telmex: { n: 'Telmex', re: /TELMEX/, url: '', modo: 'cuenta', k: 'telefono', pasos: ['En <b>Mi Telmex</b> abre <b>Datos fiscales</b>.', 'Desde el siguiente mes tu recibo sale con tus datos.'] },
  izzi: { n: 'izzi', re: /\bIZZI\b/, url: '', modo: 'cuenta', k: 'telefono', pasos: ['En la app de izzi abre tu <b>perfil</b> y registra tu RFC.', 'Desde el siguiente mes tu recibo sale con tus datos.'] },
  totalplay: { n: 'Totalplay', re: /TOTAL ?PLAY/, url: '', modo: 'cuenta', k: 'telefono', pasos: ['En la app de Totalplay abre <b>Mi cuenta</b> y registra tu RFC.', 'Desde el siguiente mes tu recibo sale con tus datos.'] },
  megacable: { n: 'Megacable', re: /MEGACABLE/, url: '', modo: 'cuenta', k: 'telefono', pasos: ['En <b>Mi Mega</b> abre tus datos y registra tu RFC.', 'Desde el siguiente mes tu recibo sale con tus datos.'] },
  cfe: { n: 'CFE', re: /\bCFE\b|COMISION FEDERAL/, url: '', modo: 'cuenta', k: 'local', pasos: ['En la app <b>CFE Contigo</b> abre tu servicio y actualiza tus datos fiscales.', 'Tu recibo de luz es tu factura desde el siguiente periodo.'] },
};
/* Lo que falta para pedirla. Folio, ticket y folio para facturar son el mismo número con distinto nombre: basta uno. */
const MISMO_NUM = ['folioF', 'folio', 'ticket', 'orden'];
const faltaDelTicket = (id, campos) => { const c = campos || {}, uno = MISMO_NUM.some((k) => c[k]); return ((TIENDAS_F[id] || {}).pide || []).filter((k) => !c[k] && !(uno && MISMO_NUM.includes(k))); };
const tiendaF = (id) => (id && TIENDAS_F[id]) || null;
const tiendaDe = (texto) => { const t = mayus(texto); let mejor = '', en = Infinity; for (const [id, x] of Object.entries(TIENDAS_F)) { const m = t.match(x.re); if (m && m.index < en) { mejor = id; en = m.index; } } return mejor; };
/* Hasta cuándo: la tienda pone su plazo; la ley deja pedirla durante todo el año de la compra. */
function venceFactura(f, id) {
  const p = (tiendaF(id) || {}).plazo || 'mes', d = fecha(f), ley = `${f.slice(0, 4)}-12-31`;
  const t = p === 'mes' ? iso(new Date(d.getFullYear(), d.getMonth() + 1, 0)) : p === 'mes10' ? iso(new Date(d.getFullYear(), d.getMonth() + 1, 10)) : iso(sumaDias(d, p));
  return { tienda: t, ley, conocido: !!(tiendaF(id) && tiendaF(id).plazo && tiendaF(id).plazo !== 'mes') };
}

/* ── Ticket (foto o PDF) → datos para facturar ──────────────────────────── */
const M_TK = /\$?\s*(\d{1,3}(?:[ ,]\d{3})+|\d+)\s?[.,]\s?(\d{2})(?![\d%])/g;
const montosTk = (s) => [...s.matchAll(M_TK)].map((m) => parseFloat(`${m[1].replace(/[ ,]/g, '')}.${m[2]}`)).filter((n) => n > 0 && n < 1e7);
const MES_TK = { ENE: 1, JAN: 1, FEB: 2, MAR: 3, ABR: 4, APR: 4, MAY: 5, JUN: 6, JUL: 7, AGO: 8, AUG: 8, SEP: 9, SET: 9, OCT: 10, NOV: 11, DIC: 12, DEC: 12 };
function fechaTicket(T, gringa) {
  const h = iso(hoy()), min = iso(sumaDias(hoy(), -500)), C = [];
  const pon = (y, m, d, peso) => { y = +y; if (y < 100) y += 2000; if (m >= 1 && m <= 12 && d >= 1 && d <= 31) { const f = `${y}-${pad(m)}-${pad(d)}`; if (f >= min && f <= h) C.push({ f, peso }); } };
  for (const m of T.matchAll(/(?:^|[^\d])(\d{1,2})\s?[/.-]\s?(\d{1,2})\s?[/.-]\s?(20\d\d|\d\d)(?!\d)/g)) { const a = +m[1], b = +m[2]; if (gringa) pon(m[3], a, b, 3); else pon(m[3], b, a, 2); if (gringa) pon(m[3], b, a, 1); else pon(m[3], a, b, 1); }
  for (const m of T.matchAll(/(20\d\d)[/.-](\d{2})[/.-](\d{2})(?!\d)/g)) pon(m[1], +m[2], +m[3], 3);
  for (const m of T.matchAll(/(\d{1,2})\s?[/. -]?\s?(?:DE )?(ENE|JAN|FEB|MAR|ABR|APR|MAY|JUN|JUL|AGO|AUG|SEP|SET|OCT|NOV|DIC|DEC)[A-Z]*\.?\s?[/. -]?\s?(?:DEL? )?(20\d\d|\d\d)(?!\d)/g)) pon(m[3], MES_TK[m[2]], +m[1], 3);
  C.sort((a, b) => b.peso - a.peso); return C.length ? C[0].f : '';
}
function leerTicket(lineas, qrs = []) {
  const L = lineas.map((s) => mayus(s).replace(/\s+/g, ' ').replace(/\b(TC|TR|TE|OP|TDA)[IHLW4¥]\b/g, '$1#').replace(/([A-Z0-9])\.\s+(?=(?:COM|MX|NET|ORG)\b)/g, '$1.').trim()).filter(Boolean), T = L.join('\n'), out = { tienda: tiendaDe(T), comercio: '', rfc: '', total: 0, f: '', h: '', url: '', campos: {}, efectivo: null, concepto: '' };
  const tq = qrs.find((q) => /^https?:\/\//i.test(q) && !/sat\.gob\.mx/i.test(q)); if (!out.tienda && tq) out.tienda = tiendaDe(tq);
  const t = tiendaF(out.tienda);
  const r = [...T.matchAll(new RegExp(RFC_RE.source, 'g'))].map((m) => m[1] + m[2] + m[3]).filter((x) => x.length === 12 || rfcCuadra(x)); out.rfc = r.find((x) => x.length === 12 && rfcCuadra(x)) || r[0] || '';
  // Total: el renglón que dice TOTAL (no subtotal, ni artículos, ni IVA); si no hay, el monto más grande que no sea lo entregado o el cambio.
  let cand = [];
  L.forEach((s, i) => {
    if (!/\bT ?O ?T ?A ?L\b/.test(s) || /SUB ?-?TOTAL|TOTAL (DE )?(ART|PIEZ|PROD|IVA|IEPS|IMPUESTO|AHORR|DESC|PUNTOS|UNID)|AHORRO|ARTICULOS/.test(s)) return;
    const v = montosTk(s); if (v.length) cand.push({ v: v[v.length - 1], p: /PAGAR|NETO|M\.?N|MXN|VENTA|COMPRA|\$/.test(s) ? 2 : 1, i }); else { const w = montosTk(L[i + 1] || ''); if (w.length === 1) cand.push({ v: w[0], p: 1, i }); }
  });
  cand = cand.sort((a, b) => b.p - a.p || b.v - a.v);
  if (cand.length) out.total = cand[0].v;
  else { const v = L.filter((s) => !/CAMBIO|EFECTIVO|RECIBID|ENTREGAD|PAGO CON|SALDO|PUNTOS|SUB ?-?TOTAL|IVA/.test(s)).reduce((a, s) => a.concat(montosTk(s)), []); out.total = v.length ? Math.max(...v) : 0; }
  out.f = fechaTicket(T, t && t.gringa);
  const h = T.match(/\b([01]?\d|2[0-3])[:.]([0-5]\d)(?:[:.][0-5]\d)?\s?([AP])?\.? ?M?\b/); if (h && /:/.test(h[0])) { let hh = +h[1]; if (h[3] === 'P' && hh < 12) hh += 12; if (h[3] === 'A' && hh === 12) hh = 0; out.h = `${pad(hh)}:${h[2]}`; }
  if (/\bEFECTIVO\b/.test(T) && !/TARJETA|DEBITO|CREDITO|VISA|MASTERCARD|\*{3,}\d{4}/.test(T)) out.efectivo = true; else if (/TARJETA|DEBITO|CREDITO|VISA|MASTERCARD|AMEX|\*{3,} ?\d{4}/.test(T)) out.efectivo = false;
  // Portal: el que diga el ticket gana si no es una tienda conocida.
  const u = T.match(/(?:HTTPS?:\/\/)?(?:[A-Z0-9-]+\.)+(?:COM|MX|NET|ORG|CLOUD|APP|IO)(?:\.MX)?(?::\d{2,5})?(?:\/[^\s,;]*)?/g) || [], uf = u.find((x) => /FACTUR|CFDI|INVOICE/.test(x)) || (/FACTUR/.test(T) ? u[u.length - 1] : '');
  const tal = (x) => { const o = lineas.join('\n'), i = o.toUpperCase().indexOf(x), y = i < 0 ? '' : o.slice(i, i + x.length); return /[a-z]/.test(y) ? y : x.toLowerCase(); }; // hay páginas que distinguen mayúsculas
  out.url = t && t.url ? t.url : tq || (uf ? `https://${tal(uf).replace(/^https?:\/\//i, '')}` : '');
  // Datos que piden los portales
  const quiere = t && t.pide ? t.pide : Object.keys(CAMPO).filter((k) => !['barras', 'tienda', 'caja', 'cajero', 'asiento'].includes(k));
  for (const k of [...quiere, ...(t ? [] : ['barras'])]) {
    const m = T.match(new RegExp(CAMPO[k][1].source, 'm')); if (m) out.campos[k] = m[1].trim().replace(k === 'barras' ? /[^\d]/g : /^-+|-+$/g, '');
  }
  if (!t && out.campos.folioF) delete out.campos.folio;
  // Quién es: la razón social o el primer renglón con nombre.
  if (t) out.comercio = t.n;
  else {
    const rs = L.slice(0, 14).find((s) => /\bS\.? ?A\.?( DE C\.? ?V|\b)|S\.? DE R\.? ?L|\bS\.? ?C\.?$/.test(s) && !/AVISO|FACTUR/.test(s));
    const pr = L.slice(0, 8).find((s) => (s.match(/[A-ZÑ]/g) || []).length >= 4 && !/^(TICKET|RFC|R\.F\.C|CALLE|AV\b|AV\.|COL\b|COL\.|C\.P|TEL|FECHA|SUCURSAL|BIENVENID|GRACIAS|NOTA|FOLIO|HORA|REGIMEN|VENTA)/.test(s) && !RFC_RE.test(s) && !/\bC\.?P\.? ?\d{5}/.test(s));
    out.comercio = (rs && pr && L.indexOf(pr) < L.indexOf(rs) ? pr : sinSociedad(rs || '') || pr || '').slice(0, 60);
  }
  const p = PISTAS.find(([, re]) => re.test(T)); out.concepto = t ? t.k : p ? p[0] : /MESERO|MESA\b|COMENSAL|PROPINA|RESTAURANT/.test(T) ? 'restaurante' : '';
  return out;
}
/* ¿Qué movimiento es este ticket? El mismo monto y casi el mismo día. */
function movDeTicket(t, movs) {
  if (!t.total) return null;
  const C = movs.filter((m) => m.tipo !== 'deposito' && Math.abs((m.bruto || (m.msi && m.msi.total) || m.m) - t.total) < 0.02 && (!t.f || Math.abs(difDias(fecha(m.f), fecha(t.f))) <= 3));
  const n = mayus(t.comercio).split(/\s+/).filter((x) => x.length > 3), p = (m) => (t.f ? -Math.abs(difDias(fecha(m.f), fecha(t.f))) : 0) + (n.some((x) => mayus(`${m.nombre} ${m.c}`).includes(x)) ? 5 : 0);
  return C.sort((a, b) => p(b) - p(a) || b.f.localeCompare(a.f))[0] || null;
}

/* ── CFDI (el XML de la factura) ────────────────────────────────────────── */
function leerCFDI(xml) {
  const x = String(xml || '').replace(/<!--[\s\S]*?-->/g, ''), ent = (s) => s.replace(/&(amp|lt|gt|quot|apos|#\d+|#x[\da-f]+);/gi, (_, e) => ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[e.toLowerCase()] || String.fromCharCode(/^#x/i.test(e) ? parseInt(e.slice(2), 16) : +e.slice(1))));
  const et = (n) => { const m = x.match(new RegExp(`<(?:[\\w-]+:)?${n}(?=[\\s/>])([^>]*)>`)); if (!m) return null; const o = {}; for (const a of m[1].matchAll(/([\w:]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) o[a[1]] = ent(a[2] == null ? a[3] : a[2]); return o; };
  const c = et('Comprobante'), e = et('Emisor'), r = et('Receptor'), t = et('TimbreFiscalDigital'); if (!c || !e || !r) return null;
  const imp = x.match(/TotalImpuestosTrasladados\s*=\s*"([\d.]+)"/g), con = [...x.matchAll(/<(?:[\w-]+:)?Concepto(?=[\s/>])([^>]*)>/g)].slice(0, 40).map((m) => ({ d: ent((m[1].match(/\bDescripcion\s*=\s*"([^"]*)"/) || [])[1] || ''), k: (m[1].match(/ClaveProdServ\s*=\s*"(\d+)"/) || [])[1] || '' }));
  return { uuid: ((t && t.UUID) || '').toUpperCase(), f: (c.Fecha || '').slice(0, 10), total: parseFloat(c.Total) || 0, sub: parseFloat(c.SubTotal) || 0, iva: imp ? parseFloat(imp[imp.length - 1].match(/[\d.]+/)[0]) || 0 : 0, tipo: c.TipoDeComprobante || 'I', forma: c.FormaPago || '', metodo: c.MetodoPago || '', moneda: c.Moneda || 'MXN', fe: (c.Sello || '').trim().slice(-8),
    re: (e.Rfc || '').toUpperCase(), ne: e.Nombre || '', rr: (r.Rfc || '').toUpperCase(), nr: r.Nombre || '', uso: r.UsoCFDI || '', reg: r.RegimenFiscalReceptor || '', cp: r.DomicilioFiscalReceptor || '', con };
}
/* Qué compraste, según la propia factura (claves del SAT). */
function conceptoDeCFDI(x) {
  if (x.k && CONCEPTOS[x.k]) return x.k; // ya se había leído
  const K = (x.con || []).map((c) => c.k), T = mayus(`${x.ne} ${(x.con || []).map((c) => c.d).join(' ')}`), hay = (re) => K.some((k) => re.test(k));
  if (x.uso === 'D10' || hay(/^8612150[0-5]/)) return 'colegiatura';
  if (hay(/^42142900|^4214290[1-9]/)) return 'lentes';
  if (hay(/^85(10|11|12|13|14|15)/)) return 'medico';
  if (hay(/^84131(6|602)/) && /GASTOS MEDICOS|SALUD/.test(T)) return 'gmm';
  if (hay(/^151015(05|14|15)/)) return 'gasolina';
  if (hay(/^90101/)) return 'restaurante';
  if (hay(/^5(1|11|12)\d/) && !hay(/^52/)) return 'farmacia';
  if (hay(/^(8311|8111250|8316)/)) return 'telefono';
  if (hay(/^9011/) || hay(/^7811/)) return 'viaje';
  const t = tiendaDe(x.ne), p = PISTAS.find(([, re]) => re.test(T)); return t ? TIENDAS_F[t].k : p ? p[0] : 'otro';
}
/* ¿Salió bien? Lo que haría que el SAT no te la tome en cuenta. */
function revisarCFDI(x, F, sat) {
  const M = [], c = CONCEPTOS[conceptoDeCFDI(x)], G = new Set(((F && F.reg) || []).map((r) => regDe(r).g)), per = [...G].some((g) => ['personal', 'negocio', 'renta', 'plataformas'].includes(g));
  if (/cancel/i.test(sat || '')) M.push({ t: 'Está cancelada', d: 'La tienda la canceló. Pide que te hagan otra.', mal: 1 });
  if (/no encontrad/i.test(sat || '')) M.push({ t: 'El SAT no la encuentra', d: 'Las nuevas pueden tardar hasta 72 horas. Lo reviso otra vez solo.' });
  if (F && F.rfc && x.rr && x.rr !== F.rfc) M.push({ t: 'Salió con otro RFC', d: `Dice ${x.rr}. Pide que la cancelen y la hagan con el tuyo.`, mal: 1 });
  if (F && F.reg && x.reg && F.reg.length && !F.reg.includes(String(x.reg))) M.push({ t: 'Salió con otro régimen', d: `Dice ${regDe(x.reg).n}. Pide que la corrijan.`, mal: 1 });
  if (c.per && !c.sola && per && x.uso && x.uso !== c.per) M.push({ t: 'El uso no te sirve', d: `Dice «${USOS[x.uso] || x.uso}» y debe decir ${c.per}, «${USOS[c.per]}». Así no te la toman en la anual.`, mal: 1 });
  if (c.per && x.forma === '01') M.push({ t: 'Dice que pagaste en efectivo', d: 'Así no se deduce. Si pagaste con tarjeta, pide que la corrijan.', mal: 1 });
  else if (c.per && x.forma === '99') M.push({ t: 'Dice «forma de pago por definir»', d: 'Pide que ponga cómo pagaste o que te manden el complemento de pago.', mal: 1 });
  return M;
}
/* Cada factura con su compra: mismo total, hasta 60 días antes. */
function emparejarFacturas(fs, movs) {
  const de = {}, libre = new Set(movs.map((m) => m.id)), V = fs.filter((f) => f.estado === 'lista');
  for (const f of fs) if (f.mov && libre.has(f.mov)) { de[f.id] = f.mov; libre.delete(f.mov); }
  for (const f of [...V].sort((a, b) => String(a.f).localeCompare(String(b.f)))) {
    if (de[f.id] || !f.total || !f.f) continue;
    const n = mayus(`${f.comercio || ''}`).split(/[^A-ZÑ0-9]+/).filter((x) => x.length > 3), id = f.tienda;
    const C = movs.filter((m) => libre.has(m.id) && m.tipo !== 'deposito' && Math.abs((m.bruto || (m.msi && m.msi.total) || m.m) - f.total) < 0.02 && difDias(fecha(m.f), fecha(f.f)) >= -3 && difDias(fecha(m.f), fecha(f.f)) <= 60);
    const p = (m) => (id && tiendaDe(`${m.nombre} ${m.c}`) === id ? 80 : 0) + (n.some((x) => mayus(`${m.nombre} ${m.c}`).includes(x)) ? 80 : 0) - Math.abs(difDias(fecha(m.f), fecha(f.f)));
    const m = C.sort((a, b) => p(b) - p(a))[0]; if (m) { de[f.id] = m.id; libre.delete(m.id); }
  }
  return de;
}
/* El mensaje para el doctor, la escuela o el negocio que no tiene portal. */
const mensajeFactura = (x, F, v) => `Hola, ¿me ayudan con la factura${x.comercio ? ` de mi compra en ${x.comercio}` : ''}${x.f ? ` del ${fDiaLargo(x.f).replace(/^\S+ /, '')}` : ''} por ${fmtMX2.format(x.total || 0)}?\n\nRFC: ${F.rfc}\nNombre: ${F.nombre}\nCódigo postal: ${F.cp}\nRégimen: ${v.reg} ${regDe(v.reg).n}\nUso: ${v.uso} ${USOS[v.uso]}\nForma de pago: ${x.efectivo === true ? 'Efectivo (01)' : 'Tarjeta o transferencia'}${F.correo ? `\nCorreo: ${F.correo}` : ''}${Object.keys(x.campos || {}).length ? `\n\nDatos del ticket: ${Object.entries(x.campos).map(([k, w]) => `${(CAMPO[k] || [k])[0]} ${w}`).join(', ')}` : ''}\n\nGracias.`;
