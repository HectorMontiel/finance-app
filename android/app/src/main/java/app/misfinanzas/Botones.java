package app.misfinanzas;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.widget.RemoteViews;

/** Widget: tres botones en la pantalla de inicio. */
public class Botones extends AppWidgetProvider {
    static PendingIntent abrir(Context c, String que, int n) {
        Intent i = new Intent(c, Entrada.class).setAction("abrir." + que).putExtra("abrir", que).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return PendingIntent.getActivity(c, n, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
    @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.botones);
        v.setOnClickPendingIntent(R.id.gasto, abrir(c, "gasto", 1));
        v.setOnClickPendingIntent(R.id.alcanza, abrir(c, "alcanza", 2));
        v.setOnClickPendingIntent(R.id.pregunta, abrir(c, "tarjeta", 3));
        m.updateAppWidget(ids, v);
    }
}
