const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), vm = require('vm');
const lee = (f) => fs.readFileSync(`${__dirname}/../docs/${f}`, 'utf8');
const app = lee('app.js'), saca = (rx) => app.match(rx)[0];
const X = {}; vm.createContext(X);
vm.runInContext(`const MESES=['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'],DIAS=['dom','lun','mar','mié','jue','vie','sáb'];
const pad=(n)=>String(n).padStart(2,'0'),fecha=(s)=>{const[a,b,c]=s.split('-').map(Number);return new Date(a,b-1,c)},iso=(d)=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate()),mesDe=(f)=>f.slice(0,7),mesMas=(k,n)=>iso(new Date(+k.slice(0,4),+k.slice(5)-1+n,1)).slice(0,7),hoy=()=>fecha('2026-12-20');
const suma=(a)=>a.reduce((x,m)=>x+m.m,0),esc=(s)=>String(s),cap=(s)=>s[0].toUpperCase()+s.slice(1),fmt=(v)=>'$'+Math.round(v),fmt2=fmt,fDia=(f)=>f,fDiaLargo=(f)=>f,ic=(i)=>i,esGasto=(m)=>m.tipo!=='deposito'&&m.cat!=='propias',minutosDe=(h)=>+h.slice(0,2)*60+ +h.slice(3);
const CATS={comida:{n:'Comida',c:'r'},transporte:{n:'Transporte',c:'b'},otros:{n:'Otros',c:'g'}},E={movs:[],aj:{cambios:{}}};
function agrupar(ms,c){const g={};for(const m of ms)(g[m[c]]=g[m[c]]||[]).push(m);return Object.entries(g).map(([k,movs])=>({k,movs,n:movs.length,total:suma(movs)})).sort((a,b)=>b.total-a.total)}
const filaMov=(m)=>'<button><span class="cuerpo"><span class="t1">x</span><span class="t2">viejo</span></span><b>'+m.m+'</b></button>';
${lee('desglose.js')}; this.f={loQueCambio,paresCobro,ordenar,filaConDia,porDiaDe,E};`, X);
const m = (f, monto, o = {}) => ({ id: f + monto + (o.h || ''), f, h: '12:00', m: monto, original: monto, tipo: 'compra', cat: 'comida', g: 'a', nombre: 'Fonda', tj: '4021', esencial: false, ...o });
const { f: F } = X;
test('ordena sin perder el día', () => {
  const L = [m('2026-12-02', 50), m('2026-12-01', 300), m('2026-12-01', 20)];
  assert.deepEqual([...F.ordenar(L, 'mayor')].map((x) => x.m), [300, 50, 20]); assert.deepEqual([...F.ordenar(L, 'menor')].map((x) => x.m), [20, 50, 300]); assert.equal(F.ordenar(L, ''), L);
  const h = F.filaConDia(L[2], F.porDiaDe(L)); assert.match(h, /2026-12-01 · ese día \$320/); assert.doesNotMatch(h, /viejo/); assert.match(h, /<b>20<\/b>/);
});
test('compara al mismo día del mes y dice por qué subió', () => {
  const antes = ['2026-09', '2026-10', '2026-11'].flatMap((k) => [m(`${k}-05`, 200), m(`${k}-10`, 200), m(`${k}-28`, 5000)]), ya = [3, 5, 8, 10, 12, 15].map((d) => m(`2026-12-${String(d).padStart(2, '0')}`, 200));
  const L = F.loQueCambio('2026-12', '', [...antes, ...ya], '2026-12-20'); const s = L.find((x) => /más de lo normal/.test(x.t));
  assert.match(s.t, /Comida: \$800 más de lo normal a estas fechas/); assert.match(s.d, /6 compras; lo normal son 2/);
  assert.ok(L.some((x) => /6 veces en Fonda/.test(x.t))); assert.equal(F.loQueCambio('2026-12', '9999', [...antes, ...ya], '2026-12-20').length, 0);
});
test('una compra grande se nombra como la causa', () => {
  const antes = ['2026-10', '2026-11'].flatMap((k) => [m(`${k}-05`, 300)]), ya = [m('2026-12-04', 200), m('2026-12-06', 3000, { nombre: 'Banquete', g: 'b' })];
  assert.match(F.loQueCambio('2026-12', '', [...antes, ...ya], '2026-12-20')[0].d, /Casi todo es Banquete, \$3000/);
});
test('sin historia no inventa comparaciones', () => { assert.ok(!F.loQueCambio('2026-12', '', [m('2026-12-04', 900)], '2026-12-20').some((x) => /normal/.test(x.t))); });
test('pares: sólo casi al mismo tiempo y hasta que decidas', () => {
  const L = [m('2026-12-01', 960, { h: '16:00', id: 'a' }), m('2026-12-01', 960, { h: '16:01', id: 'b' }), m('2026-12-02', 70, { h: '09:00' }), m('2026-12-02', 70, { h: '09:40' })];
  assert.deepEqual([...F.paresCobro(L)].map((x) => x.m.id), ['b']); F.E.aj.cambios.b = { dos: 1 }; assert.equal(F.paresCobro(L).length, 0);
});
