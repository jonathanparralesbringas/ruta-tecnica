package pe.rutatecnica.app.ordenes

import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import pe.rutatecnica.app.datos.EstadoOrden
import pe.rutatecnica.app.datos.OrdenAgenda
import pe.rutatecnica.app.datos.Prioridad
import pe.rutatecnica.app.datos.Sitio
import pe.rutatecnica.app.red.ApiOrdenes
import pe.rutatecnica.app.red.ErrorApi
import pe.rutatecnica.app.red.TipoErrorApi

internal fun orden(id: String, numero: Long, hora: String, estado: EstadoOrden = EstadoOrden.ASIGNADA) = OrdenAgenda(
    id, numero, estado, Prioridad.NORMAL, Instant.parse(hora), null, null, "Cliente $numero", null,
    Sitio("Sede", "Av. X 1", null, null, null, null, null), null,
)

private class ApiFalsa(var respuesta: List<OrdenAgenda> = emptyList(), var error: ErrorApi? = null) : ApiOrdenes {
    var tokenRecibido: String? = null
    var desde: Instant? = null
    var hasta: Instant? = null
    override suspend fun agenda(accessToken: String, desde: Instant, hasta: Instant): List<OrdenAgenda> {
        tokenRecibido = accessToken
        this.desde = desde
        this.hasta = hasta
        error?.let { throw it }
        return respuesta
    }
}

class ServicioOrdenesTest {
    private val lima = ZoneId.of("America/Lima") // UTC-5 todo el año
    private val api = ApiFalsa()
    private var token: suspend () -> String = { "token-vigente" }
    private fun servicio() = ServicioOrdenes({ token() }, api) { lima }

    @Test fun `pide el dia completo en la zona del telefono con un token vigente`() = runTest {
        servicio().agenda(LocalDate.of(2027, 1, 4))
        assertEquals("token-vigente", api.tokenRecibido)
        assertEquals(Instant.parse("2027-01-04T05:00:00Z"), api.desde) // medianoche de Lima
        assertEquals(Instant.parse("2027-01-05T05:00:00Z"), api.hasta)
    }

    @Test fun `el dia dura lo que dura en la zona aunque cambie la hora`() = runTest {
        val nueva = ZoneId.of("America/New_York")
        ServicioOrdenes({ "t" }, api) { nueva }.agenda(LocalDate.of(2027, 3, 14)) // el día que adelantan el reloj
        assertEquals(23L * 3600, api.hasta!!.epochSecond - api.desde!!.epochSecond)
    }

    @Test fun `ordena por hora y luego por numero aunque el servidor no lo haga`() = runTest {
        api.respuesta = listOf(
            orden("c", 3, "2027-01-04T20:00:00Z"),
            orden("b", 2, "2027-01-04T15:00:00Z"),
            orden("a", 1, "2027-01-04T15:00:00Z"),
        )
        val r = servicio().agenda(LocalDate.of(2027, 1, 4)) as ResultadoAgenda.Exito
        assertEquals(listOf("a", "b", "c"), r.ordenes.map { it.id })
    }

    @Test fun `un dia sin ordenes es una lista vacia, no un error`() = runTest {
        val r = servicio().agenda(LocalDate.of(2027, 1, 4))
        assertEquals(ResultadoAgenda.Exito(emptyList()), r)
    }

    @Test fun `sin internet da un mensaje de red que permite reintentar`() = runTest {
        api.error = ErrorApi(TipoErrorApi.RED)
        val r = servicio().agenda(LocalDate.of(2027, 1, 4)) as ResultadoAgenda.Fallo
        assertEquals(MensajesOrdenes.RED, r.mensaje)
        assertFalse(r.sesionCaducada)
    }

    @Test fun `si la sesion caduco lo dice para volver a iniciar sesion`() = runTest {
        api.error = ErrorApi(TipoErrorApi.SESION_CADUCADA)
        assertTrue((servicio().agenda(LocalDate.of(2027, 1, 4)) as ResultadoAgenda.Fallo).sesionCaducada)
    }

    @Test fun `si no se puede renovar el token tampoco se llama al servidor`() = runTest {
        token = { throw ErrorApi(TipoErrorApi.SESION_CADUCADA) }
        val r = servicio().agenda(LocalDate.of(2027, 1, 4)) as ResultadoAgenda.Fallo
        assertTrue(r.sesionCaducada)
        assertEquals(null, api.tokenRecibido)
    }

    @Test fun `un error raro del servidor da un mensaje neutro`() = runTest {
        api.error = ErrorApi(TipoErrorApi.OTRO, "HTTP 500")
        assertEquals(MensajesOrdenes.DESCONOCIDO, (servicio().agenda(LocalDate.of(2027, 1, 4)) as ResultadoAgenda.Fallo).mensaje)
    }
}
