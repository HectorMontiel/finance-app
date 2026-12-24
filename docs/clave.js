/* Mis Finanzas — la contraseña de los PDF del banco: dice cuál es, la acomoda y la prueba. Nada de esto sale del teléfono. */
'use strict';

/* Lo que cada banco explica en su correo o en su ayuda. Lo que diga el correo de la persona manda sobre esto. */
const CLAVE_BANCO = { bbva: 'rfc10', banamex: 'propia', spin: 'curp' };
const CLAVE_TIPO = {
  rfc10: ['Tu RFC sin homoclave', 'Son los primeros 10 caracteres. Escribe tu RFC completo o tu CURP y yo lo acomodo.', 'Tu RFC'],
  rfc: ['Tu RFC completo', 'Con homoclave: 13 caracteres.', 'Tu RFC'],
  curp: ['Tu CURP', 'Son 18 caracteres. Viene en tu INE.', 'Tu CURP'],
  nac: ['Tu fecha de nacimiento', 'Escríbela como dice tu banco, o escribe tu CURP y yo la acomodo.', 'Fecha o CURP'],
  cliente: ['Tu número de cliente', 'Es el que usas para entrar a tu banco por internet.', 'Número de cliente'],
  tarjeta: ['Los últimos números de tu tarjeta o cuenta', '', 'Últimos números'],
  cp: ['Tu código postal', 'El que tiene registrado tu banco.', 'Código postal'],
  propia: ['Una contraseña que tú creaste', 'No es tu RFC ni tu CURP.', 'La que tú creaste'],
};
const RE_RFC = /^[A-ZÑ&]{4}\d{6}([A-Z\d]{3})?$/, RE_CURP = /^[A-Z]{4}\d{6}[HMX][A-Z]{5}[A-Z\d]\d$/, RE_MORAL = /^[A-ZÑ&]{3}\d{6}[A-Z\d]{3}$/;
/* Escribes tu RFC o tu CURP como sea y salen las formas en que los bancos lo piden. */
function clavesDe(c) {
  const s = String(c || '').replace(/[\s\-–—.]/g, ''), U = s.toUpperCase(), out = [c, String(c || '').trim(), s, U, s.toLowerCase()];
  if (RE_RFC.test(U) || RE_CURP.test(U)) {
    const b = U.slice(0, 10), aa = b.slice(4, 6), mm = b.slice(6, 8), dd = b.slice(8), siglo = +aa > new Date().getFullYear() % 100 ? '19' : '20';
    out.push(b, b.toLowerCase(), dd + mm + siglo + aa, dd + mm + aa, aa + mm + dd, siglo + aa + mm + dd);
  } else if (RE_MORAL.test(U)) out.push(U.slice(0, 9), U.slice(0, 9).toLowerCase());
  return [...new Set(out.filter(Boolean))];
}
/* Si el archivo se subió a mano, su nombre suele decir de qué banco es. */
function bancoDeArchivo(n) {
  if (/^\d{20}_\d{6}/.test(n)) return 'bbva'; if (/^EstadodeCuenta/i.test(n)) return 'banamex';
  const t = sinAc(n || '').toLowerCase().replace(/[^a-z]/g, ''); return Object.keys(BANCOS_N).find((b) => b.length > 3 && t.includes(b)) || '';
}
/* Prueba todas en una sola apertura. Devuelve la que abre, o nada. */
async function claveQueAbre(buf, L) {
  if (!L.length || !libPdf) return null;
  let i = 0; const t = libPdf.getDocument({ data: new Uint8Array(buf.slice(0)), password: L[0], isEvalSupported: false, disableFontFace: true, verbosity: 0 });
  return new Promise((si) => { t.onPassword = (usar) => { if (++i < L.length) usar(L[i]); else { si(null); t.destroy().catch(() => {}); } }; t.promise.then(() => { si(L[i]); t.destroy().catch(() => {}); }, () => si(null)); });
}
/* Los archivos cerrados, por banco, con lo que se sabe de su contraseña. */
function porBanco(P) {
  const G = {};
  for (const f of P) {
    const b = f.banco || bancoDeArchivo(f.name || ''), p = f.pista || null, t = (p && p.t && p.t !== 'otra' ? p.t : '') || (p && p.t === 'otra' ? '' : CLAVE_BANCO[b]) || '', k = b + '|' + t + '|' + (t ? '' : (p && p.txt) || '');
    (G[k] = G[k] || { b, t, txt: p && p.txt, n: 0 }).n++;
  }
  return Object.values(G).sort((x, y) => y.n - x.n);
}
const nomBanco = (b) => BANCOS_N[b] || (b ? cap(b) : '');
function porQueNo(c, g) {
  const U = String(c).replace(/[\s-]/g, '').toUpperCase(), n = nomBanco(g.b) || 'Tu banco', dato = RE_RFC.test(U) || RE_CURP.test(U);
  if (g.t === 'propia' && dato) return `${n} no usa tu RFC ni tu CURP. Es una contraseña que tú creaste.`;
  if ((g.t === 'rfc10' || g.t === 'rfc') && !dato) return 'Eso no parece un RFC. Son 4 letras y 6 números, y luego la homoclave.';
  if (g.t === 'rfc10' || g.t === 'rfc') return 'Con ese RFC no abre. Revisa que sea el que tiene tu banco.';
  if (g.t === 'curp') return RE_CURP.test(U) ? 'Con esa CURP no abre. Revísala letra por letra.' : 'Eso no parece una CURP. Son 18 caracteres.';
  return 'Esa no abre. Toca el ojo para revisar lo que escribiste.';
}
const ojoClave = (id, extra = '', v = '') => `<div class="con-ojo"><input id="${id}" type="password" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" ${extra} value="${esc(v)}"><button type="button" data-acc="verClave" data-de="${id}" aria-label="Mostrar lo que escribo" aria-pressed="false">${ic('i-ojo')}</button></div>`;
function hojaClavePdf(c, abri) {
  if (abri) c = ''; // abrió alguno: lo escrito servía; lo que falta es de otra contraseña
  const P = E.est.pide, G = porBanco(P), g = G[0], solo = G.length === 1, n = nomBanco(g.b), T = CLAVE_TIPO[g.t];
  const cuantos = (x) => (x === 1 ? '1 archivo' : `${x} archivos`);
  const dice = (x) => { const z = CLAVE_TIPO[x.t]; return `<div class="clave-es"><small>${esc(nomBanco(x.b) || 'Tu banco')} · ${cuantos(x.n)}</small><b>${z ? z[0] : x.txt ? 'Esto dice su correo' : 'No me dice cuál usa'}</b>${z ? `<p>${x.t === 'propia' && x.b === 'banamex' ? 'La pusiste en BancaNet o en la sucursal. No es tu RFC ni tu CURP.' : z[1]}</p>` : x.txt ? '' : '<p>Prueba con tu RFC o tu CURP: yo intento sus variantes. Si no, es una que tú creaste.</p>'}${x.txt ? `<q>${esc(x.txt)}</q>` : ''}</div>`; };
  const banamex = G.some((x) => x.b === 'banamex' && x.t === 'propia');
  abrirHoja(`${cabHoja(solo && n ? `Contraseña de ${esc(n)}` : 'Tu PDF tiene contraseña')}
    ${abri ? `<p class="clave-ok">${ic('i-check')}Abrí ${cuantos(abri)}. ${P.length === 1 ? 'Falta este' : `Faltan ${P.length}`}.</p>` : ''}
    ${G.map(dice).join('')}
    <label class="campo"><span>${solo && T ? T[2] : 'Contraseña del PDF'}</span>${ojoClave('esClave', 'enterkeyhint="go"', c || '')}</label><p class="sube peq" role="alert" ${c ? '' : 'hidden'}>${c ? esc(solo ? porQueNo(c, g) : 'Esa no abre los que faltan. Toca el ojo para revisarla.') : ''}</p>
    <button class="btn primario ancho" data-acc="esAbrir">Abrir</button><button class="btn ancho liso" data-acc="esSinClave">Seguir sin ${P.length === 1 ? 'este' : 'estos'}</button>
    ${banamex ? '<details class="tarjeta plana lisa como-ec"><summary>¿No recuerdas la de Banamex?</summary><ol><li>En la app Banamex elige tu tarjeta o cuenta y toca <b>Estado de cuenta</b>.</li><li>Elige el mes, toca <b>Descargar</b> y confirma con tu NetKey.</li><li>Guárdalo en Archivos y súbelo aquí. Ése no usa esta contraseña.</li></ol><p>También puedes crear otra en BancaNet: Configuración, Notificaciones. Sólo abre los que lleguen después.</p></details>' : ''}
    <p class="texto-3 peq">Se usa aquí para abrirlo. No se guarda ni se envía.</p>`);
  const i = $('#esClave'); i.addEventListener('keydown', (e) => { if (e.key === 'Enter') ACC.esAbrir(); }); setTimeout(() => i.isConnected && i.focus(), 250);
}
const ACC_CLAVE = {
  verClave: (d, b) => { const i = $('#' + d.de), ver = i.type === 'password', p = i.selectionStart; i.type = ver ? 'text' : 'password'; b.innerHTML = ic(ver ? 'i-ojo-no' : 'i-ojo'); b.setAttribute('aria-pressed', ver); b.setAttribute('aria-label', ver ? 'Ocultar lo que escribo' : 'Mostrar lo que escribo'); i.focus(); try { i.setSelectionRange(p, p); } catch (e) { /* algunos teclados no dejan */ } },
};
