/* Si un archivo no llega (mala señal, o justo se está publicando una versión), se intenta otra vez
   en lugar de dejar la pantalla en blanco. Va primero y no depende de nada más. */
(() => {
  const N = 'mf_arranque', ESPERAS = [1200, 3000, 6000, 12000];
  let falta = false;
  const lee = () => { try { return +sessionStorage.getItem(N) || 0; } catch { return ESPERAS.length; } };
  const pon = (n) => { try { if (n) sessionStorage.setItem(N, n); else sessionStorage.removeItem(N); } catch { /* modo privado */ } };
  const vio = (e) => { const t = e.target; if (t && (t.tagName === 'SCRIPT' || (t.tagName === 'LINK' && t.rel === 'stylesheet'))) falta = true; };
  addEventListener('error', vio, true);
  addEventListener('load', () => {
    removeEventListener('error', vio, true); // lo que se pide después lo cuida cada pantalla
    if (!falta) { pon(0); return; }
    const n = lee(), app = document.getElementById('app'), sigue = n < ESPERAS.length;
    app.innerHTML = `<div style="min-height:80vh;display:grid;place-content:center;gap:16px;text-align:center;padding:24px;font-family:-apple-system,'Segoe UI',Roboto,sans-serif"><b style="font-size:20px">${sigue ? 'Un momento…' : 'No se pudo abrir'}</b><span>${sigue ? 'La conexión está lenta. Lo intento otra vez.' : 'Revisa tu internet. Tus datos están a salvo.'}</span>${sigue ? '' : '<button type="button" style="font:inherit;font-weight:600;padding:14px 22px;border:0;border-radius:16px;background:#15172b;color:#fff">Intentar otra vez</button>'}</div>`;
    const b = app.querySelector('button');
    if (b) b.addEventListener('click', () => { pon(0); location.reload(); });
    if (sigue) { pon(n + 1); setTimeout(() => location.reload(), ESPERAS[n]); } else addEventListener('online', () => { pon(0); location.reload(); });
  });
})();
