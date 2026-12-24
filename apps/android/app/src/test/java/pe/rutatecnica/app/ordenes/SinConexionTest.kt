package pe.rutatecnica.app.ordenes

import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import pe.rutatecnica.app.datos.EstadoOrden
import pe.rutatecnica.app.datos.Material
import pe.rutatecnica.app.datos.OrdenAgenda
import pe.rutatecnica.app.datos.PasoOrden
import pe.rutatecnica.app.datos.ResultadoPaso
import pe.rutatecnica.app.red.ApiOrdenes
import pe.rutatecnica.app.red.ErrorApi
import pe.rutatecnica.app.red.TipoErrorApi
import pe.rutatecnica.app.ui.ModeloAgenda
import pe.rutatecnica.app.ui.ModeloDetalle

/** Copia local en memoria: se comporta como la base de SQLite del teléfono. */
internal class AlmacenEnMemoria : AlmacenLocal {
    val filas = linkedMapOf<String, OrdenAgenda>()
    val detalles = linkedMapOf<String, DetalleLocal>()
    var ventana: VentanaLocal? = null
    var fallar = false

    override suspend fun reemplazarVentana(desde: Instant, hasta: Instant, ordenes: List<OrdenAgenda>, detalles: Map<String, DetalleLocal>, ahora: Instant) {
        filas.clear(); this.detalles.clear()
        ordenes.forEach { filas[it.id] = it }
        this.detalles.putAll(detalles)
        ventana = VentanaLocal(desde, hasta, ahora)
    }
    override suspend fun ordenes(desde: Instant, hasta: Instant): List<OrdenAgenda> {
        if (fallar) error("disco")
        return filas.values.filter { it.programadaPara >= desde && it.programadaPara < hasta }.sortedBy { it.programadaPara }
    }
    override suspend fun ventana() = ventana
    override suspend fun actualizarOrdenes(ordenes: List<OrdenAgenda>) { ordenes.forEach { filas[it.id] = it } }
    override suspend fun orden(ordenId: String) = filas[ordenId]
    override suspend fun detalle(ordenId: String) = detalles[ordenId]
    override suspend fun guardarDetalle(ordenId: String, detalle: DetalleLocal) { detalles[ordenId] = detalle }
    override suspend fun borrarTodo() { filas.clear(); detalles.clear(); ventana = null }
}

private class OrdenesFalsas(var ordenes: List<OrdenAgenda> = emptyList(), var error: ErrorApi? = null) : ApiOrdenes {
    var llamadas = 0
    override suspend fun agenda(accessToken: String, desde: Instant, hasta: Instant): List<OrdenAgenda> {
        llamadas++
        error?.let { throw it }
        return ordenes.filter { it.programadaPara >= desde && it.programadaPara < hasta }
    }
}

@OptIn(ExperimentalCoroutinesApi::class)
class SinConexionTest {
    private val zona = ZoneId.of("America/Lima")
    private val hoy = LocalDate.of(2027, 1, 4)
    private val almacen = AlmacenEnMemoria()
    private val apiOrdenes = OrdenesFalsas()
    private val apiEjecucion = EjecucionFalsa()
    private val o1 = orden("o1", 1, "2027-01-04T14:00:00Z")
    private val o2 = orden("o2", 2, "2027-01-05T15:00:00Z")
    private val o3 = orden("o3", 3, "2027-01-06T15:00:00Z")
    private val o4 = orden("o4", 4, "2027-01-07T15:00:00Z") // fuera de los 3 días
    private var ahora = Instant.parse("2027-01-04T13:00:00Z")

    @Before fun antes() = Dispatchers.setMain(UnconfinedTestDispatcher())

    @After fun despues() = Dispatchers.resetMain()

    private fun sinc() = Sincronizador({ "t" }, apiOrdenes, apiEjecucion, almacen, { zona }, { hoy }, { ahora })
    private fun servicio() = ServicioOrdenes({ "t" }, apiOrdenes, almacen) { zona }

    @Test fun `sincronizar guarda hoy y dos dias mas con su checklist`() = runTest {
        apiOrdenes.ordenes = listOf(o1, o2, o3, o4)
        assertTrue(sinc().sincronizar())
        assertEquals(listOf("o1", "o2", "o3"), almacen.filas.keys.toList())
        assertEquals(3, almacen.detalles.size)
        assertEquals(1, almacen.detalle("o1")!!.pasos.size)
        assertEquals(ahora, almacen.ventana!!.sincronizadoEn)
    }

    @Test fun `si falla a medias no toca la copia anterior`() = runTest {
        apiOrdenes.ordenes = listOf(o1)
        sinc().sincronizar(forzar = true)
        apiOrdenes.ordenes = listOf(o1, o2)
        apiEjecucion.error = ErrorApi(TipoErrorApi.RED)
        assertFalse(sinc().sincronizar(forzar = true))
        assertEquals(listOf("o1"), almacen.filas.keys.toList())
    }

    @Test fun `no sincroniza dos veces seguidas salvo que se fuerce`() = runTest {
        val s = sinc()
        assertTrue(s.sincronizar())
        val llamadas = apiOrdenes.llamadas
        assertFalse(s.sincronizar())
        assertEquals(llamadas, apiOrdenes.llamadas)
        ahora = ahora.plusSeconds(120)
        assertTrue(s.sincronizar())
        assertTrue(s.sincronizar(forzar = true))
    }

    @Test fun `sin internet la agenda sale de la copia y dice de cuando es`() = runTest {
        apiOrdenes.ordenes = listOf(o1, o2, o3)
        sinc().sincronizar()
        apiOrdenes.error = ErrorApi(TipoErrorApi.RED)
        val r = servicio().agenda(hoy.plusDays(1)) as ResultadoAgenda.Exito
        assertEquals(listOf("o2"), r.ordenes.map { it.id })
        assertEquals(ahora, r.datosDe)
    }

    @Test fun `con internet no hay datosDe y la copia se pone al dia`() = runTest {
        apiOrdenes.ordenes = listOf(o1)
        sinc().sincronizar()
        apiOrdenes.ordenes = listOf(o1.copy(estado = EstadoOrden.EN_EJECUCION))
        val r = servicio().agenda(hoy) as ResultadoAgenda.Exito
        assertNull(r.datosDe)
        assertEquals(EstadoOrden.EN_EJECUCION, almacen.filas["o1"]!!.estado)
    }

    @Test fun `sin internet un dia fuera de la copia avisa en vez de mostrar vacio`() = runTest {
        apiOrdenes.ordenes = listOf(o1)
        sinc().sincronizar()
        apiOrdenes.error = ErrorApi(TipoErrorApi.RED)
        assertEquals(MensajesOrdenes.FUERA_DE_COPIA, (servicio().agenda(hoy.plusDays(5)) as ResultadoAgenda.Fallo).mensaje)
        assertEquals(MensajesOrdenes.FUERA_DE_COPIA, (servicio().agenda(hoy.minusDays(1)) as ResultadoAgenda.Fallo).mensaje)
    }

    @Test fun `sin internet y sin copia es el error de siempre`() = runTest {
        apiOrdenes.error = ErrorApi(TipoErrorApi.RED)
        assertEquals(MensajesOrdenes.RED, (servicio().agenda(hoy) as ResultadoAgenda.Fallo).mensaje)
    }

    @Test fun `una copia ilegible tampoco rompe la agenda`() = runTest {
        apiOrdenes.ordenes = listOf(o1)
        sinc().sincronizar()
        apiOrdenes.error = ErrorApi(TipoErrorApi.RED)
        almacen.fallar = true
        assertEquals(MensajesOrdenes.RED, (servicio().agenda(hoy) as ResultadoAgenda.Fallo).mensaje)
    }

    @Test fun `una sesion caducada no usa la copia`() = runTest {
        apiOrdenes.ordenes = listOf(o1)
        sinc().sincronizar()
        apiOrdenes.error = ErrorApi(TipoErrorApi.SESION_CADUCADA)
        assertTrue((servicio().agenda(hoy) as ResultadoAgenda.Fallo).sesionCaducada)
    }

    @Test fun `el modelo de la agenda muestra el aviso y sincroniza solo con internet`() {
        apiOrdenes.ordenes = listOf(o1)
        val m = ModeloAgenda(servicio(), { hoy }, sinc())
        assertNull(m.estado.value.datosDe)
        assertEquals(1, almacen.filas.size) // la sincronización corrió tras cargar
        apiOrdenes.error = ErrorApi(TipoErrorApi.RED)
        m.cargar()
        assertEquals(ahora, m.estado.value.datosDe)
        assertEquals(listOf("o1"), m.estado.value.ordenes.map { it.id })
        assertNull(m.estado.value.error)
    }

    @Test fun `el detalle sin internet muestra el checklist guardado`() {
        almacen.detalles["o1"] = DetalleLocal(
            listOf(PasoOrden("p9", 1, "Revisar válvula", true, ResultadoPaso.HECHO, null)),
            listOf(Material("m9", "Tubo", 2.0, "m")),
        )
        apiEjecucion.error = ErrorApi(TipoErrorApi.RED)
        val m = ModeloDetalle(ServicioEjecucion({ "t" }, apiEjecucion, almacen), "o1", "e1", "u1", null, {}, { it }, Dispatchers.Unconfined)
        val e = m.estado.value
        assertTrue(e.sinConexion)
        assertNull(e.error)
        assertEquals("Revisar válvula", e.pasos.single().descripcion)
        assertEquals("Tubo", e.materiales.single().nombre)
        // y guardar sigue pidiendo internet
        m.marcarPaso(e.pasos[0], ResultadoPaso.NO_APLICA)
        assertEquals(MensajesEjecucion.RED, m.estado.value.error)
    }

    @Test fun `sin internet y sin copia el detalle muestra el error`() {
        apiEjecucion.error = ErrorApi(TipoErrorApi.RED)
        val m = ModeloDetalle(ServicioEjecucion({ "t" }, apiEjecucion, almacen), "o1", "e1", "u1", null, {}, { it }, Dispatchers.Unconfined)
        assertFalse(m.estado.value.sinConexion)
        assertEquals(MensajesEjecucion.RED, m.estado.value.error)
    }

    @Test fun `lo que se marca con internet queda en la copia`() {
        val m = ModeloDetalle(ServicioEjecucion({ "t" }, apiEjecucion, almacen), "o1", "e1", "u1", null, {}, { it }, Dispatchers.Unconfined)
        m.marcarPaso(m.estado.value.pasos[0], ResultadoPaso.HECHO)
        assertEquals(ResultadoPaso.HECHO, almacen.detalles["o1"]!!.pasos[0].resultado)
        m.agregarMaterial("Cinta", "1", "u")
        assertEquals("Cinta", almacen.detalles["o1"]!!.materiales.single().nombre)
    }

    @Test fun `borrar todo deja la copia vacia`() = runTest {
        apiOrdenes.ordenes = listOf(o1)
        sinc().sincronizar()
        almacen.borrarTodo()
        assertNull(almacen.ventana())
        assertNotNull(almacen.filas.isEmpty())
    }
}
