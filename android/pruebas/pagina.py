"""Lee la página que Chrome tiene abierta en el emulador: su texto y los errores al volverla a cargar."""
import json, subprocess, time, urllib.request
import websocket

def leer():
    subprocess.run(["adb", "forward", "tcp:9333", "localabstract:chrome_devtools_remote"], check=True)
    v = json.load(urllib.request.urlopen("http://127.0.0.1:9333/json/version", timeout=10))
    p = [x for x in json.load(urllib.request.urlopen("http://127.0.0.1:9333/json", timeout=10)) if "finance-app" in x.get("url", "")]
    print("navegador:", v.get("Browser"), "| páginas:", [x["url"] for x in p])
    if not p: return "", ["la página no está abierta"]
    w = websocket.create_connection(p[0]["webSocketDebuggerUrl"], timeout=15, suppress_origin=True)
    n, fallas = [0], []
    def oye(m):
        q = m.get("params", {}); t = m.get("method")
        if t == "Runtime.exceptionThrown": d = q["exceptionDetails"]; fallas.append(f"{d.get('text')} {d.get('exception', {}).get('description', '')[:300]} {d.get('url')}:{d.get('lineNumber')}")
        elif t == "Log.entryAdded" and q["entry"]["level"] == "error": fallas.append(q["entry"]["text"][:300] + " " + q["entry"].get("url", ""))
        elif t == "Network.loadingFailed": fallas.append("red: " + str(q.get("errorText")))
    def pide(que, **a):
        n[0] += 1; w.send(json.dumps({"id": n[0], "method": que, "params": a}))
        while True:
            m = json.loads(w.recv())
            if m.get("id") == n[0]: return m.get("result", {})
            oye(m)
    texto = lambda: pide("Runtime.evaluate", expression="(document.querySelector('#app')||{}).innerText||''")["result"].get("value", "")
    antes = texto()
    for d in ("Runtime", "Log", "Network", "Page"): pide(d + ".enable")
    fallas.clear(); pide("Page.reload"); fin = time.time() + 15
    while time.time() < fin and len(texto()) < 40: time.sleep(1)
    print("texto antes:", repr(antes[:60]), "| al recargar:", repr(texto()[:60]))
    return antes, fallas
