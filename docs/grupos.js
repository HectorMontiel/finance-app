/* Mis Finanzas — gastos compartidos (pareja, casa, viaje). Se carga antes que app.js.
   Los demás sólo ven lo que tú pones en el grupo, nunca tus movimientos. */
'use strict';

async function cargarGrupos() {
  const [g, m, x] = await Promise.all([
    sb.from('grupos').select('id,nombre,codigo,creado').order('creado'),
    sb.from('grupo_miembros').select('id,grupo_id,user_id,nombre'),
    sb.from('grupo_gastos').select('id,grupo_id,tipo,pagado_por,autor,f,monto,concepto,partes,mov_id,creado').order('f', { ascending: false }).order('creado', { ascending: false }).limit(1000),
  ]);
  if (g.error || m.error || x.error) throw new Error('No se pudieron cargar los grupos.');
  E.grupos = (g.data || []).map((y) => ({ ...y, miembros: m.data.filter((z) => z.grupo_id === y.id), gastos: x.data.filter((z) => z.grupo_id === y.id).map((z) => ({ ...z, monto: Number(z.monto) })) }));
}
const refrescarGrupos = async () => { await cargarGrupos(); if (['inicio', 'plan', 'grupos'].includes(E.vista) && $('#hoja').hidden) repintar(); };
const yoEn = (g) => g.miembros.find((m) => m.user_id === E.usuario.id) || g.miembros[0];
const quienPago = (g, x) => (x.pagado_por === yoEn(g).id ? 'pagaste tú' : `pagó ${esc(nomEn(g, x.pagado_por))}`);
const nomEn = (g, id) => { const m = g.miembros.find((x) => x.id === id); return !m ? 'Alguien' : m.id === yoEn(g).id ? 'Tú' : m.nombre; };

/* Saldo de cada quien: lo que pagó menos lo que le toca. En centavos para que cuadre exacto. */
function saldosDe(g) {
  const S = Object.fromEntries(g.miembros.map((m) => [m.id, 0]));
  for (const x of g.gastos) {
    S[x.pagado_por] += Math.round(x.monto * 100);
    for (const [id, v] of Object.entries(x.partes)) S[id] -= Math.round(v * 100);
  }
  return S;
}
/* El menor número razonable de pagos para quedar a mano: quien más debe le paga a quien más le deben. */
function cuentasDe(g) {
  const S = Object.entries(saldosDe(g)).map(([id, v]) => ({ id, v })), out = [];
  for (let i = 0; i < 40; i++) {
    S.sort((a, b) => a.v - b.v);
    const debe = S[0], cobra = S[S.length - 1];
    if (!debe || debe.v > -2 || cobra.v < 2) break;
    const v = Math.min(-debe.v, cobra.v);
    out.push({ de: debe.id, a: cobra.id, monto: v / 100 });
    debe.v += v; cobra.v -= v;
  }
  return out;
}
const miSaldo = (g) => saldosDe(g)[yoEn(g).id] / 100;
function repartirIgual(monto, ids) {
  const c = Math.round(monto * 100), base = Math.floor(c / ids.length), sobra = c - base * ids.length;
  return Object.fromEntries(ids.map((id, i) => [id, (base + (i < sobra ? 1 : 0)) / 100]));
}
const saldoTxt = (v) => (Math.abs(v) < 0.02 ? 'Están a mano' : v > 0 ? `Te deben ${fmt2(v)}` : `Debes ${fmt2(-v)}`);

function filaGrupo(g) {
  const v = miSaldo(g);
  return `<button class="fila" data-acc="verGrupo" data-id="${esc(g.id)}"><span class="cat-ic" style="--c:var(--dato)">${ic('i-grupo')}</span>
    <span class="cuerpo"><span class="t1">${esc(g.nombre)}</span><span class="t2">${esc(g.miembros.map((m) => nomEn(g, m.id)).join(', '))}</span></span>
    <span class="monto num ${v > 0.02 ? 'entra' : ''}" style="font-size:14px">${saldoTxt(v)}</span></button>`;
}
function seccionGrupos() {
  const G = E.grupos || [];
  return `<div class="seccion"><h2>Gastos compartidos</h2><button class="enlace" data-acc="nuevoGrupo">Nuevo grupo</button></div>
    ${G.length ? `<div class="tarjeta plana">${G.map(filaGrupo).join('')}</div>` : `<button class="llamado" style="margin:0" data-acc="nuevoGrupo"><span class="ic">${ic('i-grupo')}</span><span><b>Divide con tu pareja, casa o viaje</b><span>Los demás no necesitan tener la app</span></span>${ic('i-der')}</button>`}`;
}

/* ── Pantalla de un grupo ───────────────────────────────────────────────── */
function vistaGrupos() {
  const g = (E.grupos || []).find((x) => x.id === E.gId);
  const volver = `<button class="icono-btn" data-ir="plan" aria-label="Regresar a Plan">${ic('i-izq')}</button>`;
  if (!g) return `<header class="encabezado con-volver">${volver}<div><h1>Compartidos</h1></div></header>${seccionGrupos()}`;
  const yo = yoEn(g), v = miSaldo(g), C = cuentasDe(g);
  return `<header class="encabezado con-volver">${volver}<div><h1>${esc(g.nombre)}</h1><div class="sub">${g.miembros.length} personas</div></div>
      <button class="icono-btn" data-acc="opcionesGrupo" aria-label="Personas y opciones">${ic('i-ajustes')}</button></header>
    <section class="tarjeta heroe"><div class="etiqueta">${Math.abs(v) < 0.02 ? 'Tu saldo' : v > 0 ? 'Te deben' : 'Debes'}</div><div class="cifra num" data-cuenta>${Math.abs(v) < 0.02 ? 'A mano' : fmt2(Math.abs(v))}</div>
      <div class="detalle">El grupo ha gastado ${fmt(g.gastos.filter((x) => x.tipo === 'gasto').reduce((a, x) => a + x.monto, 0))}</div></section>
    <div class="dos" style="margin-top:12px"><button class="btn primario" data-acc="gastoGrupo">${ic('i-mas')}Agregar gasto</button><button class="btn" data-acc="invitarGrupo">${ic('i-sube')}Invitar</button></div>
    ${C.length ? `<div class="seccion"><h2>Para quedar a mano</h2></div><div class="tarjeta plana">${C.map((c) => `<div class="fila"><span class="cuerpo"><span class="t1">${esc(nomEn(g, c.de))} → ${esc(nomEn(g, c.a))}</span><span class="t2 num">${fmt2(c.monto)}</span></span>
      <button class="btn chico" data-acc="saldarGrupo" data-de="${c.de}" data-a="${c.a}" data-m="${c.monto}">Ya se pagó</button></div>`).join('')}</div>` : ''}
    <div class="seccion"><h2>Movimientos</h2></div>
    <div class="tarjeta plana">${g.gastos.map((x) => { const mia = Number(x.partes[yo.id] || 0); return `<button class="fila" data-acc="verGastoGrupo" data-id="${esc(x.id)}"><span class="cat-ic" style="--c:${x.tipo === 'pago' ? 'var(--bien)' : 'var(--dato)'}">${ic(x.tipo === 'pago' ? 'i-check' : 'i-cartera')}</span>
      <span class="cuerpo"><span class="t1">${x.tipo === 'pago' ? `${esc(nomEn(g, x.pagado_por))} → ${esc(nomEn(g, Object.keys(x.partes)[0]))}` : esc(x.concepto)}</span><span class="t2">${esc(cap(fDia(x.f)))} · ${x.tipo === 'pago' ? 'quedó pagado' : quienPago(g, x)}</span></span>
      <span class="monto num">${fmt2(x.monto)}${x.tipo === 'gasto' ? `<small>tu parte ${fmt2(mia)}</small>` : ''}</span></button>`; }).join('') || vacio('i-cartera', 'Aún no hay gastos', 'Agrega el primero o divide uno desde tus movimientos')}</div>`;
}

const miNombre = () => String((E.usuario.user_metadata && (E.usuario.user_metadata.full_name || E.usuario.user_metadata.name)) || (E.perfil && E.perfil.nombre) || '').trim().split(/\s+/)[0] || '';
function hojaGrupoNuevo(mov) {
  E.gMov = mov || null;
  abrirHoja(`${cabHoja('Nuevo grupo')}
    <label class="campo"><span>Nombre del grupo</span><input id="gN" placeholder="Ej. Casa, Viaje a la playa" maxlength="40" autocomplete="off"></label>
    <label class="campo"><span>Tu nombre</span><input id="gY" value="${esc(miNombre())}" maxlength="24" autocomplete="off"></label>
    <label class="campo"><span>¿Con quién? Separa con comas</span><input id="gO" placeholder="Ej. Dani, Luis" autocomplete="off"><div class="ayuda">No necesitan la app. Si después quieren entrar, los invitas con un enlace y toman su lugar.</div></label>
    <button class="btn primario ancho" data-acc="crearGrupo">Crear grupo</button>
    <button class="btn ancho" style="margin-top:8px" data-acc="tengoInvitacion">Tengo una invitación</button>`);
}
/* mov: un movimiento tuyo que se divide; si no, un gasto suelto. */
function hojaGastoGrupo(g, mov) {
  E.gg = { g: g.id, mov: mov ? mov.id : null, por: yoEn(g).id, con: g.miembros.filter((m) => m.nombre !== 'Ya no está').map((m) => m.id) };
  abrirHoja(`${cabHoja(mov ? 'Dividir gasto' : 'Agregar gasto')}
    ${mov && E.grupos.length > 1 ? `<div class="chips" style="margin:0 0 12px;padding:0;flex-wrap:wrap">${E.grupos.map((x) => `<button class="chip ${x.id === g.id ? 'on' : ''}" data-acc="dividirEn" data-g="${x.id}" data-id="${esc(mov.id)}">${esc(x.nombre)}</button>`).join('')}</div>` : ''}
    <label class="campo"><span>¿En qué?</span><input id="ggC" value="${mov ? esc(mov.nombre) : ''}" placeholder="Ej. súper, luz, cena" maxlength="60" autocomplete="off"></label>
    <div class="dos"><label class="campo"><span>Total</span><input id="ggM" inputmode="decimal" value="${mov ? mov.bruto.toFixed(2) : ''}" placeholder="$0" ${mov ? 'readonly' : ''} autocomplete="off"></label>
      <label class="campo"><span>Fecha</span><input id="ggF" type="date" value="${mov ? mov.f : iso(hoy())}" ${mov ? 'readonly' : ''}></label></div>
    ${mov ? '' : `<h4>¿Quién pagó?</h4><div class="chips" style="flex-wrap:wrap;margin:0;padding:0">${g.miembros.map((m) => `<button class="chip ${m.id === E.gg.por ? 'on' : ''}" data-acc="ggPor" data-id="${m.id}">${esc(nomEn(g, m.id))}</button>`).join('')}</div>`}
    <h4>¿Entre quiénes?</h4>
    <div id="ggPartes">${g.miembros.map((m) => `<div class="parte"><button class="chip ${E.gg.con.includes(m.id) ? 'on' : ''}" data-acc="ggCon" data-id="${m.id}">${esc(nomEn(g, m.id))}</button><input data-parte="${m.id}" inputmode="decimal" placeholder="$0" aria-label="Parte de ${esc(nomEn(g, m.id))}" autocomplete="off"></div>`).join('')}</div>
    <p class="texto-3 peq" style="margin:8px 2px 16px">Se divide parejo. Si alguien pone otra cantidad, escríbela.${mov ? ' En tus gastos contará sólo tu parte.' : ''}</p>
    <button class="btn primario ancho" data-acc="guardarGastoGrupo">Guardar</button>`);
  pintarPartes();
}
/* Lo escrito a mano se respeta; el resto se reparte parejo. */
function pintarPartes() {
  const total = numero($('#ggM').value), I = [...document.querySelectorAll('[data-parte]')];
  const fijas = I.filter((i) => i.dataset.fija && E.gg.con.includes(i.dataset.parte)), libres = E.gg.con.filter((id) => !fijas.some((i) => i.dataset.parte === id));
  const resto = Math.max(0, redondo(total - fijas.reduce((a, i) => a + numero(i.value), 0)));
  const P = libres.length ? repartirIgual(resto, libres) : {};
  for (const i of I) {
    const id = i.dataset.parte, dentro = E.gg.con.includes(id);
    i.disabled = !dentro;
    if (!dentro) { i.value = ''; delete i.dataset.fija; } else if (!i.dataset.fija) i.value = total ? P[id].toFixed(2) : '';
  }
}
function hojaDividir(id) {
  const m = E.movs.find((x) => x.id === id);
  if (!m) return;
  if (!(E.grupos || []).length) { hojaGrupoNuevo(m.id); return; }
  hojaGastoGrupo(E.grupos.find((g) => g.id === E.gId) || E.grupos[0], m);
}
async function rpcGrupo(fn, args, ok) {
  const { data, error } = await sb.rpc(fn, args);
  if (error) { avisar(/network|fetch/i.test(error.message) ? 'Sin conexión. Intenta otra vez.' : error.message); return null; }
  try { await cargarGrupos(); } catch { /* se ve al volver a abrir */ }
  if (ok) avisar(ok);
  return data ?? true;
}
async function hojaUnirse(cod) {
  const { data } = await sb.rpc('grupo_ver', { cod });
  guardar('mf_invita', null);
  if (!data) { avisar('Esa invitación ya no existe'); return; }
  if (data.dentro) { avisar(`Ya estás en ${data.nombre}`); return; }
  abrirHoja(`${cabHoja(`Unirte a ${data.nombre}`)}
    ${data.libres.length ? `<p class="texto-2" style="margin-top:0">¿Quién eres?</p><div class="tarjeta plana" style="background:var(--sup-2);box-shadow:none">${data.libres.map((l) => `<button class="fila" data-acc="unirse" data-cod="${esc(cod)}" data-lugar="${esc(l.id)}"><span class="cat-ic" style="--c:var(--dato)">${ic('i-grupo')}</span><span class="cuerpo"><span class="t1">Soy ${esc(l.nombre)}</span></span>${ic('i-der')}</button>`).join('')}</div><h4>No estoy en la lista</h4>` : ''}
    <label class="campo"><span>Tu nombre</span><input id="gY" value="${esc(miNombre())}" maxlength="24" autocomplete="off"></label>
    <button class="btn primario ancho" data-acc="unirse" data-cod="${esc(cod)}">Unirme</button>
    <p class="texto-3 peq">El grupo ve sólo los gastos que alguien agregue aquí. Tus movimientos siguen siendo privados.</p>`);
}

const grupoActual = () => E.grupos.find((x) => x.id === E.gId);
const ACC_GRUPOS = {
  verGrupo: (d) => { E.gId = d.id; ir('grupos'); refrescarGrupos().catch(() => {}); },
  nuevoGrupo: () => hojaGrupoNuevo(),
  crearGrupo: async (d, b) => {
    const nombre = $('#gN').value.trim(), yo = $('#gY').value.trim(), otros = $('#gO').value.split(',').map((x) => x.trim().slice(0, 24)).filter(Boolean);
    if (!nombre || !yo) { avisar('Falta el nombre'); return; }
    b.disabled = true; const mov = E.gMov;
    const id = await rpcGrupo('grupo_crear', { nombre, yo, otros }, 'Grupo creado');
    b.disabled = false;
    if (!id) return;
    E.gId = id; cerrarHojaSinGuardar();
    if (mov) hojaDividir(mov); else ir('grupos');
  },
  dividir: (d) => hojaDividir(d.id),
  dividirEn: (d) => { E.gId = d.g; hojaGastoGrupo(grupoActual(), E.movs.find((x) => x.id === d.id)); },
  gastoGrupo: () => hojaGastoGrupo(grupoActual()),
  ggPor: (d, b) => { E.gg.por = d.id; b.parentElement.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); },
  ggCon: (d, b) => { const s = new Set(E.gg.con); if (s.has(d.id)) { if (s.size === 1) return; s.delete(d.id); } else s.add(d.id); E.gg.con = [...s]; b.classList.toggle('on', s.has(d.id)); pintarPartes(); },
  guardarGastoGrupo: async (d, b) => {
    const monto = redondo(numero($('#ggM').value)), concepto = $('#ggC').value.trim(), { g, mov, por } = E.gg;
    if (!(monto > 0) || !concepto) { avisar('Falta el monto o en qué fue'); return; }
    const partes = {}; document.querySelectorAll('[data-parte]').forEach((i) => { const v = redondo(numero(i.value)); if (!i.disabled && v > 0) partes[i.dataset.parte] = v; });
    const dif = redondo(monto - Object.values(partes).reduce((a, v) => a + v, 0));
    if (Math.abs(dif) > 0.009) { avisar(dif > 0 ? `Faltan ${fmt2(dif)} por repartir` : `Las partes se pasan por ${fmt2(-dif)}`); return; }
    b.disabled = true;
    const id = await rpcGrupo('grupo_anotar', { grupo: g, tipo: 'gasto', pagador: por, f: $('#ggF').value || iso(hoy()), monto, concepto, partes, mov }, 'Guardado');
    b.disabled = false;
    if (!id) return;
    if (mov) { const yo = yoEn(E.grupos.find((x) => x.id === g)).id; E.aj.cambios[mov] = { ...(E.aj.cambios[mov] || {}), parte: partes[yo] || 0 }; guardarAjustes(); preparar(); }
    E.gId = g; cerrarHojaSinGuardar(); if (mov) repintar(); else ir('grupos', E.vista === 'grupos');
  },
  saldarGrupo: async (d) => {
    const g = grupoActual(); if (!confirm(`¿${nomEn(g, d.de)} ya le pagó ${fmt2(+d.m)} a ${nomEn(g, d.a)}?`)) return;
    if (await rpcGrupo('grupo_anotar', { grupo: g.id, tipo: 'pago', pagador: d.de, f: iso(hoy()), monto: +d.m, concepto: 'Pago', partes: { [d.a]: +d.m }, mov: null }, 'Anotado')) repintar();
  },
  verGastoGrupo: (d) => {
    const g = grupoActual(), x = g.gastos.find((y) => y.id === d.id);
    abrirHoja(`${cabHoja(x.tipo === 'pago' ? 'Pago' : x.concepto)}<div class="grande"><div class="m num">${fmt2(x.monto)}</div><div class="d">${esc(cap(fDiaLargo(x.f)))} · ${quienPago(g, x)}</div></div>
      <div class="datos">${Object.entries(x.partes).map(([id, v]) => `<div><span>${esc(nomEn(g, id))}</span><b class="num">${fmt2(Number(v))}</b></div>`).join('')}</div>
      <button class="btn ancho peligro" style="margin-top:16px" data-acc="borrarGastoGrupo" data-id="${esc(x.id)}">${ic('i-papelera')}Borrar para todos</button>`);
  },
  borrarGastoGrupo: async (d) => {
    if (!confirm('Se borra para todo el grupo. ¿Continuar?')) return;
    const x = grupoActual().gastos.find((y) => y.id === d.id);
    if (!await rpcGrupo('grupo_quitar', { gasto: d.id }, 'Borrado')) return;
    if (x.mov_id && x.autor === E.usuario.id && E.aj.cambios[x.mov_id]) { delete E.aj.cambios[x.mov_id].parte; if (!Object.keys(E.aj.cambios[x.mov_id]).length) delete E.aj.cambios[x.mov_id]; guardarAjustes(); preparar(); }
    cerrarHojaSinGuardar(); repintar();
  },
  invitarGrupo: async () => {
    const g = grupoActual(), url = `${URL_APP}?g=${g.codigo}`;
    try { await navigator.share({ title: g.nombre, text: `Únete a «${g.nombre}» para dividir gastos:`, url }); }
    catch (e) { if (e && e.name === 'AbortError') return; try { await navigator.clipboard.writeText(url); avisar('Invitación copiada'); } catch { avisar('No se pudo copiar'); } }
  },
  opcionesGrupo: () => {
    const g = grupoActual();
    abrirHoja(`${cabHoja(g.nombre)}<div class="datos">${g.miembros.map((m) => `<div><span>${esc(m.id === yoEn(g).id ? `${m.nombre} (tú)` : m.nombre)}</span><b class="texto-3 peq">${m.user_id ? 'con cuenta' : 'sin cuenta'}</b></div>`).join('')}</div>
      <p class="texto-3 peq">Quien tenga el enlace de invitación puede entrar al grupo. Compártelo sólo con ellos.</p>
      <button class="btn ancho" data-acc="invitarGrupo">Compartir invitación</button><button class="btn ancho peligro" style="margin-top:8px" data-acc="salirGrupo">Salir del grupo</button>`);
  },
  salirGrupo: async () => {
    const g = grupoActual(), v = miSaldo(g);
    if (!confirm(`${Math.abs(v) > 0.02 ? `${saldoTxt(v)}. ` : ''}Dejarás de ver «${g.nombre}». Si eres la última persona, se borra. ¿Salir?`)) return;
    if (await rpcGrupo('grupo_salir', { grupo: g.id }, 'Saliste del grupo')) { E.gId = null; cerrarHojaSinGuardar(); ir('plan'); }
  },
  tengoInvitacion: () => abrirHoja(`${cabHoja('Tengo una invitación')}<label class="campo"><span>Pega el enlace</span><input id="gI" autocomplete="off" placeholder="https://…"></label><button class="btn primario ancho" data-acc="abrirInvitacion">Continuar</button>`),
  abrirInvitacion: () => { const c = ($('#gI').value.match(/(?:g=|^\s*)([a-f0-9]{12})\b/) || [])[1]; if (c) hojaUnirse(c); else avisar('Ese enlace no es una invitación'); },
  unirse: async (d, b) => {
    const yo = $('#gY').value.trim() || 'Yo'; b.disabled = true;
    const id = await rpcGrupo('grupo_unirse', { cod: d.cod, yo, lugar: d.lugar || null }, 'Ya estás en el grupo');
    b.disabled = false; if (id) { E.gId = id; cerrarHojaSinGuardar(); ir('grupos'); }
  },
};
document.addEventListener('input', (e) => {
  if (e.target.id === 'ggM') pintarPartes();
  if (e.target.dataset && e.target.dataset.parte) { if (e.target.value.trim()) e.target.dataset.fija = 1; else delete e.target.dataset.fija; }
});
document.addEventListener('change', (e) => { if (e.target.dataset && e.target.dataset.parte) pintarPartes(); });
