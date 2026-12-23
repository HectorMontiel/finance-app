package app.misfinanzas;

import java.util.regex.Pattern;

/** Decide, dentro del teléfono, si un aviso habla de un cobro. Lo que no pasa por aquí nunca sale. */
final class Filtro {
    private static final int I = Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE;
    private static final Pattern DINERO = Pattern.compile("(?:MXN|USD|EUR|US\\$|MX\\$|\\$|€)\\s*\\d|\\d[.,]\\d{2}\\s*(?:MXN|USD|EUR|pesos|€)", I);
    private static final Pattern CODIGO = Pattern.compile("c[oó]digo|\\bcode\\b|\\btoken\\b|\\bnip\\b|\\botp\\b|contrase|clave (?:de|din[aá]mica|temporal)|no (?:lo |la )?compartas", I);
    private static final Pattern COBRO = Pattern.compile("compra|cargo|consumo|pagaste|retir|cobro|domicilia|\\bpago\\b|rechazad|declinad", I);
    private static final Pattern CARTERA = Pattern.compile("(?:\\$|€|MXN|USD|EUR)[^\\n]{0,24}(?:\\b(?:con|with|en)\\b|[•*]{2,})|[•*]{2,}\\s*\\d{4}|^\\s*(?:MXN|USD|MX\\$|\\$)\\s*[\\d.,]+\\s*$", I | Pattern.MULTILINE);

    static boolean esCobro(boolean cartera, String titulo, String texto) {
        String t = (titulo == null ? "" : titulo) + "\n" + (texto == null ? "" : texto);
        if (t.length() > 1500 || CODIGO.matcher(t).find() || !DINERO.matcher(t).find()) return false;
        return COBRO.matcher(t).find() || (cartera && CARTERA.matcher(t).find());
    }
    private Filtro() {}
}
