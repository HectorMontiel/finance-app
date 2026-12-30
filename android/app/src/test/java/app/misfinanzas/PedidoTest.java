package app.misfinanzas;

import static org.junit.Assert.assertEquals;

import org.junit.Test;

public class PedidoTest {
    @Test public void soloHttpsNormal() {
        assertEquals("facturacion-clientes.walmart.com", Pedido.sitio("https://facturacion-clientes.walmart.com/ticket?a=|b"));
        for (String m : new String[]{null, "", "http://tienda.com", "javascript:alert(1)", "file:///a", "https://10.0.0.1/", "https://a@tienda.com/", "https://localhost/", "content://x.y/z"}) assertEquals("", Pedido.sitio(m));
    }
    @Test public void mismaCasa() {
        assertEquals("toks.com.mx", Pedido.casa("efactura.toks.com.mx"));
        assertEquals("walmart.com", Pedido.casa("facturacion-clientes.walmart.com"));
        assertEquals("pos.mx", Pedido.casa("www.pos.mx"));
        assertEquals("anuncio.com.mx", Pedido.casa("anuncio.com.mx"));
    }
}
