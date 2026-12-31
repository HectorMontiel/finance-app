/* Llena el formulario de facturacion que este abierto con los datos del ticket y los fiscales. No envia nada ni toca captchas.
   Lo usan el robot del servidor (robot.py), la app de Android y el boton para computadora: docs/ y android/ llevan una copia identica (tests/robot.test.js).
   D.respeta: no vuelve a escribir donde ya escribio ni donde la persona ya puso algo.
   D: { campos:{...}, total, fecha:'AAAA-MM-DD', hora, rfc, nombre, cp, correo, reg, uso }   mapa: { selector: dato } para las paginas conocidas. */
function llenarFactura(D, mapa) {
  const sin = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().replace(/[_\-:.*#]+/g, ' ').replace(/\s+/g, ' ').trim();
  const c = D.campos || {}, puestos = [], faltan = [], otros = [];
  const partes = String(D.nombre || '').trim().split(/\s+/), n = partes.length, moral = String(D.rfc || '').length === 12;
  const V = { ...c, rfc: D.rfc, nombre: D.nombre, cp: D.cp, correo: D.correo, total: D.total, hora: D.hora, fecha: D.fecha, reg: D.reg, uso: D.uso,
    nombres: moral || n < 3 ? D.nombre : partes.slice(0, n - 2).join(' '), paterno: moral || n < 3 ? '' : partes[n - 2], materno: moral || n < 3 ? '' : partes[n - 1] };
  const folios = ['folioF', 'ticket', 'folio', 'orden', 'barras', 'tc'].filter((k) => c[k]);
  const REGLAS = [
    ['', /captcha|codigo de seguridad|contrasena|password|usuario|login|buscar en|telefono|celular|calle|colonia|numero (ext|int)|curp|no llenar|honeypot|\btrap\b|leave (this|blank)/],
    ['correo', /correo|e ?mail/], ['rfc', /\brfc|\btax ?(id|key)/], ['cp', /codigo ?postal|postal ?code|\bc ?p\b|\bzip\b/], ['reg', /regimen|\bregime/], ['uso', /uso.{0,12}cfdi|\bcfdi\b/],
    ['materno', /materno|segundo apellido/], ['paterno', /paterno|apellido/], ['nombre', /razon|nombre|\bname\b/],
    ['fecha', /fecha|\bdate\b/], ['hora', /\bhora\b/], ['total', /total|monto|importe|amount/],
    ['web', /web ?id/], ['reserva', /\bpnr\b|reserv/], ['asiento', /asiento/], ['barras', /barras|barcode/], ['estacion', /estacion|permiso/], ['cajero', /cajero|operador/], ['caja', /\bcaja\b|terminal/],
    ['tr', /transaccion|\btr\b|numero de operacion/], ['orden', /\borden\b|pedido/], ['folioF', /(codigo|folio|clave|referencia).{0,12}(factur|transac)|\bitu\b|\btoken\b|referencia/], ['idV', /id (de )?venta/], ['folioV', /folio (de )?venta/],
    ['tc', /\btc\b/], ['ticket', /ticket|\bnota\b|\bcheque\b|\brecibo\b|comprobante/], ['folio', /folio/], ['tienda', /tienda|sucursal|restaurante|store|unidad|punto de venta/],
  ];
  const hondo = (sel, d) => { const L = [...d.querySelectorAll(sel)]; if (L.length < 400) for (const x of d.querySelectorAll('*')) if (x.shadowRoot) L.push(...hondo(sel, x.shadowRoot)); return L; }; // tambien dentro de los componentes
  const visible = (e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden'; };
  const tapada = (e) => e.tagName === 'SELECT' && !!e.parentElement && /select-wrapper/.test(e.parentElement.className) && visible(e.parentElement); // Materialize esconde la lista y pinta otra encima
  const rotulo = (e) => { const c = tapada(e) && e.closest('.input-field'), l = c && c.querySelector('label'); return l ? l.innerText : ''; };
  const propio = (e) => sin([rotulo(e), (e.labels && e.labels[0] && e.labels[0].innerText) || '', e.getAttribute('aria-label'), e.placeholder, e.getAttribute('formcontrolname'), e.name, e.id].join(' '));
  const cerca = (e) => { // el letrero suelto de al lado o de arriba
    for (let x = e, i = 0; x && i < 4; i++, x = x.parentElement) { let a = x.previousElementSibling; while (a && !a.innerText) a = a.previousElementSibling; if (a && a.innerText && a.innerText.trim().length < 60 && !a.querySelector('input,select')) return sin(a.innerText); }
    // o la pregunta de una pantalla con una sola casilla: "Escriba su numero de ticket"
    for (let x = e.parentElement, i = 0; x && i < 9 && x.querySelectorAll('input:not([type=hidden]),select,textarea').length === 1; i++, x = x.parentElement) { const t = sin(x.innerText); if (t && t.length < 90) return t; if (t) break; }
    return '';
  };
  const porOpciones = (e) => { // una lista se reconoce por lo que ofrece, diga lo que diga su letrero
    if (e.tagName !== 'SELECT') return null; const t = sin([...e.options].slice(0, 60).map((o) => o.text).join(' ')); return /sueldos y salarios|personas morales/.test(t) ? 'reg' : /gastos en general|sin efectos fiscales/.test(t) ? 'uso' : null; };
  const cual = (t) => { if (/\br ?f ?c\b|federal de contrib/.test(t) && !/captcha|password|contrasena|emisor|no llenar/.test(t)) return 'rfc'; const r = REGLAS.find(([, re]) => re.test(t)); return r ? r[0] : null; };
  const fijar = (e, v) => {
    const p = e.tagName === 'SELECT' ? HTMLSelectElement : e.tagName === 'TEXTAREA' ? HTMLTextAreaElement : HTMLInputElement;
    e.focus && e.focus({ preventScroll: !!D.respeta }); Object.getOwnPropertyDescriptor(p.prototype, 'value').set.call(e, v);
    for (const t of ['input', 'keyup', 'change', 'blur']) e.dispatchEvent(new Event(t, { bubbles: true }));
  };
  const fechaPara = (e) => {
    const [a, m, d] = String(D.fecha || '').split('-'); if (!d) return ''; if (e.type === 'date') return D.fecha;
    const p = `${e.placeholder || ''} ${e.getAttribute('data-date-format') || ''} ${e.getAttribute('data-format') || ''}`.toLowerCase();
    return /mm.dd.yy|mm.dd.aa/.test(p) ? `${m}/${d}/${a}` : /(yyyy|aaaa).mm.dd/.test(p) ? `${a}-${m}-${d}` : /dd-mm/.test(p) ? `${d}-${m}-${a}` : `${d}/${m}/${a}`;
  };
  const opcion = (e, k) => {
    const v = String(V[k] || ''), O = [...e.options].filter((o) => o.value !== '' && !o.disabled);
    const T = { reg: { 601: /general de ley/, 605: /sueldos/, 606: /arrendamiento/, 612: /empresariales y prof/, 616: /sin obligaciones/, 621: /incorporacion/, 625: /plataformas/, 626: /confianza/ }, uso: { G01: /adquisicion/, G03: /gastos en general/, I04: /computo/, D01: /honorarios medicos/, D07: /primas/, D10: /colegiaturas/, S01: /sin efectos/ } }[k] || {};
    return O.find((o) => o.value === v || new RegExp(`(^|\\W)${v}(\\W|$)`).test(o.text)) || (T[v] && O.find((o) => T[v].test(sin(o.text)))) || null;
  };
  const sucursal = (e, k) => { // la lista de tiendas: por su numero o por el nombre del comercio; solo si no hay duda
    const O = [...e.options].filter((o) => o.value !== '' && !o.disabled && !/seleccion|elige|elija/i.test(o.text)); if (O.length === 1) return O[0];
    const v = sin(V[k]).replace(/^0+/, ''), P = sin(D.comercio).split(' ').filter((x) => x.length > 3);
    const N = v ? O.filter((o) => sin(o.text + ' ' + o.value).split(/[^a-z0-9]+/).some((x) => x.replace(/^[e0]+/, '') === v.replace(/^[e0]+/, ''))) : []; if (N.length === 1) return N[0];
    const C = P.length ? O.filter((o) => P.every((x) => sin(o.text).includes(x))) : []; return C.length === 1 ? C[0] : null;
  };
  const antes = document.activeElement;
  const YA = window.__mfYa || (window.__mfYa = new WeakSet());
  const deMapa = new Map(); for (const [s, k] of Object.entries(mapa || {})) { const e = document.querySelector(s); if (e) deMapa.set(e, k); }
  for (const e of hondo('input,select,textarea', document)) {
    if (e.disabled || ['hidden', 'password', 'checkbox', 'radio', 'button', 'submit', 'image', 'file', 'reset'].includes(e.type)) continue;
    const m = deMapa.get(e); if (!m && !visible(e) && !tapada(e)) continue;
    let k = m || porOpciones(e) || cual(propio(e)); if (k == null) k = cual(cerca(e)); if (k == null && e.type === 'date') k = 'fecha';
    if (e.type === 'search' && !['rfc', 'ticket', 'folio', 'folioF', 'barras'].includes(k)) continue;
    if (!k) { if (!e.value && k == null) otros.push((propio(e) + ' / ' + cerca(e)).slice(0, 120)); continue; }
    if (k === 'nombre' && !m && /apellido/.test(sin(document.body.innerText)) && [...document.querySelectorAll('input')].some((x) => x !== e && visible(x) && cual(propio(x)) === 'paterno')) k = 'nombres';
    if (D.ver) { puestos.push(k); continue; } // solo mirar: reconoce sin escribir nada
    if (D.respeta && (YA.has(e) || (e.tagName !== 'SELECT' && e.value))) { YA.add(e); puestos.push(k); continue; }
    if (e.tagName === 'SELECT') {
      const o = ['reg', 'uso'].includes(k) ? opcion(e, k) : ['tienda', 'estacion'].includes(k) ? sucursal(e, k) : null;
      if (o) { YA.add(e); if (e.value !== o.value) fijar(e, o.value); puestos.push(k); } else if (['reg', 'uso', 'tienda', 'estacion'].includes(k) && !(e.value && e.selectedIndex > 0)) faltan.push(k);
      continue;
    }
    let v = k === 'fecha' ? fechaPara(e) : V[k];
    if (!v && ['ticket', 'folio', 'folioF', 'orden', 'barras'].includes(k) && folios.length === 1) v = c[folios[0]]; // el ticket solo trae un numero
    if (!v) { if (!e.value && !['materno', 'hora'].includes(k)) faltan.push(k); continue; }
    v = String(v); if (e.type === 'number') v = v.replace(/[^\d.]/g, ''); if (e.maxLength > 0 && v.length > e.maxLength) { faltan.push(k); continue; }
    YA.add(e); if (e.value.trim() !== v) { const solo = e.readOnly; if (solo) e.readOnly = false; fijar(e, v); if (solo) e.readOnly = true; }
    puestos.push(k);
  }
  if (D.respeta && antes && antes !== document.body && antes !== document.activeElement) antes.focus({ preventScroll: true }); // no le quita su casilla a quien esta escribiendo
  else if (D.respeta && antes === document.body && document.activeElement !== antes) document.activeElement.blur(); // y no abre el teclado
  const listo = [...document.querySelectorAll('[name=g-recaptcha-response],[name=h-captcha-response],[name=cf-turnstile-response]')].some((e) => e.value);
  const captcha = !listo && [...document.querySelectorAll('iframe[src*="recaptcha"][src*="anchor"],iframe[src*="hcaptcha"],iframe[src*="challenges.cloudflare"],.g-recaptcha,[id*="aptcha" i],[name*="aptcha" i],img[src*="aptcha" i]')].some((e) => visible(e) && !/size=invisible/.test(e.src || '') && !e.closest('.grecaptcha-badge'));
  return { puestos: [...new Set(puestos)], faltan: [...new Set(faltan)], otros, captcha };
}
