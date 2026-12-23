package app.misfinanzas;

import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class FiltroTest {
    private static boolean b(String t, String x) { return Filtro.esCobro(false, t, x); }
    private static boolean w(String t, String x) { return Filtro.esCobro(true, t, x); }

    @Test public void dejaPasarCobros() {
        assertTrue(b("Banamex", "Retiro/Compra NOVIBET - JOY BANAMEX ADICIONAL 731 monto $ 50.00 el 23/12/26"));
        assertTrue(b("Compra aprobada", "Compra de $120.00 en OXXO con tu tarjeta terminación 1234"));
        assertTrue(b("Mercado Pago", "Pagaste $ 89 a Farmacia"));
        assertTrue(b("BBVA", "Compra rechazada por $900.00"));
        assertTrue(w("OXXO", "$82.50 con BBVA •••• 1234"));
        assertTrue(w("OXXO", "MXN 82.50"));
    }
    @Test public void loDemasNoSale() {
        assertFalse(b("BBVA", "Tu código es 123456 para autorizar la compra de $900.00"));
        assertFalse(b("Banco", "NIP dinámico para tu compra de $10.00. No lo compartas"));
        assertFalse(b("WhatsApp", "¿Vamos a la compra?"));
        assertFalse(b("Banco", "Tienes un préstamo de $50,000 listo"));
        assertFalse(w("Google", "Tu pedido llega hoy"));
        assertFalse(w("Tarjeta agregada", "Ya puedes pagar con tu teléfono"));
    }
}
