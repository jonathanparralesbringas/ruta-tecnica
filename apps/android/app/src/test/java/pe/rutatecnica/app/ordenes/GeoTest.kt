package pe.rutatecnica.app.ordenes

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import pe.rutatecnica.app.datos.Sitio

class GeoTest {
    @Test fun `el mismo punto esta a cero metros`() {
        assertEquals(0, Geo.distanciaMetros(-12.0464, -77.0428, -12.0464, -77.0428))
    }

    @Test fun `un grado de latitud son unos 111 km y la distancia es simetrica`() {
        val d = Geo.distanciaMetros(0.0, 0.0, 1.0, 0.0)
        assertTrue(d in 111_000..111_400)
        assertEquals(Geo.distanciaMetros(-12.0464, -77.0428, -12.05, -77.04), Geo.distanciaMetros(-12.05, -77.04, -12.0464, -77.0428))
    }

    @Test fun `coincide con el calculo de la base de datos para dos puntos de Lima`() {
        // La función SQL distancia_metros da 513 para este par (la misma fórmula, el mismo radio).
        assertTrue(Geo.distanciaMetros(-12.0464, -77.0428, -12.05, -77.04) in 480..560)
    }

    @Test fun `el limite son 200 m, 200 esta en rango y 201 no`() {
        assertFalse(Geo.fueraDeRango(200))
        assertTrue(Geo.fueraDeRango(201))
    }

    @Test fun `sin coordenadas del sitio no hay distancia`() {
        val sin = Sitio("Sede", "Av. X 1", null, null, null, null, null)
        assertNull(Geo.distanciaAlSitio(Ubicacion(-12.0, -77.0), sin))
        assertNull(Geo.distanciaAlSitio(Ubicacion(-12.0, -77.0), sin.copy(latitud = -12.0)))
        assertEquals(0, Geo.distanciaAlSitio(Ubicacion(-12.0, -77.0), sin.copy(latitud = -12.0, longitud = -77.0)))
    }
}
