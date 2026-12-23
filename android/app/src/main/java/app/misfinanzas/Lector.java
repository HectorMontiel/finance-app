package app.misfinanzas;

import android.app.Notification;
import android.os.Bundle;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;

import org.json.JSONException;
import org.json.JSONObject;

import java.util.Set;
import java.util.UUID;

/** Lee los avisos de tus bancos. Todo lo que no sea un cobro se descarta aquí mismo. */
public class Lector extends NotificationListenerService {
    @Override public void onListenerConnected() {
        // Avisos que llegaron mientras el teléfono tenía dormido el servicio.
        try { for (StatusBarNotification n : getActiveNotifications()) revisar(n); } catch (RuntimeException e) { /* el sistema aún no está listo */ }
        Envio.programar(this);
    }
    @Override public void onListenerDisconnected() { requestRebind(new android.content.ComponentName(this, Lector.class)); }
    @Override public void onNotificationPosted(StatusBarNotification n) { revisar(n); }
    @Override public void onNotificationRemoved(StatusBarNotification n) {
        String p = n.getKey() + "|";
        Set<String> s = Datos.conjunto(this, "hechos");
        if (s.removeIf(x -> x.startsWith(p))) Datos.de(this).edit().putStringSet("hechos", s).apply();
    }

    private void revisar(StatusBarNotification n) {
        if (!Datos.conectado(this) || getPackageName().equals(n.getPackageName())) return;
        Notification a = n.getNotification();
        if ((a.flags & Notification.FLAG_GROUP_SUMMARY) != 0 || n.isOngoing()) return;
        Bundle e = a.extras;
        String app = n.getPackageName(), titulo = texto(e, Notification.EXTRA_TITLE), cuerpo = texto(e, Notification.EXTRA_BIG_TEXT);
        if (cuerpo.isEmpty()) cuerpo = texto(e, Notification.EXTRA_TEXT);
        if (!Filtro.esCobro(Bancos.cartera(app), titulo, cuerpo)) return;
        if (!Datos.lee(this, app)) { if (!Bancos.CONOCIDOS.containsKey(app)) Datos.vista(this, app); return; }
        // El mismo aviso puede repintarse varias veces: cuenta una sola.
        String hecho = n.getKey() + "|" + (titulo + cuerpo).hashCode();
        Set<String> s = Datos.conjunto(this, "hechos");
        if (!s.add(hecho)) return;
        if (s.size() > 300) { s.clear(); s.add(hecho); }
        Datos.de(this).edit().putStringSet("hechos", s).apply();
        try {
            Datos.agregar(this, new JSONObject().put("id", UUID.randomUUID().toString()).put("app", app).put("banco", Bancos.CONOCIDOS.getOrDefault(app, ""))
                .put("titulo", titulo).put("texto", cuerpo).put("cuando", n.getPostTime()));
        } catch (JSONException x) { return; }
        Envio.ahora(this);
    }
    private static String texto(Bundle e, String k) { CharSequence c = e.getCharSequence(k); return c == null ? "" : c.toString().trim(); }
}
