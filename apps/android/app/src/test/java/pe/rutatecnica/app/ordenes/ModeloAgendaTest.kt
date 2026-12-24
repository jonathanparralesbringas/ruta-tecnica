package pe.rutatecnica.app.ordenes

import java.time.Instant
import java.time.LocalDate
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.setMain
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import pe.rutatecnica.app.datos.OrdenAgenda
import pe.rutatecnica.app.red.ApiOrdenes
import pe.rutatecnica.app.red.ErrorApi
import pe.rutatecnica.app.red.TipoErrorApi
import pe.rutatecnica.app.ui.ModeloAgenda

@OptIn(ExperimentalCoroutinesApi::class)
class ModeloAgendaTest {
    private class Api : ApiOrdenes {
        var ordenes = listOf(orden("a", 1, "2027-01-04T15:00:00Z"), orden("b", 2, "2027-01-04T16:00:00Z"))
        var error: ErrorApi? = null
        val pedidos = mutableListOf<Instant>()
        override suspend fun agenda(accessToken: String, desde: Instant, hasta: Instant): List<OrdenAgenda> {
            pedidos += desde
            error?.let { throw it }
            return ordenes
        }
    }

    private val api = Api()
    private val hoy = LocalDate.of(2027, 1, 4)
    private fun modelo() = ModeloAgenda(ServicioOrdenes({ "t" }, api) { java.time.ZoneOffset.UTC }, { hoy })

    @Before fun antes() = Dispatchers.setMain(UnconfinedTestDispatcher())

    @After fun despues() = Dispatchers.resetMain()

    @Test fun `al abrir carga la agenda de hoy`() {
        val m = modelo()
        val e = m.estado.value
        assertEquals(hoy, e.dia)
        assertFalse(e.cargando)
        assertTrue(e.cargado)
        assertEquals(listOf("a", "b"), e.ordenes.map { it.id })
    }

    @Test fun `cambiar de dia carga ese dia y vuelve a hoy`() {
        val m = modelo()
        m.diaSiguiente()
        assertEquals(hoy.plusDays(1), m.estado.value.dia)
        assertEquals(2, api.pedidos.size)
        m.diaAnterior()
        m.diaAnterior()
        assertEquals(hoy.minusDays(1), m.estado.value.dia)
        m.irAHoy()
        assertEquals(hoy, m.estado.value.dia)
        m.irAHoy() // ya está en hoy: no vuelve a pedir
        assertEquals(5, api.pedidos.size)
    }

    @Test fun `un error se muestra y reintentar lo recupera`() {
        api.error = ErrorApi(TipoErrorApi.RED)
        val m = modelo()
        assertEquals(MensajesOrdenes.RED, m.estado.value.error)
        assertFalse(m.estado.value.cargado)
        api.error = null
        m.cargar()
        assertNull(m.estado.value.error)
        assertEquals(2, m.estado.value.ordenes.size)
    }

    @Test fun `la sesion caducada se marca para volver a entrar`() {
        api.error = ErrorApi(TipoErrorApi.SESION_CADUCADA)
        assertTrue(modelo().estado.value.sesionCaducada)
    }

    @Test fun `abrir una orden muestra el detalle y cerrarlo vuelve a la lista`() {
        val m = modelo()
        m.abrir(m.estado.value.ordenes[1])
        assertEquals("b", m.estado.value.ordenAbierta?.id)
        m.cerrarDetalle()
        assertNull(m.estado.value.ordenAbierta)
    }

    @Test fun `si la orden abierta ya no esta en la agenda (reasignada) se vuelve a la lista`() {
        val m = modelo()
        m.abrir(m.estado.value.ordenes[0])
        api.ordenes = emptyList()
        m.cargar()
        assertNull(m.estado.value.ordenAbierta)
    }
}
