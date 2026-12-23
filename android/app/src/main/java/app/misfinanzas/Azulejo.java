package app.misfinanzas;

import android.annotation.SuppressLint;
import android.content.Intent;
import android.os.Build;
import android.service.quicksettings.TileService;

/** «Agregar gasto» en los ajustes rápidos, junto al wifi. */
public class Azulejo extends TileService {
    @SuppressLint({"StartActivityAndCollapseDeprecated", "deprecation"})
    @Override public void onClick() {
        if (Build.VERSION.SDK_INT >= 34) startActivityAndCollapse(Botones.abrir(this, "gasto", 4));
        else startActivityAndCollapse(new Intent(this, Entrada.class).putExtra("abrir", "gasto").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
    }
}
