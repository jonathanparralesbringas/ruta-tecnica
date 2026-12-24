package pe.rutatecnica.app.ordenes

import org.junit.Assert.assertEquals
import org.junit.Test

class CompresionFotoTest {
    @Test fun `una foto de camara de 4000 x 3000 baja a 1600 de lado largo sin deformarse`() {
        assertEquals(1600 to 1200, CompresionFoto.tamanoFinal(4000, 3000))
        assertEquals(1200 to 1600, CompresionFoto.tamanoFinal(3000, 4000))
    }

    @Test fun `una imagen chica no se agranda`() {
        assertEquals(800 to 600, CompresionFoto.tamanoFinal(800, 600))
        assertEquals(1600 to 1000, CompresionFoto.tamanoFinal(1600, 1000))
    }

    @Test fun `el muestreo solo reduce mientras quede al menos el tamano pedido`() {
        assertEquals(1, CompresionFoto.muestreo(1600, 1200))
        assertEquals(1, CompresionFoto.muestreo(3000, 2000))
        assertEquals(2, CompresionFoto.muestreo(4000, 3000))
        assertEquals(4, CompresionFoto.muestreo(8000, 6000))
    }
}
