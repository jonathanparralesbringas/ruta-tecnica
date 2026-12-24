package pe.rutatecnica.app.ordenes

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import pe.rutatecnica.app.datos.Sitio

class ContactoTest {
    private fun sitio(lat: Double? = null, lon: Double? = null, dir: String? = null) =
        Sitio("Sede Central", dir, null, lat, lon, null, null)

    @Test fun `el telefono se limpia de espacios y guiones y conserva el mas inicial`() {
        assertEquals("987654321", Contacto.telefonoLimpio(" 987 654-321 "))
        assertEquals("+51987654321", Contacto.telefonoLimpio("+51 (987) 654 321"))
        assertEquals("014567890", Contacto.telefonoLimpio("01-456 7890"))
    }

    @Test fun `un texto que no parece telefono se rechaza`() {
        assertNull(Contacto.telefonoLimpio(null))
        assertNull(Contacto.telefonoLimpio("   "))
        assertNull(Contacto.telefonoLimpio("sin número"))
        assertNull(Contacto.telefonoLimpio("123"))
    }

    @Test fun `llamar abre el marcador con el numero limpio`() {
        assertEquals("tel:+51987654321", Contacto.uriLlamada("+51 987 654 321"))
        assertNull(Contacto.uriLlamada("abc"))
    }

    @Test fun `con coordenadas la ruta usa la ubicacion exacta y el nombre del sitio`() {
        assertEquals("geo:-12.05,-77.04?q=-12.05,-77.04(Sede%20Central)", Contacto.uriMapa(sitio(-12.05, -77.04, "Av. X 1")))
        assertEquals("https://www.google.com/maps/dir/?api=1&destination=-12.05,-77.04", Contacto.uriMapaWeb(sitio(-12.05, -77.04)))
    }

    @Test fun `sin coordenadas usa la direccion escrita bien codificada`() {
        val s = sitio(dir = " Av. Los Álamos 123 & Jr. Sol, Lima ")
        assertEquals("geo:0,0?q=Av.%20Los%20%C3%81lamos%20123%20%26%20Jr.%20Sol%2C%20Lima", Contacto.uriMapa(s))
        assertTrue(Contacto.uriMapaWeb(s)!!.endsWith("destination=Av.%20Los%20%C3%81lamos%20123%20%26%20Jr.%20Sol%2C%20Lima"))
    }

    @Test fun `coordenadas fuera de rango o incompletas se ignoran y se usa la direccion`() {
        assertTrue(Contacto.uriMapa(sitio(95.0, -77.0, "Av. X"))!!.startsWith("geo:0,0?q="))
        assertTrue(Contacto.uriMapa(sitio(-12.0, null, "Av. X"))!!.startsWith("geo:0,0?q="))
    }

    @Test fun `sin coordenadas ni direccion no hay ruta`() {
        val s = sitio(dir = "  ")
        assertFalse(Contacto.puedeIr(s))
        assertNull(Contacto.uriMapa(s))
        assertNull(Contacto.uriMapaWeb(s))
        assertTrue(Contacto.puedeIr(sitio(-12.0, -77.0)))
    }
}
