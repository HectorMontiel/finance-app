package app.misfinanzas;

import java.util.LinkedHashMap;
import java.util.Map;

/** Apps cuyos avisos se leen sin preguntar. Las demás sólo si la persona las enciende. */
final class Bancos {
    static final Map<String, String> CONOCIDOS = new LinkedHashMap<>();
    static {
        CONOCIDOS.put("com.google.android.apps.walletnfcrel", "Google Wallet");
        CONOCIDOS.put("com.google.android.gms", "Pagos de Google");
        CONOCIDOS.put("com.samsung.android.spay", "Samsung Wallet");
        CONOCIDOS.put("com.bancomer.mbanking", "BBVA");
        CONOCIDOS.put("mx.bancosantander.supermovil", "Santander");
        CONOCIDOS.put("com.citibanamex.banamexmobile", "Banamex");
        CONOCIDOS.put("com.nu.production", "Nu");
        CONOCIDOS.put("com.mercadopago.wallet", "Mercado Pago");
        CONOCIDOS.put("org.microemu.android.model.common.VTUserApplicationBNRTMB", "Banorte");
        CONOCIDOS.put("mx.hsbc.hsbcmexico", "HSBC");
        CONOCIDOS.put("com.scotiabankmx.scotiamovil", "Scotiabank");
        CONOCIDOS.put("mx.com.bancoazteca.bazdigitalmovil", "Banco Azteca");
        CONOCIDOS.put("mx.klar.app", "Klar");
        CONOCIDOS.put("ai.powerup.stori", "Stori");
        CONOCIDOS.put("dif.tech.plata", "Plata");
        CONOCIDOS.put("ar.com.bancar.uala", "Ualá");
        CONOCIDOS.put("com.banregio.hey", "Hey Banco");
        CONOCIDOS.put("com.cloudsourceit.banregio", "Banregio");
        CONOCIDOS.put("com.didiglobal.cashloan", "DiDi");
        CONOCIDOS.put("com.pagopopmobile", "Spin by OXXO");
        CONOCIDOS.put("mx.com.miapp", "BanCoppel");
        CONOCIDOS.put("com.inbursa.client", "Inbursa");
        CONOCIDOS.put("com.americanexpress.android.acctsvcs.mx", "Amex");
        CONOCIDOS.put("com.revolut.revolut", "Revolut");
        CONOCIDOS.put("mx.openbank.modelbank", "Openbank");
        CONOCIDOS.put("mx.vexi.appmovil", "Vexi");
    }
    /** Carteras: su aviso trae comercio y monto, sin la palabra «compra». */
    static boolean cartera(String app) {
        return "com.google.android.apps.walletnfcrel".equals(app) || "com.google.android.gms".equals(app) || "com.samsung.android.spay".equals(app);
    }
    private Bancos() {}
}
