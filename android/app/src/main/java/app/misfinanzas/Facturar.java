package app.misfinanzas;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.DownloadManager;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Bitmap;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.CookieManager;
import android.webkit.URLUtil;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;
import android.window.OnBackInvokedDispatcher;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * La página de facturación de una tienda, abierta por la persona en su propio teléfono. La app sólo escribe sus datos en las
 * casillas: ella ve todo, entra a su cuenta si se la piden, resuelve el captcha y toca los botones. Se presenta tal cual es, sin disfraz.
 */
public class Facturar extends Activity {
    private static final Map<String, String> NOMBRES = new HashMap<>();
    static {
        for (String[] x : new String[][]{{"rfc", "RFC"}, {"nombre", "nombre"}, {"nombres", "nombre"}, {"paterno", "apellidos"}, {"materno", "apellidos"}, {"cp", "código postal"}, {"correo", "correo"}, {"reg", "régimen"}, {"uso", "uso de la factura"},
            {"total", "total"}, {"fecha", "fecha"}, {"hora", "hora"}, {"ticket", "ticket"}, {"folio", "folio"}, {"folioF", "folio para facturar"}, {"folioV", "folio de venta"}, {"idV", "ID de venta"}, {"tc", "TC#"}, {"tr", "TR#"}, {"barras", "código de barras"},
            {"tienda", "tienda"}, {"caja", "caja"}, {"cajero", "cajero"}, {"estacion", "estación"}, {"web", "Web ID"}, {"orden", "orden"}, {"reserva", "reservación"}, {"asiento", "asiento"}}) NOMBRES.put(x[0], x[1]);
    }
    private static final String PONER = "(function(v){var e=document.activeElement;while(e&&e.shadowRoot&&e.shadowRoot.activeElement)e=e.shadowRoot.activeElement;"
        + "if(!e||!/^(INPUT|TEXTAREA)$/.test(e.tagName)||e.type==='password')return 0;"
        + "Object.getOwnPropertyDescriptor((e.tagName==='INPUT'?HTMLInputElement:HTMLTextAreaElement).prototype,'value').set.call(e,v);"
        + "['input','keyup','change'].forEach(function(t){e.dispatchEvent(new Event(t,{bubbles:true}))});return 1})(";

    private final Handler reloj = new Handler(Looper.getMainLooper());
    private WebView web;
    private String llenador = "", casa = "", inicio = "";
    private JSONObject datos;
    private boolean fallo;

    @SuppressLint("SetJavaScriptEnabled") // las páginas de las tiendas no funcionan sin él; no se les da ninguna puerta a la app
    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        JSONArray lista;
        try {
            Uri u = getIntent().getData();
            // Sólo la página que abrió esta app conoce su pase.
            if (u == null || !u.isHierarchical() || !Datos.pase(this).equals(u.getQueryParameter("n"))) throw new JSONException("pase");
            JSONObject d = new JSONObject(String.valueOf(u.getQueryParameter("d")));
            inicio = d.getString("u"); datos = d.getJSONObject("D"); lista = d.getJSONArray("L");
            if (sitio(inicio).isEmpty()) throw new JSONException("dirección");
            llenador = leer();
        } catch (JSONException | IOException e) {
            Toast.makeText(this, R.string.no_valido, Toast.LENGTH_LONG).show();
            finish();
            return;
        }
        setContentView(R.layout.facturar);
        findViewById(R.id.raiz).setOnApplyWindowInsetsListener((v, i) -> {
            if (Build.VERSION.SDK_INT >= 30) { android.graphics.Insets s = i.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime()); v.setPadding(s.left, s.top, s.right, s.bottom); }
            else v.setPadding(0, i.getSystemWindowInsetTop(), 0, i.getSystemWindowInsetBottom());
            return i;
        });
        findViewById(R.id.regresar).setOnClickListener(v -> finish());
        findViewById(R.id.llenar).setOnClickListener(v -> { if (fallo) { fallo = false; web.reload(); } else { if (casa.isEmpty() || otra()) casa = Pedido.casa(sitio(web.getUrl())); llenar(false); } });
        LinearLayout fila = findViewById(R.id.datos);
        for (int i = 0; i < lista.length(); i++) {
            JSONArray x = lista.optJSONArray(i);
            if (x == null) continue;
            Button c = (Button) getLayoutInflater().inflate(R.layout.dato, fila, false);
            String v = x.optString(1);
            c.setText(x.optString(0));
            c.setContentDescription(x.optString(0) + ": " + v);
            c.setOnClickListener(w -> web.evaluateJavascript(PONER + JSONObject.quote(v) + ")", r -> { if (!"1".equals(r)) Toast.makeText(this, R.string.toca_casilla, Toast.LENGTH_SHORT).show(); }));
            fila.addView(c);
        }
        if (Build.VERSION.SDK_INT >= 33) getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::atras);
        web = findViewById(R.id.web);
        if (BuildConfig.PRUEBAS) WebView.setWebContentsDebuggingEnabled(true);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false); s.setAllowContentAccess(false); s.setGeolocationEnabled(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setUseWideViewPort(true); s.setLoadWithOverviewMode(true); s.setBuiltInZoomControls(true); s.setDisplayZoomControls(false);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, true); // el captcha las usa
        ProgressBar avance = findViewById(R.id.avance);
        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onProgressChanged(WebView v, int p) { avance.setProgress(p); avance.setVisibility(p < 100 ? View.VISIBLE : View.INVISIBLE); }
        });
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                String e = String.valueOf(r.getUrl().getScheme()).toLowerCase();
                if (e.equals("https") || e.equals("http") || e.equals("about") || e.equals("blob") || e.equals("data")) return false;
                if (r.hasGesture() && (e.equals("tel") || e.equals("mailto") || e.equals("whatsapp"))) try { startActivity(new Intent(e.equals("tel") ? Intent.ACTION_DIAL : Intent.ACTION_VIEW, r.getUrl())); } catch (ActivityNotFoundException x) { /* no hay con qué abrirlo */ }
                return true;
            }
            @Override public void onPageStarted(WebView v, String url, Bitmap i) { ((TextView) findViewById(R.id.sitio)).setText(Uri.parse(url).getHost()); }
            @Override public void onPageFinished(WebView v, String url) { if (casa.isEmpty() && !fallo) casa = Pedido.casa(sitio(url)); }
            @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) { if (r.isForMainFrame()) { fallo = true; decir(getString(R.string.no_abre)); } }
        });
        web.setDownloadListener((url, agente, disposicion, tipo, largo) -> bajar(url, agente, disposicion, tipo));
        web.loadUrl(inicio);
    }

    private String leer() throws IOException {
        try (InputStream i = getAssets().open("llenador.js")) {
            ByteArrayOutputStream o = new ByteArrayOutputStream(); byte[] b = new byte[8192]; int n;
            while ((n = i.read(b)) > 0) o.write(b, 0, n);
            return o.toString("UTF-8");
        }
    }
    /** La versión de prueba también acepta la tienda falsa del emulador. */
    private static String sitio(String u) { return BuildConfig.PRUEBAS && u != null && u.startsWith("http://10.0.2.2:") ? "prueba.mx" : Pedido.sitio(u); }
    private boolean otra() { return !casa.equals(Pedido.casa(sitio(web.getUrl()))); }

    @Override protected void onResume() { super.onResume(); if (web != null) { web.onResume(); mirar(); } }
    @Override protected void onPause() { super.onPause(); reloj.removeCallbacksAndMessages(null); if (web != null) { web.onPause(); CookieManager.getInstance().flush(); } }
    @Override protected void onDestroy() { if (web != null) { web.destroy(); web = null; } super.onDestroy(); }
    @SuppressLint("GestureBackNavigation") @Override public void onBackPressed() { atras(); } // hasta Android 12
    private void atras() { if (web != null && web.canGoBack()) web.goBack(); else finish(); }

    /** Muchas páginas cambian de pantalla sin volver a cargar: se revisa cada segundo y medio. */
    private void mirar() { reloj.removeCallbacksAndMessages(null); reloj.postDelayed(() -> { llenar(true); mirar(); }, 1500); }

    /** solo = por su cuenta: respeta lo que la persona ya escribió y nunca escribe en una página de otra casa. */
    private void llenar(boolean solo) {
        if (web == null || fallo || casa.isEmpty() || sitio(web.getUrl()).isEmpty()) return;
        Button boton = findViewById(R.id.llenar);
        if (solo && otra()) { boton.setText(R.string.llenar_aqui); decir(getString(R.string.otra)); return; }
        boton.setText(R.string.llenar);
        try { datos.put("respeta", solo); } catch (JSONException e) { return; }
        web.evaluateJavascript("(function(){" + llenador + ";try{var r=llenarFactura(" + datos + ",{});r.clave=[].some.call(document.querySelectorAll('input[type=password]'),function(e){return e.getBoundingClientRect().width>0});r.cerrada=!r.puestos.length&&/you have been blocked|access denied|acceso denegado|error 1020/i.test(document.title+' '+document.body.innerText.slice(0,600));return r}catch(e){return null}})()", r -> {
            if (web == null) return;
            try { contar(new JSONObject(r)); } catch (JSONException e) { /* la página iba cambiando */ }
        });
    }
    private void contar(JSONObject r) {
        String si = nombres(r.optJSONArray("puestos")), no = nombres(r.optJSONArray("faltan"));
        if (r.optBoolean("cerrada")) { decir(getString(R.string.cerrada)); fallo = true; return; }
        boolean clave = r.optBoolean("clave"), cap = r.optBoolean("captcha");
        if (si.isEmpty() && no.isEmpty() || clave && !si.contains(",")) { decir(getString(clave ? R.string.entra : R.string.avanza)); return; }
        List<String> t = new ArrayList<>();
        if (!si.isEmpty()) t.add(getString(R.string.puse, si));
        if (!no.isEmpty()) t.add(getString(R.string.falta, no));
        t.add(getString(cap ? R.string.captcha : R.string.revisa));
        decir(String.join(" ", t));
    }
    private static String nombres(JSONArray a) {
        List<String> l = new ArrayList<>();
        for (int i = 0; a != null && i < a.length(); i++) { String n = NOMBRES.get(a.optString(i)); if (n != null && !l.contains(n)) l.add(n); }
        return String.join(", ", l);
    }
    private void decir(String t) { TextView e = findViewById(R.id.estado); if (!t.contentEquals(e.getText())) e.setText(t); }

    private void bajar(String url, String agente, String disposicion, String tipo) {
        if (!URLUtil.isHttpsUrl(url)) { Toast.makeText(this, R.string.al_correo, Toast.LENGTH_LONG).show(); return; }
        String n = URLUtil.guessFileName(url, disposicion, tipo);
        DownloadManager.Request q = new DownloadManager.Request(Uri.parse(url)).setMimeType(tipo).setTitle(n).setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED).addRequestHeader("User-Agent", agente);
        String c = CookieManager.getInstance().getCookie(url);
        if (c != null) q.addRequestHeader("Cookie", c);
        if (Build.VERSION.SDK_INT >= 29) q.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, n); else q.setDestinationInExternalFilesDir(this, Environment.DIRECTORY_DOWNLOADS, n);
        getSystemService(DownloadManager.class).enqueue(q);
        Toast.makeText(this, R.string.descarga, Toast.LENGTH_LONG).show();
    }
}
