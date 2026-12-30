package app.misfinanzas;

import java.net.URI;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;

/** Reglas de qué página se puede abrir y en cuáles se escriben los datos solos. Sin Android, para probarlas aparte. */
final class Pedido {
    private static final Set<String> SEGUNDOS = new HashSet<>(Arrays.asList("com", "org", "gob", "net", "edu", "co"));

    /** El nombre del sitio si la dirección es https normal; si no, vacío. */
    static String sitio(String url) {
        try {
            URI u = new URI(url == null ? "" : url.replaceAll("[#?].*$", ""));
            String h = u.getHost();
            return "https".equalsIgnoreCase(u.getScheme()) && h != null && h.contains(".") && u.getUserInfo() == null && !h.matches("[0-9.]+") ? h.toLowerCase() : "";
        } catch (java.net.URISyntaxException e) { return ""; }
    }

    /** facturacion.tienda.com.mx y www.tienda.com.mx son la misma casa; tienda.com.mx y anuncio.com.mx no. */
    static String casa(String sitio) {
        String[] p = sitio.split("\\.");
        int n = p.length >= 3 && p[p.length - 1].length() == 2 && SEGUNDOS.contains(p[p.length - 2]) ? 3 : 2;
        return String.join(".", Arrays.copyOfRange(p, Math.max(0, p.length - n), p.length));
    }
    private Pedido() {}
}
