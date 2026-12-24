package pe.rutatecnica.app.ordenes

import java.time.Instant
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import pe.rutatecnica.app.datos.EstadoOrden
import pe.rutatecnica.app.datos.Material
import pe.rutatecnica.app.datos.PasoOrden
import pe.rutatecnica.app.datos.Prioridad
import pe.rutatecnica.app.datos.ResultadoPaso
import pe.rutatecnica.app.datos.Sitio

class CodecLocalTest {
    @Test fun `una orden completa vuelve igual de la base local`() {
        val o = orden("o1", 7, "2027-01-04T14:00:00Z", EstadoOrden.EN_EJECUCION).copy(
            prioridad = Prioridad.URGENTE,
            descripcion = "Fuga",
            observaciones = "Pedir acceso",
            clienteTelefono = "+51 999 111 222",
            sitio = Sitio("Sede", "Av. X 1", "Frente al parque", -12.0464, -77.0428, "Rosa", "999"),
            tipoServicio = "Mantenimiento",
            notasTecnico = "Cambié la válvula ñandú",
            motivoSinFirma = "No estaba",
        )
        assertEquals(o, CodecLocal.decodificarOrden(CodecLocal.codificarOrden(o)))
    }

    @Test fun `un detalle con pasos y materiales vuelve igual`() {
        val d = DetalleLocal(
            listOf(PasoOrden("p1", 1, "Revisar", true, ResultadoPaso.CON_OBSERVACION, "presión baja"), PasoOrden("p2", 2, "Probar", false, ResultadoPaso.PENDIENTE, null)),
            listOf(Material("m1", "Tubo", 2.5, "m"), Material("m2", "Cinta", 1.0, null)),
        )
        assertEquals(d, CodecLocal.decodificarDetalle(CodecLocal.codificarDetalle(d)))
    }

    @Test fun `un texto danado o con un estado desconocido se descarta sin romper`() {
        assertNull(CodecLocal.decodificarOrden("no es json"))
        assertNull(CodecLocal.decodificarDetalle("{{"))
        val raro = CodecLocal.codificarOrden(orden("o1", 1, "2027-01-04T14:00:00Z")).replace("\"asignada\"", "\"inventado\"")
        assertNull(CodecLocal.decodificarOrden(raro))
        assertEquals(Instant.parse("2027-01-04T14:00:00Z"), CodecLocal.decodificarOrden(CodecLocal.codificarOrden(orden("o1", 1, "2027-01-04T14:00:00Z")))!!.programadaPara)
    }
}
