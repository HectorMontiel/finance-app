package app.misfinanzas;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.IOException;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Manda los pagos en orden. Sin internet se quedan guardados y salen solos cuando regresa. */
public class Envio extends JobService {
    private static final ExecutorService HILO = Executors.newSingleThreadExecutor();

    static void ahora(Context c) {
        Context a = c.getApplicationContext();
        HILO.execute(() -> { if (!vaciar(a)) programar(a); });
    }
    static void programar(Context c) {
        if (Datos.cola(c).length() == 0) return;
        c.getSystemService(JobScheduler.class).schedule(new JobInfo.Builder(1, new ComponentName(c, Envio.class))
            .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPersisted(true).setBackoffCriteria(30_000, JobInfo.BACKOFF_POLICY_EXPONENTIAL).build());
    }
    @Override public boolean onStartJob(JobParameters p) {
        HILO.execute(() -> jobFinished(p, !vaciar(getApplicationContext())));
        return true;
    }
    @Override public boolean onStopJob(JobParameters p) { return true; }

    /** true si ya no queda nada por enviar (o ya no sirve reintentar). */
    private static boolean vaciar(Context c) {
        while (true) {
            JSONArray a = Datos.cola(c);
            if (a.length() == 0 || !Datos.conectado(c)) return true;
            JSONObject x = a.optJSONObject(0);
            try {
                int r = mandar(c, x);
                Datos.de(c).edit().putBoolean("vencido", r == 401).apply();
                if (r == 401) return true; // enlace renovado: se guarda la fila hasta que conectes otra vez
                if (r == 429 || r >= 500) return false;
                Datos.quitarPrimero(c, x.optString("id"));
                if (r == 200) Datos.de(c).edit().putLong("ultimo", System.currentTimeMillis()).apply();
            } catch (IOException e) { return false; }
        }
    }
    private static int mandar(Context c, JSONObject x) throws IOException {
        HttpURLConnection h = (HttpURLConnection) new URL(Datos.servidor(c) + "?k=" + Datos.clave(c)).openConnection();
        try {
            h.setRequestMethod("POST"); h.setConnectTimeout(15_000); h.setReadTimeout(25_000); h.setDoOutput(true);
            h.setRequestProperty("Content-Type", "application/json");
            try (OutputStream o = h.getOutputStream()) { o.write(x.toString().getBytes(StandardCharsets.UTF_8)); }
            return h.getResponseCode();
        } finally { h.disconnect(); }
    }
}
