"""Precios de súper, farmacia y aparatos: convierte los datos abiertos «Quién es Quién en los Precios» de Profeco en
archivos chicos que la app baja por municipio. Uso: python precios/crear.py [archivo.rar]
Sólo usa la biblioteca estándar y bsdtar (en Windows, el tar del sistema) para abrir el .rar."""
import collections, csv, datetime, hashlib, io, json, os, re, statistics, subprocess, sys, tempfile, unicodedata, urllib.request
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent / 'docs' / 'precios'
FUENTE = 'https://datos.profeco.gob.mx/docs/qqp/{}.rar'
TAR = r'C:\Windows\System32\tar.exe' if os.name == 'nt' else 'bsdtar'
CADENAS = {'Wal-mart': 'Walmart', 'Wal-mart Express': 'Walmart Express', 'Hipermercado Soriana': 'Soriana Híper', 'Mega Soriana': 'Soriana Híper', 'Soriana Super': 'Soriana Súper', 'H.e.b.': 'H-E-B', 'Superissste': 'SuperISSSTE', 'Mercado Publico': 'Mercado público', 'Fresko la Comer': 'Fresko'}
# Lo de siempre: con esto se arma una despensa de un toque. (producto, presentación)
CANASTA = [('Huevo', r'C/18'), ('Leche Ultrapasteurizada', r'1 Lt\. Entera'), ('Tortilla de Maiz', r'1 Kg'), ('Frijol', r'900 Gr|1 Kg'), ('Arroz', r'900 Gr|1 Kg'), ('Aceite', r'(1 Lt|900 Ml|946 Ml|850 Ml)'), ('Atun', r'(130|140|135) Gr'), ('Pan de Caja', r'(6[0-9]{2}|5[0-9]{2}) Gr'), ('Pasta para Sopa', r'200 Gr'), ('Azucar', r'(900 Gr|1 Kg|2 Kg)'), ('Papel Higienico', r'4 Rollos|12 Rollos'), ('Jitomate', r'1 Kg'), ('Cebolla', r'1 Kg'), ('Pollo', r'1 Kg')]


def llano(s):
    return ''.join(c for c in unicodedata.normalize('NFD', s) if not unicodedata.combining(c)).lower().strip()


def clave(k):
    n = int.from_bytes(hashlib.sha1(llano('|'.join(k)).encode()).digest()[:5], 'big')
    r = ''
    while n:
        n, i = divmod(n, 36); r = '0123456789abcdefghijklmnopqrstuvwxyz'[i] + r
    return r


def filas(rar, nombre):
    p = subprocess.Popen([TAR, '-xOf', rar, nombre], stdout=subprocess.PIPE)
    r = csv.reader(io.TextIOWrapper(p.stdout, encoding='utf-8-sig', errors='replace', newline=''))
    cab = next(r); i = [cab.index(c) for c in ('producto', 'presentacion', 'marca', 'categoria', 'precio', 'fecha_registro', 'cadena_comercial', 'giro', 'nombre_comercial', 'direccion', 'estado', 'municipio', 'latitud', 'longitud')]
    for x in r:
        if len(x) < len(cab): continue
        x = [' '.join(x[j].split()) for j in i]
        try: x[4] = float(x[4]); x[12] = float(x[12]); x[13] = float(x[13])
        except ValueError: continue
        if x[4] > 0 and 14 < x[12] < 33 and -119 < x[13] < -86: yield x
    p.stdout.close()
    if p.wait() not in (0, 1, -13): raise SystemExit(f'No pude leer {nombre}')


def quincenas(rar):
    L = subprocess.run([TAR, '-tf', rar], capture_output=True, text=True, check=True).stdout.split()
    return sorted((m.group(2) + '-' + m.group(1), int(m.group(3)), n) for n in L if (m := re.search(r'(\d\d)-(\d{4})_Q(\d)\.csv$', n)))


def escribe(ruta, x):
    ruta.parent.mkdir(parents=True, exist_ok=True)
    ruta.write_text(json.dumps(x, ensure_ascii=False, separators=(',', ':')), encoding='utf-8', newline='\n')


def crear(rar, ventana=3):
    Q = quincenas(rar)
    if not Q: raise SystemExit('El archivo no trae quincenas')
    previo = json.loads((RAIZ / 'historia.json').read_text(encoding='utf-8')) if (RAIZ / 'historia.json').exists() else {'meses': [], 'p': {}}
    recientes = {n for *_, n in Q[-ventana:]}
    ult, mes, ids = {}, collections.defaultdict(lambda: collections.defaultdict(list)), {}
    for m, _, n in Q:
        if m in previo['meses'][:-1] and n not in recientes: continue
        for x in filas(rar, n):
            k = ids.get((x[0], x[1], x[2])) or ids.setdefault((x[0], x[1], x[2]), clave(x[:3]))
            if m not in previo['meses'][:-1]: mes[m][k].append(x[4])  # un mes cerrado no se recalcula con media quincena
            if n in recientes:
                t = (x[8], x[9]); a = ult.get((k, t))
                if not a or x[5] >= a[5]: ult[(k, t)] = x
        print(n, len(ult), flush=True)
    porP = collections.defaultdict(list)
    for (k, _), x in ult.items(): porP[k].append(x[4])
    med = {k: statistics.median(v) for k, v in porP.items() if len(v) >= 5}
    # Un precio a menos de la mitad (o más del doble y medio) de lo normal suele ser otra presentación o un error de captura.
    ult = {c: x for c, x in ult.items() if c[0] in med and med[c[0]] * .45 <= x[4] <= med[c[0]] * 2.5}
    if len(ult) < 100000 or len(med) < 1500: raise SystemExit(f'Vienen muy pocos precios ({len(ult)}, {len(med)}): no cambio nada')
    n = collections.Counter(k for k, _ in ult); info = {k: x for (k, _), x in ult.items()}
    P = sorted(([k, info[k][0], info[k][1], '' if info[k][2] == 'S/M' else info[k][2], info[k][3], round(med[k], 2), n[k]] for k in n if n[k] >= 5), key=lambda p: -p[6])
    si = {p[0] for p in P}
    # Hay tiendas con coordenadas mal capturadas: si queda a más de 40 km del centro de su municipio, no sabemos dónde está.
    lugar = collections.defaultdict(dict)
    for (_, t), x in ult.items(): lugar[(x[10], x[11])][t] = (x[12], x[13])
    centro = {z: (statistics.median(p[0] for p in T.values()), statistics.median(p[1] for p in T.values())) for z, T in lugar.items()}
    lejos = lambda x: ((x[12] - centro[(x[10], x[11])][0]) ** 2 + (x[13] - centro[(x[10], x[11])][1]) ** 2) ** .5 > .36
    print('  tiendas mal ubicadas', len({t for (_, t), x in ult.items() if lejos(x)}))
    zonas = collections.defaultdict(lambda: [{}, collections.defaultdict(list)])
    for (k, t), x in ult.items():
        if k not in si or lejos(x): continue
        z = zonas[(x[10], x[11])]; T = z[0].setdefault(t, [len(z[0]), CADENAS.get(x[6], x[6]), x[8], x[9], round(x[12], 5), round(x[13], 5), x[5]])
        T[6] = max(T[6], x[5]); z[1][k] += [T[0], int(x[4]) if x[4] == int(x[4]) else x[4]]
    for f in (RAIZ / 'z').glob('*.json'): f.unlink()
    Z = []
    for (e, mu), (T, p) in sorted(zonas.items()):
        k = re.sub(r'[^a-z]+', '-', llano(f'{e} {mu}')).strip('-'); T = list(T.values()); la, lo = [t[4] for t in T], [t[5] for t in T]
        escribe(RAIZ / 'z' / f'{k}.json', {'t': [[t[1], t[2], t[3], t[4], t[5], t[6].replace('/', '-')] for t in T], 'p': p})
        Z.append([k, mu, e, round(min(la), 3), round(min(lo), 3), round(max(la), 3), round(max(lo), 3), len(T)])
    canasta = []
    for q, pre in CANASTA:
        c = next((p for p in P if llano(p[1]).startswith(llano(q)) and re.search(pre, p[2], re.I)), None)
        if c: canasta.append(c[0]); print('  canasta', c[1:4], c[5], c[6])
        else: print('  canasta SIN', q)
    meses = sorted(set(previo['meses']) | set(mes))[-13:]
    vieja = {k: dict(zip(previo['meses'], v)) for k, v in previo['p'].items()}
    H = {}
    for k in sorted(si):
        fila = [round(statistics.median(mes[m][k]), 2) if len(mes.get(m, {}).get(k, [])) >= 20 else vieja.get(k, {}).get(m, 0) for m in meses]
        if sum(v > 0 for v in fila) >= 3: H[k] = fila
    escribe(RAIZ / 'productos.json', P); escribe(RAIZ / 'historia.json', {'meses': meses, 'p': H})
    escribe(RAIZ / 'indice.json', {'al': max(x[5] for x in ult.values()).replace('/', '-'), 'zonas': Z, 'canasta': canasta})
    print(len(P), 'productos', len(ult), 'precios', len(Z), 'municipios', sum(z[7] for z in Z), 'tiendas')


def bajar():
    """El archivo del año; en enero todavía no existe y se usa el anterior."""
    a = datetime.date.today().year
    for y in (a, a - 1):
        d = os.path.join(tempfile.mkdtemp(), f'{y}.rar')
        try:
            with urllib.request.urlopen(urllib.request.Request(FUENTE.format(y), headers={'User-Agent': 'Mozilla/5.0'}), timeout=120) as r, open(d, 'wb') as f:
                while b := r.read(1 << 20): f.write(b)
            if quincenas(d): return d
        except Exception as e: print(y, e)
    raise SystemExit('Profeco no respondió: se quedan los precios que ya están')


if __name__ == '__main__': crear(sys.argv[1] if len(sys.argv) > 1 else bajar())
