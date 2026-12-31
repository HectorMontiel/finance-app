"""Recorre la app de ejemplo como persona: menú, pestañas, filtros, botón de atrás y súper. Necesita el sitio local en :8650."""
from playwright.sync_api import sync_playwright
def corre(b, ancho, tema):
    c = b.new_context(viewport={'width': ancho, 'height': 800}, color_scheme=tema, reduced_motion='reduce', service_workers='block', geolocation={'latitude': 19.38, 'longitude': -99.16}, permissions=['geolocation'])
    g = c.new_page(); err = []; g.on('pageerror', lambda e: err.append(str(e)))
    g.goto('http://127.0.0.1:8650/?demo'); g.wait_for_selector('#barra:not([hidden])')
    ver = lambda: g.evaluate("[E.vista, $('#hoja').hidden, scrollY]"); t = lambda s: g.locator(s).first
    for v in ['movimientos', 'dinero', 'plan', 'tarjetas', 'inicio']: t(f'#barra [data-ir={v}]').click(); assert ver()[0] == v; assert g.evaluate('document.documentElement.scrollWidth') <= ancho, v
    t('#barra [data-ir=movimientos]').click()
    for p in ['resumen', 'dia', 'comparar', 'habitos', 'lista']:
        t(f'[data-acc=pestGastos][data-v={p}]').click(); assert t(f'[data-acc=pestGastos][data-v={p}]').get_attribute('class') == 'on'; assert g.evaluate("(()=>{const s=document.querySelector('.pest');return s.scrollWidth<=s.clientWidth+1})()"), 'pestañas cortadas'
    # filtros: se aplican al momento, se ven y se quitan
    t('[data-acc=filtros]').click(); t('#hoja [data-acc=catMov][data-v=super]').click(); t('#hoja [data-acc=tjMov][data-v="7788"]').click(); t('#hoja .btn.primario').click()
    assert g.locator('.puestos .chip').count() == 2; assert g.evaluate("filtrarMovs().every(m=>m.cat==='super'&&m.tj==='7788')")
    t('.puestos [data-k=tj]').click(); assert g.locator('.puestos .chip').count() == 1; t('.puestos [data-k=cat]').click(); assert g.locator('.puestos').count() == 0
    # atrás: primero cierra la hoja, luego regresa a donde ibas
    g.evaluate('scrollTo(0, 900)'); t('#barra [data-ir=dinero]').click(); t('.herra [data-acc=irFacturas]').click(); assert ver()[0] == 'facturas'
    g.go_back(); g.wait_for_timeout(120); assert ver()[0] == 'dinero', ver()
    t('.herra [data-acc=garantias]').click(); g.go_back(); g.wait_for_timeout(120); assert ver()[:2] == ['dinero', True], ver()
    g.go_back(); g.wait_for_timeout(120); v = ver(); assert v[0] == 'movimientos' and v[2] > 700, v
    # súper, de principio a fin
    t('#barra [data-ir=dinero]').click(); t('.herra [data-acc=super]').click(); t('[data-acc=gasAqui]').click(); g.wait_for_selector('[data-acc=suCanasta]'); t('[data-acc=suCanasta]').click(); assert g.locator('.su-d').count() == 1
    t('#suQ').fill('paracetamol'); g.wait_for_timeout(400); t('.su-mas').click(); assert g.evaluate('document.activeElement.id') in ('suQ', '') ; t('[data-acc=suLimpia]').click(); assert g.evaluate('lista().length') == g.evaluate('E.suI.canasta.filter(i=>E.su.pr.get(i)).length+1')
    t('.su-d [data-acc=suIr]').click(); t('.su-ta .fila').click(); assert 'ya' in t('.su-ta .fila').get_attribute('class'); t('#hoja [data-acc=cerrar]').click()
    t('.su-lista [data-acc=suVer]').click(); t('#suM').fill('999'); assert 'caro' in t('#suV').inner_text(); g.wait_for_selector('#suH .seis'); t('#hoja [data-acc=cerrar]').click()
    for q, e in [('¿Dónde compro más barata la leche?', 'leche'), ('¿Dónde hay gasolina más barata?', None), ('quiero devolver una compra', None)]:
        r = g.evaluate('(q)=>responderAqui(q).h', q); assert ('data-q="leche"' in r) if e else ('gasolina' in r or 'garantias' in r), r
    # tarjetas: por nombre, y sus pestañas
    t('#barra [data-ir=tarjetas]').click(); t('#puntos .chip:nth-child(2)').click(); g.wait_for_timeout(300); assert g.evaluate("E.tj===document.querySelector('#puntos .on').dataset.tj")
    for v in ['benef', 'mas', 'gastos']: t(f'[data-acc=tjVer][data-v={v}]').click()
    chicos = g.evaluate("[...document.querySelectorAll('#barra button')].filter(b=>b.getBoundingClientRect().height<44).length"); assert not chicos
    g.screenshot(path=f'{__import__("tempfile").gettempdir()}/nav_{ancho}_{tema}.png'); assert not err, err; print(ancho, tema, 'bien'); c.close()
with sync_playwright() as p:
    b = p.chromium.launch()
    for a, t in [(390, 'light'), (320, 'dark'), (1280, 'light')]: corre(b, a, t)
    b.close()
