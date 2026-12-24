package pe.rutatecnica.app.ordenes

import java.time.Instant
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import org.junit.After
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import pe.rutatecnica.app.datos.EstadoOrden
import pe.rutatecnica.app.datos.EtiquetaFoto
import pe.rutatecnica.app.datos.Material
import pe.rutatecnica.app.datos.PasoOrden
import pe.rutatecnica.app.datos.ResultadoPaso
import pe.rutatecnica.app.red.ErrorApi
import pe.rutatecnica.app.red.TipoErrorApi
import pe.rutatecnica.app.ui.ModeloDetalle
import pe.rutatecnica.app.ui.TextoSincronizacion

internal class ColaEnMemoria : ColaLocal {
    val filas = mutableListOf<Triple<String, Pendiente, Unit>>()
    private var siguiente = 1L
    override suspend fun encolar(usuario: String, operacion: Operacion): Long {
        val id = siguiente++
        filas += Triple(usuario, Pendiente(id, operacion), Unit)
        return id
    }
    override suspend fun pendientes(usuario: String) = filas.filter { it.first == usuario }.map { it.second }
    override suspend fun eliminar(id: Long) { filas.removeAll { it.second.id == id } }
    private fun cambiar(id: Long, f: (Pendiente) -> Pendiente) {
        val i = filas.indexOfFirst { it.second.id == id }
        if (i >= 0) filas[i] = filas[i].copy(second = f(filas[i].second))
    }
    override suspend fun registrarIntento(id: Long, intentos: Int, proximo: Instant?, error: String?, fallida: Boolean) =
        cambiar(id) { it.copy(intentos = intentos, proximoIntento = proximo, error = error, estado = if (fallida) EstadoPendiente.FALLIDA else EstadoPendiente.EN_COLA) }
    override suspend fun reintentar(id: Long) = cambiar(id) { it.copy(estado = EstadoPendiente.EN_COLA, intentos = 0, proximoIntento = null, error = null) }
    override suspend fun vaciar() { filas.clear() }
}

internal class ArchivosEnMemoria : ArchivosPendientes {
    val guardados = linkedMapOf<String, ByteArray>()
    override suspend fun guardar(nombre: String, bytes: ByteArray) { guardados[nombre] = bytes }
    override suspend fun leer(nombre: String) = guardados[nombre]
    override suspend fun borrar(nombre: String) { guardados.remove(nombre) }
    override suspend fun borrarTodos() { guardados.clear() }
}

@OptIn(ExperimentalCoroutinesApi::class)
class ColaTest {
    private val api = EjecucionFalsa()
    private val cola = ColaEnMemoria()
    private val archivos = ArchivosEnMemoria()
    private var ahora = Instant.parse("2027-01-04T15:00:00Z")
    private var disparos = 0
    private var ids = 0
    private val servicioCola = ServicioCola(cola, archivos, { "u1" }, { disparos++ })
    private val servicio = ServicioEjecucion({ "t" }, api, null, servicioCola, { "id${++ids}" }, { ahora })
    private val procesador = ProcesadorCola({ "t" }, api, cola, archivos, { ahora })
    private val orden = orden("o1", 1, "2027-01-04T15:00:00Z", EstadoOrden.EN_EJECUCION)
    private val paso = PasoOrden("p1", 1, "Revisar", true, ResultadoPaso.PENDIENTE, null)

    @Before fun antes() = Dispatchers.setMain(UnconfinedTestDispatcher())

    @After fun despues() = Dispatchers.resetMain()

    // ------------------------------------------------------------- guardar sin internet
    @Test fun `sin internet un cambio se guarda en la cola y se dispara el envio`() = runTest {
        api.error = ErrorApi(TipoErrorApi.RED)
        val r = servicio.marcarPaso("o1", paso, ResultadoPaso.HECHO, null) as Resultado.Ok
        assertTrue(r.pendiente)
        assertEquals(ResultadoPaso.HECHO, r.valor.resultado)
        assertEquals(1, cola.filas.size)
        assertEquals(1, disparos)
        assertEquals(1, servicioCola.resumen.value.pendientes)
    }

    @Test fun `con internet se envia directo y no queda nada en la cola`() = runTest {
        val r = servicio.guardarNotas("o1", "listo") as Resultado.Ok
        assertFalse(r.pendiente)
        assertTrue(cola.filas.isEmpty())
        assertEquals(listOf("notas:listo"), api.llamadas)
    }

    @Test fun `si ya hay cambios esperando de esa orden el nuevo entra detras aunque haya internet`() = runTest {
        api.error = ErrorApi(TipoErrorApi.RED)
        servicio.guardarNotas("o1", "primero")
        api.error = null
        val r = servicio.guardarNotas("o1", "segundo") as Resultado.Ok
        assertTrue(r.pendiente)
        assertEquals(2, cola.filas.size)
        assertTrue(api.llamadas.none { it == "notas:segundo" })
        // otra orden no espera por ésta
        assertFalse((servicio.guardarNotas("o2", "otra") as Resultado.Ok).pendiente)
    }

    @Test fun `una regla del servidor no se encola, se muestra`() = runTest {
        api.error = ErrorApi(TipoErrorApi.REGLA, "Los pasos se marcan mientras la orden está en ejecución")
        val r = servicio.marcarPaso("o1", paso, ResultadoPaso.HECHO, null)
        assertTrue(r is Resultado.Error)
        assertTrue(cola.filas.isEmpty())
    }

    @Test fun `el estado sin internet queda en la cola con la hora real y la ubicacion`() = runTest {
        api.error = ErrorApi(TipoErrorApi.RED)
        val lugar = Ubicacion(-12.05, -77.04)
        val r = servicio.avanzar(orden.copy(estado = EstadoOrden.EN_CAMINO), emptyList(), DatosAvance(ubicacion = lugar)) as Resultado.Ok
        assertTrue(r.pendiente)
        val op = cola.filas.single().second.operacion as Operacion.CambiarEstado
        assertEquals(EstadoOrden.EN_EJECUCION, op.destino)
        assertEquals(ahora, op.ocurrioEn)
        assertEquals(lugar, op.ubicacion)
    }

    @Test fun `el material lleva un id propio para no duplicarse al reenviar`() = runTest {
        api.error = ErrorApi(TipoErrorApi.RED)
        val m = (servicio.agregarMaterial("o1", "Tubo", "2", "m") as Resultado.Ok).valor
        assertEquals("id1", m.id)
        assertEquals("id1", (cola.filas.single().second.operacion as Operacion.AgregarMaterial).materialId)
    }

    @Test fun `la foto siempre se guarda en el telefono y se sube despues`() = runTest {
        val r = servicio.subirFoto("o1", "e1", "u1", EtiquetaFoto.ANTES, byteArrayOf(1, 2, 3), 0) as Resultado.Ok
        assertTrue(r.pendiente)
        assertArrayEquals(byteArrayOf(1, 2, 3), archivos.guardados["foto-id1.jpg"])
        assertTrue(api.llamadas.none { it.startsWith("foto:") })
        assertEquals(1, servicio.fotosPendientes("o1").size)
        assertEquals(1, disparos)
    }

    @Test fun `la firma tambien se guarda y se sube despues`() = runTest {
        val r = servicio.subirFirma("o1", "e1", "u1", " Rosa ", byteArrayOf(9)) as Resultado.Ok
        assertTrue(r.pendiente)
        assertEquals("Rosa", servicio.firmaPendiente("o1")!!.firmante)
        assertNotNull(archivos.guardados["firma-id1.png"])
    }

    // ------------------------------------------------------------- envío
    @Test fun `la cola se envia en orden, se vacia y borra los archivos`() = runTest {
        api.error = ErrorApi(TipoErrorApi.RED)
        servicio.guardarNotas("o1", "nota")
        servicio.subirFoto("o1", "e1", "u1", EtiquetaFoto.DESPUES, byteArrayOf(5), 0)
        servicio.guardarMotivoSinFirma("o1", "no estaba")
        api.error = null
        api.llamadas.clear()
        val r = procesador.procesar("u1")
        assertEquals(3, r.enviadas)
        assertEquals(0, r.quedan)
        assertEquals(listOf("notas:nota", "foto:despues:1", "motivofirma:no estaba"), api.llamadas)
        assertTrue(archivos.guardados.isEmpty())
    }

    @Test fun `sin internet la pasada se corta y no gasta intentos`() = runTest {
        api.error = ErrorApi(TipoErrorApi.RED)
        servicio.guardarNotas("o1", "a")
        servicio.guardarNotas("o1", "b")
        val r = procesador.procesar("u1")
        assertTrue(r.sinConexion)
        assertEquals(0, r.enviadas)
        assertEquals(2, r.quedan)
        assertTrue(cola.filas.all { it.second.intentos == 0 })
    }

    @Test fun `una regla rechazada deja esa operacion fallida y frena solo a su orden`() = runTest {
        api.error = ErrorApi(TipoErrorApi.RED)
        servicio.guardarNotas("o1", "mala")
        servicio.guardarNotas("o1", "siguiente de la misma")
        servicio.guardarNotas("o2", "de otra orden")
        api.error = null
        api.llamadas.clear()
        val rechazo = object : ApiEjecucionDelegada(api) {
            override suspend fun guardarNotas(accessToken: String, ordenId: String, notas: String?) {
                if (notas == "mala") throw ErrorApi(TipoErrorApi.REGLA, "La orden ya está cerrada")
                api.guardarNotas(accessToken, ordenId, notas)
            }
        }
        val r = ProcesadorCola({ "t" }, rechazo, cola, archivos, { ahora }).procesar("u1")
        assertEquals(1, r.enviadas)
        assertEquals(2, r.quedan)
        assertEquals(1, r.fallidas)
        val fallida = cola.filas.first().second
        assertEquals(EstadoPendiente.FALLIDA, fallida.estado)
        assertEquals("La orden ya está cerrada", fallida.error)
        assertEquals(listOf("notas:de otra orden"), api.llamadas.filter { it.startsWith("notas") })
    }

    @Test fun `un error pasajero se reintenta con espera creciente y al sexto intento queda fallido`() = runTest {
        api.error = ErrorApi(TipoErrorApi.RED)
        servicio.guardarNotas("o1", "x")
        api.error = ErrorApi(TipoErrorApi.OTRO, "HTTP 500")
        val p = cola.filas.single().second.id
        val esperas = mutableListOf<Long>()
        repeat(ProcesadorCola.MAX_INTENTOS - 1) {
            procesador.procesar("u1")
            val f = cola.filas.single().second
            assertEquals(EstadoPendiente.EN_COLA, f.estado)
            esperas += f.proximoIntento!!.epochSecond - ahora.epochSecond
            ahora = f.proximoIntento!!.plusSeconds(1)
        }
        assertEquals(listOf(30L, 60L, 120L, 240L, 480L), esperas)
        val r = procesador.procesar("u1")
        assertEquals(1, r.fallidas)
        assertEquals(p, cola.filas.single().second.id)
    }

    @Test fun `antes de su hora de reintento no se vuelve a enviar`() = runTest {
        api.error = ErrorApi(TipoErrorApi.RED)
        servicio.guardarNotas("o1", "x")
        api.error = ErrorApi(TipoErrorApi.OTRO, "HTTP 500")
        procesador.procesar("u1")
        api.llamadas.clear(); api.error = null
        val r = procesador.procesar("u1")
        assertEquals(0, r.enviadas)
        assertTrue(api.llamadas.isEmpty())
        assertNotNull(r.proximoIntento)
    }

    @Test fun `si el estado ya estaba aplicado en el servidor no es un error`() = runTest {
        api.error = ErrorApi(TipoErrorApi.RED)
        servicio.avanzar(orden.copy(estado = EstadoOrden.EN_CAMINO), emptyList(), DatosAvance(ubicacion = Ubicacion(1.0, 1.0)))
        api.estadoServidor = EstadoOrden.EN_EJECUCION
        api.error = ErrorApi(TipoErrorApi.REGLA, "No se puede pasar una orden de en_ejecucion a en_ejecucion")
        // el estado se consulta con un fallo de regla solo en cambiarEstado; la consulta usa el mismo fake
        val sinFalloEnEstado = object : ApiEjecucionDelegada(api) {
            override suspend fun estado(accessToken: String, ordenId: String) = EstadoOrden.EN_EJECUCION
        }
        val r = ProcesadorCola({ "t" }, sinFalloEnEstado, cola, archivos, { ahora }).procesar("u1")
        assertEquals(1, r.enviadas)
        assertEquals(0, r.fallidas)
    }

    @Test fun `una sesion caducada corta la pasada y deja todo en la cola`() = runTest {
        api.error = ErrorApi(TipoErrorApi.RED)
        servicio.guardarNotas("o1", "x")
        api.error = ErrorApi(TipoErrorApi.SESION_CADUCADA)
        val r = procesador.procesar("u1")
        assertTrue(r.sesionCaducada)
        assertEquals(1, r.quedan)
    }

    @Test fun `una foto cuyo archivo se perdio queda fallida con un mensaje`() = runTest {
        servicio.subirFoto("o1", "e1", "u1", EtiquetaFoto.ANTES, byteArrayOf(1), 0)
        archivos.guardados.clear()
        val r = procesador.procesar("u1")
        assertEquals(1, r.fallidas)
        assertTrue(cola.filas.single().second.error!!.contains("ya no está"))
    }

    @Test fun `solo se envia lo del usuario con sesion`() = runTest {
        cola.encolar("otro", Operacion.GuardarNotas("o9", "ajena"))
        api.error = ErrorApi(TipoErrorApi.RED)
        servicio.guardarNotas("o1", "mia")
        api.error = null; api.llamadas.clear()
        procesador.procesar("u1")
        assertEquals(listOf("notas:mia"), api.llamadas)
        assertEquals(1, cola.filas.size)
    }

    // ------------------------------------------------------------- lo pendiente se ve encima de lo leído
    @Test fun `lo pendiente se ve sobre la agenda y el checklist`() = runTest {
        api.error = ErrorApi(TipoErrorApi.RED)
        servicio.avanzar(orden.copy(estado = EstadoOrden.EN_CAMINO), emptyList())
        servicio.marcarPaso("o1", paso, ResultadoPaso.CON_OBSERVACION, "presión baja")
        servicio.agregarMaterial("o1", "Tubo", "2", "m")
        servicio.guardarNotas("o1", "mis notas")
        val o = servicioCola.superponerOrdenes(listOf(orden.copy(estado = EstadoOrden.EN_CAMINO))).single()
        assertEquals(EstadoOrden.EN_EJECUCION, o.estado)
        assertEquals("mis notas", o.notasTecnico)
        val d = servicioCola.superponerDetalle("o1", listOf(paso), emptyList())
        assertEquals(ResultadoPaso.CON_OBSERVACION, d.pasos.single().resultado)
        assertEquals("presión baja", d.pasos.single().observacion)
        assertEquals("Tubo", d.materiales.single().nombre)
    }

    @Test fun `superponer dos veces da lo mismo`() {
        val ops = listOf(Operacion.AgregarMaterial("o1", "m1", "Tubo", 2.0, "m"), Operacion.MarcarPaso("o1", "p1", ResultadoPaso.HECHO, null))
        val base = DetalleLocal(listOf(paso), listOf(Material("m1", "Tubo", 2.0, "m")))
        assertEquals(Superposicion.detalle(base, ops), Superposicion.detalle(Superposicion.detalle(base, ops), ops))
        assertEquals(1, Superposicion.detalle(base, ops).materiales.size)
    }

    @Test fun `quitar un material pendiente lo oculta`() {
        val base = DetalleLocal(emptyList(), listOf(Material("m1", "Tubo", 2.0, "m")))
        assertTrue(Superposicion.detalle(base, listOf(Operacion.QuitarMaterial("o1", "m1"))).materiales.isEmpty())
    }

    // ------------------------------------------------------------- resumen, descartar, texto
    @Test fun `el resumen cuenta pendientes y fallidas, y descartar borra el archivo`() = runTest {
        servicio.subirFoto("o1", "e1", "u1", EtiquetaFoto.ANTES, byteArrayOf(1), 0)
        archivos.guardados.clear()
        procesador.procesar("u1")
        servicioCola.refrescar()
        assertEquals(ResumenCola(pendientes = 1, fallidas = 1), servicioCola.resumen.value)
        servicioCola.reintentar(cola.filas.single().second.id)
        assertEquals(0, servicioCola.resumen.value.fallidas)
        servicioCola.descartar(cola.filas.single().second)
        assertEquals(0, servicioCola.resumen.value.pendientes)
    }

    @Test fun `vaciar todo borra cola y archivos`() = runTest {
        servicio.subirFoto("o1", "e1", "u1", EtiquetaFoto.ANTES, byteArrayOf(1), 0)
        servicioCola.vaciarTodo()
        assertTrue(cola.filas.isEmpty())
        assertTrue(archivos.guardados.isEmpty())
    }

    @Test fun `el texto del indicador dice estado y cuantos faltan`() {
        assertEquals("En línea · todo enviado", TextoSincronizacion.completo(ResumenCola()))
        assertEquals("Sin conexión · 3 por enviar", TextoSincronizacion.completo(ResumenCola(pendientes = 3, sinConexion = true)))
        assertEquals("Sincronizando · 1 por enviar", TextoSincronizacion.completo(ResumenCola(pendientes = 1, sincronizando = true)))
        assertEquals("En línea · 2 por enviar · 1 con problema", TextoSincronizacion.completo(ResumenCola(pendientes = 2, fallidas = 1)))
    }

    @Test fun `todas las operaciones sobreviven a guardarse como texto`() {
        val t = Instant.parse("2027-01-04T15:00:00Z")
        val ops = listOf(
            Operacion.CambiarEstado("o1", EstadoOrden.COMPLETADA, Ubicacion(-12.0, -77.0, 8f), null, t),
            Operacion.CambiarEstado("o1", EstadoOrden.EN_EJECUCION, null, MotivoSinUbicacion.DENEGADA, t),
            Operacion.MarcarPaso("o1", "p1", ResultadoPaso.CON_OBSERVACION, "obs"),
            Operacion.GuardarNotas("o1", null),
            Operacion.GuardarMotivoSinFirma("o1", "no estaba"),
            Operacion.AgregarMaterial("o1", "m1", "Tubo", 2.5, null),
            Operacion.QuitarMaterial("o1", "m1"),
            Operacion.SubirFoto("o1", "f1", EtiquetaFoto.DURANTE, "foto-f1.jpg", "e1", "u1", t),
            Operacion.SubirFirma("o1", "g1", "Rosa", "firma-g1.png", "e1", "u1"),
        )
        ops.forEach { assertEquals(it, CodecCola.decodificar(CodecCola.codificar(it))) }
        assertNull(CodecCola.decodificar("basura"))
    }

    // ------------------------------------------------------------- pantalla de la orden sin internet
    @Test fun `la foto sin internet aparece como por subir y cuenta para el limite`() {
        val m = ModeloDetalle(servicio, "o1", "e1", "u1", null, {}, { it }, Dispatchers.Unconfined)
        m.agregarFoto(EtiquetaFoto.ANTES) { ByteArray(4) }
        val e = m.estado.value
        assertEquals(0, e.fotos.size)
        assertEquals(1, e.fotosPendientes.size)
        assertEquals(1, e.totalFotos)
        assertTrue(e.aviso!!.contains("sube sola"))
    }

    @Test fun `la firma pendiente cuenta como firmada para poder terminar`() {
        val m = ModeloDetalle(servicio, "o1", "e1", "u1", null, {}, { it }, Dispatchers.Unconfined)
        api.pasos = listOf(paso.copy(resultado = ResultadoPaso.HECHO)) // el servidor ya lo tiene hecho
        m.cargar()
        m.guardarFirma("Rosa", byteArrayOf(1))
        assertTrue(m.estado.value.hayFirma)
        m.avanzar(orden)
        // la firma sigue en el teléfono, así que el cierre entra detrás de ella en la cola y no se salta el orden
        assertEquals(null, m.estado.value.error)
        val ops = cola.filas.map { it.second.operacion }
        assertTrue(ops.first() is Operacion.SubirFirma)
        assertEquals(EstadoOrden.COMPLETADA, (ops.last() as Operacion.CambiarEstado).destino)
        assertTrue(m.estado.value.error == null)
    }
}

/** Una API que reenvía todo a [base]; las pruebas sobrescriben lo que quieren cambiar. */
internal open class ApiEjecucionDelegada(private val base: EjecucionFalsa) : pe.rutatecnica.app.red.ApiEjecucion by base

/** Sprint 8: órdenes que cambian sin conexión, incidentes, hora real y avisos. */
@OptIn(ExperimentalCoroutinesApi::class)
class ConflictosYAvisosTest {
    private val api = EjecucionFalsa()
    private val cola = ColaEnMemoria()
    private val archivos = ArchivosEnMemoria()
    private val ahora = Instant.parse("2027-01-04T15:00:00Z")
    private var disparos = 0
    private var ids = 0
    private val servicioCola = ServicioCola(cola, archivos, { "u1" }, { disparos++ })
    private val servicio = ServicioEjecucion({ "t" }, api, null, servicioCola, { "id${++ids}" }, { ahora })
    private val procesador = ProcesadorCola({ "t" }, api, cola, archivos, { ahora }, { id -> "#" + id.removePrefix("o") })

    @Before fun antes() = Dispatchers.setMain(UnconfinedTestDispatcher())

    @After fun despues() = Dispatchers.resetMain()

    private suspend fun trabajoSinConexion(ordenId: String) {
        api.error = ErrorApi(TipoErrorApi.RED)
        servicio.guardarNotas(ordenId, "nota de $ordenId")
        servicio.subirFoto(ordenId, "e1", "u1", EtiquetaFoto.ANTES, byteArrayOf(1, 2), 0)
        servicio.subirFirma(ordenId, "e1", "u1", "Rosa", byteArrayOf(9))
        api.error = null
        api.llamadas.clear()
    }

    @Test fun `si la orden fue cancelada no se envia nada y el trabajo queda guardado con un aviso claro`() = runTest {
        trabajoSinConexion("o1")
        api.estadosPorOrden["o1"] = EstadoOrden.CANCELADA
        val r = procesador.procesar("u1")
        assertEquals(0, r.enviadas)
        assertEquals(listOf(ConflictoOrden("o1", r.conflictos.single().motivo)), r.conflictos)
        assertTrue(r.conflictos.single().motivo.startsWith("La orden #1 fue cancelada"))
        assertEquals(3, r.fallidas)
        assertTrue(api.llamadas.none { it.startsWith("notas") || it.startsWith("foto") || it.startsWith("subirfirma") })
        // las fotos y la firma siguen en el teléfono hasta que el técnico decida
        assertEquals(2, archivos.guardados.size)
    }

    @Test fun `si la orden paso a otro tecnico tampoco se envia y lo dice`() = runTest {
        trabajoSinConexion("o2")
        api.estadosPorOrden["o2"] = null
        val r = procesador.procesar("u1")
        assertTrue(r.conflictos.single().motivo.contains("pasó a otro técnico"))
        assertEquals(3, r.fallidas)
    }

    @Test fun `un conflicto en una orden no frena a las demas`() = runTest {
        trabajoSinConexion("o1")
        api.error = ErrorApi(TipoErrorApi.RED)
        servicio.guardarNotas("o2", "buena")
        api.error = null
        api.estadosPorOrden["o1"] = EstadoOrden.CANCELADA
        api.estadosPorOrden["o2"] = EstadoOrden.EN_EJECUCION
        val r = procesador.procesar("u1")
        assertEquals(1, r.enviadas)
        assertEquals(1, r.conflictos.size)
        assertTrue(api.llamadas.contains("notas:buena"))
    }

    @Test fun `una orden normal no genera conflicto y se consulta una sola vez por pasada`() = runTest {
        trabajoSinConexion("o1")
        api.estadosPorOrden["o1"] = EstadoOrden.EN_EJECUCION
        api.consultasEstado = 0
        val r = procesador.procesar("u1")
        assertTrue(r.conflictos.isEmpty())
        assertEquals(3, r.enviadas)
        assertEquals(1, api.consultasEstado)
    }

    @Test fun `sin internet la revision de conflicto corta la pasada sin marcar nada`() = runTest {
        trabajoSinConexion("o1")
        api.error = ErrorApi(TipoErrorApi.RED)
        val r = procesador.procesar("u1")
        assertTrue(r.sinConexion)
        assertTrue(r.conflictos.isEmpty())
        assertEquals(0, r.fallidas)
    }

    @Test fun `descartar un conflicto borra tambien sus archivos`() = runTest {
        trabajoSinConexion("o1")
        api.estadosPorOrden["o1"] = EstadoOrden.CANCELADA
        procesador.procesar("u1")
        servicioCola.pendientes().forEach { servicioCola.descartar(it) }
        assertTrue(cola.filas.isEmpty())
        assertTrue(archivos.guardados.isEmpty())
    }

    // ------------------------------------------------------------- incidentes
    @Test fun `un incidente con internet se envia directo con su id`() = runTest {
        val r = servicio.reportarIncidente("o1", "  No hay acceso al tablero  ") as Resultado.Ok
        assertEquals(false, r.pendiente)
        assertEquals(listOf("incidente:o1:id1:No hay acceso al tablero"), api.llamadas)
    }

    @Test fun `un incidente sin internet queda en la cola y se envia despues una sola vez`() = runTest {
        api.error = ErrorApi(TipoErrorApi.RED)
        assertTrue((servicio.reportarIncidente("o1", "Falta repuesto") as Resultado.Ok).pendiente)
        api.error = null
        api.estadosPorOrden["o1"] = EstadoOrden.EN_EJECUCION
        procesador.procesar("u1")
        procesador.procesar("u1")
        assertEquals(listOf("Falta repuesto"), api.incidentes)
    }

    @Test fun `un incidente corto o muy largo se rechaza sin llamar al servidor`() = runTest {
        assertEquals(MensajesEjecucion.INCIDENTE_CORTO, (servicio.reportarIncidente("o1", " a ") as Resultado.Error).mensaje)
        assertEquals(MensajesEjecucion.INCIDENTE_LARGO, (servicio.reportarIncidente("o1", "x".repeat(501)) as Resultado.Error).mensaje)
        assertTrue(api.llamadas.isEmpty())
    }

    // ------------------------------------------------------------- hora real
    @Test fun `el cambio de estado enviado desde la cola lleva la hora en que se hizo`() = runTest {
        api.error = ErrorApi(TipoErrorApi.RED)
        servicio.avanzar(orden("o1", 1, "2027-01-04T15:00:00Z", EstadoOrden.ASIGNADA), emptyList())
        api.error = null
        api.estadosPorOrden["o1"] = EstadoOrden.ASIGNADA
        procesador.procesar("u1")
        assertEquals(listOf<Instant?>(ahora), api.horas.takeLast(1))
    }

    // ------------------------------------------------------------- avisos al técnico
    private class Notificaciones(var activas: Boolean = true) : Notificador {
        val mostrados = mutableListOf<String>()
        override fun mostrar(aviso: pe.rutatecnica.app.red.AvisoApp): Boolean { if (activas) mostrados += aviso.titulo; return activas }
    }
    private fun aviso(n: Int) = pe.rutatecnica.app.red.AvisoApp("a$n", "orden_asignada", "o$n", "Nueva orden #$n", "Te asignaron la orden #$n.")

    @Test fun `los avisos nuevos se muestran y se marcan como leidos`() = runTest {
        api.avisos = listOf(aviso(1), aviso(2))
        val n = Notificaciones()
        assertEquals(2, ServicioAvisos({ "t" }, api, n).revisar())
        assertEquals(listOf("Nueva orden #1", "Nueva orden #2"), n.mostrados)
        assertEquals(listOf("a1", "a2"), api.leidos)
    }

    @Test fun `si las notificaciones estan apagadas los avisos quedan sin leer`() = runTest {
        api.avisos = listOf(aviso(1))
        val n = Notificaciones(activas = false)
        assertEquals(0, ServicioAvisos({ "t" }, api, n).revisar())
        assertTrue(api.leidos.isEmpty())
    }

    @Test fun `si llegan muchos de golpe solo se muestran los ultimos pero todos quedan leidos`() = runTest {
        api.avisos = (1..9).map(::aviso)
        val n = Notificaciones()
        assertEquals(ServicioAvisos.MAX_POR_PASADA, ServicioAvisos({ "t" }, api, n).revisar())
        assertEquals("Nueva orden #9", n.mostrados.last())
        assertEquals(9, api.leidos.size)
    }

    @Test fun `sin internet no se muestra ni se marca nada`() = runTest {
        api.error = ErrorApi(TipoErrorApi.RED)
        val n = Notificaciones()
        assertEquals(0, ServicioAvisos({ "t" }, api, n).revisar())
        assertTrue(n.mostrados.isEmpty())
    }
}

class ComentariosTest {
    private val api = EjecucionFalsa()
    private val cola = ColaEnMemoria()
    private val archivos = ArchivosEnMemoria()
    private var ids = 0
    private val servicioCola = ServicioCola(cola, archivos, { "u1" }, { })
    private val servicio = ServicioEjecucion({ "t" }, api, null, servicioCola, { "id${++ids}" }, { Instant.parse("2027-01-04T15:00:00Z") })
    private val procesador = ProcesadorCola({ "t" }, api, cola, archivos, { Instant.parse("2027-01-04T15:00:00Z") }, { it })

    @Test fun `con internet el comentario va directo y se limpia`() = runTest {
        val r = servicio.comentar("o1", "  Llegué  ")
        assertTrue(r is Resultado.Ok && !r.pendiente)
        assertEquals(listOf("Llegué"), api.comentariosEnviados)
        assertTrue(servicio.comentariosPendientes("o1").isEmpty())
    }

    @Test fun `sin internet queda por enviar, se ve en la orden y se envia una sola vez al volver`() = runTest {
        api.error = ErrorApi(TipoErrorApi.RED)
        val r = servicio.comentar("o1", "Sin señal en el sótano")
        assertTrue(r is Resultado.Ok && r.pendiente)
        assertEquals(listOf("Sin señal en el sótano"), servicio.comentariosPendientes("o1").map { it.texto })
        assertTrue(servicio.comentariosPendientes("o2").isEmpty())
        api.error = null
        assertEquals(1, procesador.procesar("u1").enviadas)
        assertEquals(listOf("Sin señal en el sótano"), api.comentariosEnviados)
        assertTrue(servicio.comentariosPendientes("o1").isEmpty())
        assertEquals(0, procesador.procesar("u1").enviadas)
        assertEquals(1, api.comentariosEnviados.size)
    }

    @Test fun `no acepta comentarios vacios ni demasiado largos`() = runTest {
        assertEquals(MensajesEjecucion.COMENTARIO_VACIO, (servicio.comentar("o1", "   ") as Resultado.Error).mensaje)
        assertEquals(MensajesEjecucion.COMENTARIO_LARGO, (servicio.comentar("o1", "x".repeat(1001)) as Resultado.Error).mensaje)
        assertTrue(api.comentariosEnviados.isEmpty())
    }

    @Test fun `la agenda con 500 ordenes y cambios pendientes se arma rapido`() = runTest {
        val ordenes = (1..500).map { orden("o$it", it.toLong(), "2027-01-04T14:00:00Z") }
        api.error = ErrorApi(TipoErrorApi.RED)
        repeat(50) { servicio.guardarNotas("o${it + 1}", "nota $it") }
        val t0 = System.nanoTime()
        val resultado = servicioCola.superponerOrdenes(ordenes)
        val ms = (System.nanoTime() - t0) / 1_000_000
        assertEquals(500, resultado.size)
        assertEquals("nota 0", resultado.first { it.id == "o1" }.notasTecnico)
        assertTrue("tardó $ms ms", ms < 2000)
    }
}

/** Un servidor al que se le puede cortar el internet a mitad de un envío, con o sin que alcance a guardar lo recibido. */
internal class ServidorInestable(private val base: EjecucionFalsa) : pe.rutatecnica.app.red.ApiEjecucion by base {
    var sinRed = false
    var intento = 0
    var cortarEn = -1
    var perderRespuesta = false
    /** Cuántas veces llegó cada cosa, por su identificador. */
    val recibidos = linkedMapOf<String, Int>()

    private suspend fun <T> pasar(clave: String, f: suspend () -> T): T {
        if (sinRed) throw ErrorApi(TipoErrorApi.RED)
        intento++
        val corta = intento == cortarEn
        if (corta && !perderRespuesta) throw ErrorApi(TipoErrorApi.RED)
        val r = f()
        recibidos[clave] = (recibidos[clave] ?: 0) + 1
        if (corta) throw ErrorApi(TipoErrorApi.RED)
        return r
    }

    override suspend fun comentar(accessToken: String, ordenId: String, id: String, texto: String) =
        pasar("comentario:$id") { base.comentar(accessToken, ordenId, id, texto) }
    override suspend fun reportarIncidente(accessToken: String, ordenId: String, id: String, motivo: String) =
        pasar("incidente:$id") { base.reportarIncidente(accessToken, ordenId, id, motivo) }
    override suspend fun agregarMaterial(accessToken: String, ordenId: String, nombre: String, cantidad: Double, unidad: String?, id: String?) =
        pasar("material:$id") { base.agregarMaterial(accessToken, ordenId, nombre, cantidad, unidad, id) }
    override suspend fun guardarNotas(accessToken: String, ordenId: String, notas: String?) =
        pasar("notas:$ordenId") { base.guardarNotas(accessToken, ordenId, notas) }
    override suspend fun subirFoto(accessToken: String, empresaId: String, ordenId: String, userId: String, etiqueta: pe.rutatecnica.app.datos.EtiquetaFoto, jpeg: ByteArray, evidenciaId: String?) =
        pasar("foto:$evidenciaId") { base.subirFoto(accessToken, empresaId, ordenId, userId, etiqueta, jpeg, evidenciaId) }
}

@OptIn(ExperimentalCoroutinesApi::class)
class CortesDeInternetTest {
    private val base = EjecucionFalsa()
    private val servidor = ServidorInestable(base)
    private val cola = ColaEnMemoria()
    private val archivos = ArchivosEnMemoria()
    private var ids = 0
    private val ahora = Instant.parse("2027-01-04T15:00:00Z")

    private fun servicioCola() = ServicioCola(cola, archivos, { "u1" }, { })
    private fun servicio(c: ServicioCola = servicioCola()) = ServicioEjecucion({ "t" }, servidor, null, c, { "id${++ids}" }, { ahora })
    private fun procesador() = ProcesadorCola({ "t" }, servidor, cola, archivos, { ahora }, { it })

    /** Cuatro cambios hechos sin señal: comentario, incidente, material y notas. */
    private suspend fun trabajoSinSenal(s: ServicioEjecucion) {
        servidor.sinRed = true
        s.comentar("o1", "Llegué")
        s.reportarIncidente("o1", "Falta escalera")
        s.agregarMaterial("o1", "Cable", "2", "m")
        s.guardarNotas("o1", "Todo bien")
        servidor.sinRed = false
        assertEquals(4, cola.filas.size)
    }

    @Test fun `si se corta a mitad del envio lo ya enviado no se repite y el resto llega despues`() = runTest {
        trabajoSinSenal(servicio())
        servidor.cortarEn = 3 // se cae justo al tercer envío, antes de que llegue
        val p = procesador()
        val r1 = p.procesar("u1")
        assertEquals(2, r1.enviadas)
        assertTrue(r1.sinConexion)
        assertEquals(2, cola.filas.size)
        servidor.cortarEn = -1
        val r2 = p.procesar("u1")
        assertEquals(2, r2.enviadas)
        assertEquals(0, cola.filas.size)
        assertEquals(4, servidor.recibidos.size)
        assertTrue("algo llegó más de una vez: ${servidor.recibidos}", servidor.recibidos.values.all { it == 1 })
    }

    @Test fun `si la respuesta se pierde se reenvia con el mismo identificador y no se inventa uno nuevo`() = runTest {
        trabajoSinSenal(servicio())
        servidor.cortarEn = 2
        servidor.perderRespuesta = true // el servidor guardó el incidente pero la app no se enteró
        val p = procesador()
        assertTrue(p.procesar("u1").sinConexion)
        servidor.cortarEn = -1
        p.procesar("u1")
        assertEquals(0, cola.filas.size)
        // siguen siendo 4 cosas distintas: lo reenviado lleva el mismo id, así el servidor lo reconoce y no lo duplica
        assertEquals(4, servidor.recibidos.size)
        assertEquals(2, servidor.recibidos.entries.first { it.key.startsWith("incidente:") }.value)
        assertEquals(1, servidor.recibidos.entries.first { it.key.startsWith("comentario:") }.value)
    }

    @Test fun `al reiniciar la app lo pendiente sigue ahi y se envia`() = runTest {
        trabajoSinSenal(servicio())
        servidor.cortarEn = 2
        procesador().procesar("u1")
        // «reinicio»: se crean de nuevo todos los objetos, pero la cola y los archivos (el disco) son los mismos
        val reiniciado = servicio()
        assertEquals(3, reiniciado.comentariosPendientes("o1").size + cola.filas.count { it.second.operacion !is Operacion.Comentar })
        servidor.cortarEn = -1
        val r = procesador().procesar("u1")
        assertEquals(0, cola.filas.size)
        assertEquals(3, r.enviadas)
        assertEquals(4, servidor.recibidos.size)
    }

    @Test fun `la foto sobrevive a un corte y se sube una sola vez`() = runTest {
        val s = servicio()
        servidor.sinRed = true
        s.subirFoto("o1", "e1", "u1", pe.rutatecnica.app.datos.EtiquetaFoto.ANTES, byteArrayOf(1, 2, 3), 0)
        servidor.sinRed = false
        assertEquals(1, archivos.guardados.size)
        servidor.cortarEn = 1
        servidor.perderRespuesta = true
        val p = procesador()
        assertTrue(p.procesar("u1").sinConexion)
        assertEquals(1, archivos.guardados.size) // el archivo no se borra hasta confirmar el envío
        assertEquals(1, cola.filas.size)
        servidor.cortarEn = -1
        assertEquals(1, p.procesar("u1").enviadas)
        assertEquals(0, archivos.guardados.size)
        assertEquals(1, servidor.recibidos.size)
        assertEquals(2, servidor.recibidos.values.single()) // mismo id las dos veces: el servidor no crea otra foto
    }

    @Test fun `pasar varias veces por la cola no envia nada dos veces`() = runTest {
        trabajoSinSenal(servicio())
        val p = procesador()
        repeat(3) { p.procesar("u1") }
        assertEquals(0, cola.filas.size)
        assertEquals(4, servidor.recibidos.size)
        assertTrue(servidor.recibidos.values.all { it == 1 })
    }
}
