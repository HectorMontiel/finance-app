package app.misfinanzas;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.security.SecureRandom;
import java.util.HashSet;
import java.util.Set;

/** Lo que la app recuerda: tu enlace (sólo permite agregar pagos), qué apps lee y los avisos por enviar. */
final class Datos {
    static final String SERVIDOR = "https://otxgrrczeznexxobamtv.supabase.co/functions/v1/avisos";
    private static final Object CANDADO = new Object();
    private static final int MAXIMO = 200;

    static SharedPreferences de(Context c) { return c.getSharedPreferences("datos", Context.MODE_PRIVATE); }
    static String clave(Context c) { return de(c).getString("clave", ""); }
    static boolean conectado(Context c) { return clave(c).matches("[a-f0-9]{64}"); }

    /** Número propio de esta instalación: sólo la página que abrió esta app puede conectarla. */
    static String pase(Context c) {
        String n = de(c).getString("pase", "");
        if (n.isEmpty()) {
            byte[] b = new byte[16];
            new SecureRandom().nextBytes(b);
            StringBuilder s = new StringBuilder();
            for (byte x : b) s.append(String.format("%02x", x));
            n = s.toString();
            de(c).edit().putString("pase", n).apply();
        }
        return n;
    }
    static String servidor(Context c) { return BuildConfig.PRUEBAS ? de(c).getString("servidor", SERVIDOR) : SERVIDOR; }

    static boolean lee(Context c, String app) {
        if (BuildConfig.PRUEBAS && "com.android.shell".equals(app)) return true;
        return Bancos.CONOCIDOS.containsKey(app) ? !conjunto(c, "apagadas").contains(app) : conjunto(c, "encendidas").contains(app);
    }
    static void leer(Context c, String app, boolean si) {
        boolean conocida = Bancos.CONOCIDOS.containsKey(app);
        String k = conocida ? "apagadas" : "encendidas";
        Set<String> s = conjunto(c, k);
        if (conocida == si) s.remove(app); else s.add(app);
        de(c).edit().putStringSet(k, s).apply();
    }
    static Set<String> conjunto(Context c, String k) { return new HashSet<>(de(c).getStringSet(k, new HashSet<>())); }
    /** Otra app que parece hablar de cobros: se ofrece apagada. Sólo se guarda su nombre. */
    static void vista(Context c, String app) {
        Set<String> s = conjunto(c, "vistas");
        if (s.size() < 30 && s.add(app)) de(c).edit().putStringSet("vistas", s).apply();
    }

    static JSONArray cola(Context c) {
        synchronized (CANDADO) {
            try { return new JSONArray(de(c).getString("cola", "[]")); } catch (JSONException e) { return new JSONArray(); }
        }
    }
    static void agregar(Context c, JSONObject x) {
        synchronized (CANDADO) {
            JSONArray a = cola(c);
            if (a.length() >= MAXIMO) a.remove(0);
            a.put(x);
            de(c).edit().putString("cola", a.toString()).commit();
        }
    }
    static void quitarPrimero(Context c, String id) {
        synchronized (CANDADO) {
            JSONArray a = cola(c);
            if (a.length() > 0 && id.equals(a.optJSONObject(0).optString("id"))) { a.remove(0); de(c).edit().putString("cola", a.toString()).commit(); }
        }
    }
    private Datos() {}
}
