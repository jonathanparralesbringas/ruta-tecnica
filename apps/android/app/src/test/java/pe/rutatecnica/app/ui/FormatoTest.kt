package pe.rutatecnica.app.ui

import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import org.junit.Assert.assertEquals
import org.junit.Test

class FormatoTest {
    private val lima = ZoneId.of("America/Lima")
    private val hoy = LocalDate.of(2027, 1, 4)

    @Test fun `la hora se muestra en la zona del telefono con 24 horas`() {
        assertEquals("09:30", Formato.hora(Instant.parse("2027-01-04T14:30:00Z"), lima))
        assertEquals("21:05", Formato.hora(Instant.parse("2027-01-05T02:05:00Z"), lima))
    }

    @Test fun `hoy, manana y ayer tienen nombre propio y el resto se escribe en espanol`() {
        assertEquals("Hoy", Formato.dia(hoy, hoy))
        assertEquals("Mañana", Formato.dia(hoy.plusDays(1), hoy))
        assertEquals("Ayer", Formato.dia(hoy.minusDays(1), hoy))
        assertEquals("Viernes 8 de enero", Formato.dia(hoy.plusDays(4), hoy))
        assertEquals("Lunes 4 de enero", Formato.diaLargo(hoy))
    }
}
