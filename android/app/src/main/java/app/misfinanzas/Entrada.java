package app.misfinanzas;

import android.net.Uri;

import com.google.androidbrowserhelper.trusted.LauncherActivity;

/** Abre Mis Finanzas a pantalla completa. Lo que va después de # no llega a ningún servidor. */
public class Entrada extends LauncherActivity {
    static final String SITIO = "https://hectormontiel.github.io/finance-app/";

    @Override protected Uri getLaunchingUrl() {
        String abrir = getIntent().getStringExtra("abrir");
        return Uri.parse(SITIO + (abrir == null ? "" : "?abrir=" + Uri.encode(abrir)) + "#apk=" + BuildConfig.VERSION_CODE + "&n=" + Datos.pase(this) + "&c=" + (Conectar.permiso(this) && Datos.conectado(this) ? 1 : 0));
    }
}
