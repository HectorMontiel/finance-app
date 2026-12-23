package app.misfinanzas;

import android.app.Activity;
import android.app.NotificationManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.text.format.DateUtils;
import android.view.View;
import android.view.WindowInsets;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.Switch;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONException;
import org.json.JSONObject;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

/** Una sola pantalla: dar el permiso y ver qué bancos se leen. */
public class Conectar extends Activity {
    private boolean fueAPedir;
    private final Handler reloj = new Handler(Looper.getMainLooper());

    static boolean permiso(Context c) {
        ComponentName l = new ComponentName(c, Lector.class);
        if (Build.VERSION.SDK_INT >= 27) return c.getSystemService(NotificationManager.class).isNotificationListenerAccessGranted(l);
        String s = Settings.Secure.getString(c.getContentResolver(), "enabled_notification_listeners");
        return s != null && s.contains(l.flattenToString());
    }

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        setContentView(R.layout.conectar);
        View r = findViewById(R.id.raiz);
        int p = r.getPaddingLeft();
        r.setOnApplyWindowInsetsListener((v, i) -> {
            if (Build.VERSION.SDK_INT >= 30) { android.graphics.Insets s = i.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout()); v.setPadding(p + s.left, p + s.top, p + s.right, p + s.bottom); }
            else v.setPadding(p, p + i.getSystemWindowInsetTop(), p, p + i.getSystemWindowInsetBottom());
            return i;
        });
        if (b != null) fueAPedir = b.getBoolean("fue");
        recibir(getIntent());
    }
    @Override protected void onSaveInstanceState(Bundle b) { super.onSaveInstanceState(b); b.putBoolean("fue", fueAPedir); }
    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); setIntent(i); recibir(i); }
    @Override protected void onResume() { super.onResume(); pintar(); }
    @Override protected void onPause() { super.onPause(); reloj.removeCallbacksAndMessages(null); }

    /** El enlace sólo se acepta si trae el pase que esta misma app le dio a la página. */
    private void recibir(Intent i) {
        if (BuildConfig.PRUEBAS && i.hasExtra("servidor")) Datos.de(this).edit().putString("servidor", i.getStringExtra("servidor")).putString("pase", "00000000000000000000000000000000").commit();
        Uri u = i.getData();
        if (u == null || !u.isHierarchical()) return;
        String k = u.getQueryParameter("k"), n = u.getQueryParameter("n");
        i.setData(null);
        if (k == null || !k.matches("[a-f0-9]{64}") || !Datos.pase(this).equals(n)) {
            Toast.makeText(this, R.string.no_valido, Toast.LENGTH_LONG).show();
            return;
        }
        boolean otra = !k.equals(Datos.clave(this));
        Datos.de(this).edit().putString("clave", k).putBoolean("vencido", false).apply();
        if (otra) Datos.de(this).edit().putBoolean("saludo", false).apply();
    }

    private void pintar() {
        reloj.removeCallbacksAndMessages(null);
        boolean con = Datos.conectado(this) && !Datos.de(this).getBoolean("vencido", false), per = permiso(this), listo = con && per;
        TextView t = findViewById(R.id.titulo), s = findViewById(R.id.texto), pie = findViewById(R.id.pie);
        Button uno = findViewById(R.id.uno), dos = findViewById(R.id.dos);
        LinearLayout apps = findViewById(R.id.apps);
        apps.removeAllViews();
        dos.setVisibility(View.GONE);
        if (!con) {
            t.setText(R.string.sin_enlace_t); s.setText(R.string.sin_enlace); uno.setText(R.string.abrir);
            uno.setOnClickListener(v -> abrir()); pie.setText("");
        } else if (!per) {
            t.setText(R.string.permiso_t); s.setText(R.string.permiso); uno.setText(R.string.dar);
            uno.setOnClickListener(v -> { fueAPedir = true; pedir(); });
            pie.setText(fueAPedir ? R.string.restringido : R.string.promesa);
            if (fueAPedir) {
                dos.setVisibility(View.VISIBLE); dos.setText(R.string.ajustes);
                dos.setOnClickListener(v -> startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", getPackageName(), null))));
            }
        } else {
            if (!Datos.de(this).getBoolean("saludo", false)) { Datos.de(this).edit().putBoolean("saludo", true).apply(); probar(); }
            Envio.ahora(this);
            long u = Datos.de(this).getLong("ultimo", 0);
            t.setText(R.string.listo_t);
            s.setText(u == 0 ? getString(R.string.listo) : getString(R.string.ultimo, DateUtils.getRelativeTimeSpanString(u, System.currentTimeMillis(), 0).toString().toLowerCase()));
            uno.setText(R.string.volver); uno.setOnClickListener(v -> abrir());
            dos.setVisibility(View.VISIBLE); dos.setText(R.string.probar);
            dos.setOnClickListener(v -> { probar(); Envio.ahora(this); Toast.makeText(this, R.string.enviada, Toast.LENGTH_SHORT).show(); reloj.postDelayed(this::pintar, 2500); });
            pie.setText(R.string.promesa);
            lista(apps);
        }
        ((TextView) findViewById(R.id.marca)).setText(listo ? "✓" : "");
        findViewById(R.id.marca).setVisibility(listo ? View.VISIBLE : View.GONE);
        findViewById(R.id.logo).setVisibility(listo ? View.GONE : View.VISIBLE);
    }
    private void lista(LinearLayout apps) {
        Map<String, String> m = new LinkedHashMap<>();
        for (Map.Entry<String, String> e : Bancos.CONOCIDOS.entrySet()) if (nombre(e.getKey()) != null) m.put(e.getKey(), e.getValue());
        for (String a : Datos.conjunto(this, "vistas")) { String n = nombre(a); if (n != null) m.put(a, n); }
        for (Map.Entry<String, String> e : m.entrySet()) {
            Switch w = (Switch) getLayoutInflater().inflate(R.layout.fila, apps, false);
            w.setText(e.getValue()); w.setChecked(Datos.lee(this, e.getKey()));
            w.setOnCheckedChangeListener((v, si) -> Datos.leer(this, e.getKey(), si));
            apps.addView(w);
        }
    }
    private String nombre(String app) {
        try { PackageManager p = getPackageManager(); return p.getApplicationLabel(p.getApplicationInfo(app, 0)).toString(); } catch (PackageManager.NameNotFoundException e) { return null; }
    }
    private void probar() {
        try { Datos.agregar(this, new JSONObject().put("id", UUID.randomUUID().toString()).put("app", getPackageName()).put("texto", "Prueba").put("cuando", System.currentTimeMillis())); } catch (JSONException e) { /* imposible */ }
    }
    private void pedir() {
        Intent i = new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS);
        if (Build.VERSION.SDK_INT >= 30) i = new Intent(Settings.ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS).putExtra(Settings.EXTRA_NOTIFICATION_LISTENER_COMPONENT_NAME, new ComponentName(this, Lector.class).flattenToString());
        try { startActivity(i); } catch (RuntimeException e) { startActivity(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)); }
    }
    private void abrir() { startActivity(new Intent(this, Entrada.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); finish(); }
}
