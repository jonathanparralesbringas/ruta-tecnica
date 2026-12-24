package pe.rutatecnica.app.ordenes

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.resetMain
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
import pe.rutatecnica.app.datos.EtiquetaFoto
import pe.rutatecnica.app.datos.ResultadoPaso
import pe.rutatecnica.app.red.ErrorApi
import pe.rutatecnica.app.red.TipoErrorApi
import pe.rutatecnica.app.ui.ModeloDetalle

@OptIn(ExperimentalCoroutinesApi::class)
class ModeloDetalleTest {
    private val api = EjecucionFalsa()
    private var cambios = 0
    private val orden = orden("o1", 1, "2027-01-04T15:00:00Z", EstadoOrden.EN_EJECUCION)

    @Before fun antes() = Dispatchers.setMain(UnconfinedTestDispatcher())

    @After fun despues() = Dispatchers.resetMain()

    private var lectura: LecturaUbicacion = LecturaUbicacion.Sin(MotivoSinUbicacion.DENEGADA)
    private var lecturas = 0

    private fun modelo(
        notas: String? = null,
        comprimir: (ByteArray) -> ByteArray? = { it },
        motivoSinFirma: String? = null,
    ) = ModeloDetalle(
        ServicioEjecucion({ "t" }, api), "o1", "e1", "u1", notas, { cambios++ }, comprimir, Dispatchers.Unconfined,
        ubicacion = { lecturas++; lectura },
        motivoSinFirmaInicial = motivoSinFirma,
    )

    private fun enSitio(lat: Double?, lon: Double?) =
        orden.copy(sitio = orden.sitio.copy(latitud = lat, longitud = lon))

    @Test fun `al abrir carga pasos, materiales y fotos y trae las notas guardadas`() {
        val m = modelo("Cambié la válvula")
        val e = m.estado.value
        assertFalse(e.cargando)
        assertEquals(1, e.pasos.size)
        assertEquals("Cambié la válvula", e.notas)
        assertFalse(e.notasSinGuardar)
    }

    @Test fun `si falla la carga muestra el error y permite reintentar`() {
        api.error = ErrorApi(TipoErrorApi.RED)
        val m = modelo()
        assertEquals(MensajesEjecucion.RED, m.estado.value.error)
        api.error = null
        m.cargar()
        assertNull(m.estado.value.error)
    }

    @Test fun `avanzar avisa a la agenda para que se actualice`() {
        val m = modelo(motivoSinFirma = "El cliente no estaba")
        m.marcarPaso(m.estado.value.pasos[0], ResultadoPaso.HECHO)
        m.avanzar(orden)
        assertEquals(1, cambios)
        assertTrue(m.estado.value.aviso!!.startsWith("Listo"))
        assertTrue(api.llamadas.contains("estado:o1:completada"))
    }

    @Test fun `terminar con pasos pendientes muestra el aviso y no cambia nada`() {
        val m = modelo()
        m.avanzar(orden)
        assertEquals(MensajesEjecucion.FALTAN_PASOS, m.estado.value.error)
        assertEquals(0, cambios)
        assertFalse(m.estado.value.ocupado)
    }

    @Test fun `marcar un paso actualiza solo ese paso`() {
        val m = modelo()
        m.marcarPaso(m.estado.value.pasos[0], ResultadoPaso.CON_OBSERVACION, "presión baja")
        assertEquals(ResultadoPaso.CON_OBSERVACION, m.estado.value.pasos[0].resultado)
        assertEquals("presión baja", m.estado.value.pasos[0].observacion)
    }

    @Test fun `las notas se editan, se detecta que faltan guardar y se guardan`() {
        val m = modelo()
        m.editarNotas("  Todo bien ")
        assertTrue(m.estado.value.notasSinGuardar)
        m.guardarNotas()
        assertEquals("Todo bien", m.estado.value.notasGuardadas)
        assertFalse(m.estado.value.notasSinGuardar)
        assertEquals("Notas guardadas.", m.estado.value.aviso)
    }

    @Test fun `agregar y quitar materiales actualiza la lista`() {
        val m = modelo()
        var limpio = false
        m.agregarMaterial("Tubo", "2", "m") { limpio = true }
        assertTrue(limpio)
        assertEquals(1, m.estado.value.materiales.size)
        m.quitarMaterial(m.estado.value.materiales[0])
        assertTrue(m.estado.value.materiales.isEmpty())
    }

    @Test fun `un material invalido no se agrega ni limpia el formulario`() {
        val m = modelo()
        var limpio = false
        m.agregarMaterial("", "2", "") { limpio = true }
        assertFalse(limpio)
        assertEquals(MensajesEjecucion.NOMBRE_MATERIAL, m.estado.value.error)
    }

    @Test fun `la foto se comprime antes de subirla y queda en la lista`() {
        val m = modelo(comprimir = { byteArrayOf(1, 2) })
        m.agregarFoto(EtiquetaFoto.ANTES) { ByteArray(5000) }
        assertEquals(1, m.estado.value.fotos.size)
        assertFalse(m.estado.value.subiendoFoto)
        assertTrue(api.llamadas.contains("foto:antes:2"))
    }

    @Test fun `una imagen ilegible se avisa y no se sube`() {
        val m = modelo(comprimir = { null })
        m.agregarFoto(EtiquetaFoto.DURANTE) { ByteArray(10) }
        assertEquals("No se pudo leer esa imagen.", m.estado.value.error)
        assertTrue(api.llamadas.none { it.startsWith("foto:") })
    }

    @Test fun `la miniatura de una foto recien subida no se vuelve a descargar`() {
        val m = modelo(comprimir = { byteArrayOf(7) })
        m.agregarFoto(EtiquetaFoto.ANTES) { ByteArray(3) }
        val ruta = m.estado.value.fotos[0].ruta
        kotlinx.coroutines.runBlocking { assertNotNull(m.bytesFoto(ruta)) }
        assertTrue(api.llamadas.none { it.startsWith("bajar") })
    }

    @Test fun `la sesion caducada queda marcada`() {
        api.error = ErrorApi(TipoErrorApi.SESION_CADUCADA)
        assertTrue(modelo().estado.value.sesionCaducada)
    }

    // ------------------------------------------------------------------ ubicación
    private val sitio = -12.0464 to -77.0428
    private fun aMetrosAlNorte(m: Double) = Ubicacion(sitio.first + m / 111_195.0, sitio.second)

    @Test fun `terminar sin firma ni motivo avisa y no lee el GPS`() {
        val m = modelo()
        m.marcarPaso(m.estado.value.pasos[0], ResultadoPaso.HECHO)
        m.avanzar(orden)
        assertEquals(MensajesEjecucion.FALTA_FIRMA, m.estado.value.error)
        assertEquals(0, lecturas)
        assertTrue(api.llamadas.none { it.startsWith("estado") })
    }

    @Test fun `en rango se registra sin preguntar`() {
        lectura = LecturaUbicacion.Obtenida(aMetrosAlNorte(50.0))
        val m = modelo()
        m.avanzar(enSitio(sitio.first, sitio.second).copy(estado = EstadoOrden.EN_CAMINO))
        assertNull(m.estado.value.avisoRango)
        assertEquals(1, cambios)
        assertTrue(api.lugares.single().startsWith("en_ejecucion:-12.04"))
    }

    @Test fun `a mas de 200 m pregunta y no cambia nada hasta confirmar`() {
        lectura = LecturaUbicacion.Obtenida(aMetrosAlNorte(450.0))
        val m = modelo()
        val enCamino = enSitio(sitio.first, sitio.second).copy(estado = EstadoOrden.EN_CAMINO)
        m.avanzar(enCamino)
        val aviso = m.estado.value.avisoRango!!
        assertTrue(aviso.distanciaM in 440..460)
        assertEquals(EstadoOrden.EN_EJECUCION, aviso.destino)
        assertFalse(m.estado.value.ocupado)
        assertTrue(api.lugares.isEmpty())
        assertEquals(0, cambios)

        m.confirmarFueraDeRango(enCamino)
        assertNull(m.estado.value.avisoRango)
        assertEquals(1, lecturas) // no se vuelve a leer el GPS al confirmar
        assertEquals(1, cambios)
        assertTrue(m.estado.value.aviso!!.contains("fuera de rango"))
    }

    @Test fun `cancelar el aviso deja la orden como estaba`() {
        lectura = LecturaUbicacion.Obtenida(aMetrosAlNorte(900.0))
        val m = modelo()
        val enCamino = enSitio(sitio.first, sitio.second).copy(estado = EstadoOrden.EN_CAMINO)
        m.avanzar(enCamino)
        m.cancelarFueraDeRango()
        assertNull(m.estado.value.avisoRango)
        m.confirmarFueraDeRango(enCamino) // sin lectura pendiente no hace nada
        assertTrue(api.lugares.isEmpty())
        assertEquals(0, cambios)
    }

    @Test fun `sin ubicacion el trabajo sigue y queda anotado el motivo`() {
        lectura = LecturaUbicacion.Sin(MotivoSinUbicacion.DENEGADA)
        val m = modelo()
        m.avanzar(orden.copy(estado = EstadoOrden.EN_CAMINO))
        assertNull(m.estado.value.error)
        assertEquals("en_ejecucion:null:denegada", api.lugares.single())
        assertTrue(m.estado.value.aviso!!.contains("sin ubicación") || m.estado.value.aviso!!.contains("no hubo ubicación"))
    }

    @Test fun `si el sitio no tiene coordenadas no hay nada que comparar`() {
        lectura = LecturaUbicacion.Obtenida(aMetrosAlNorte(5000.0))
        val m = modelo()
        m.avanzar(enSitio(null, null).copy(estado = EstadoOrden.EN_CAMINO))
        assertNull(m.estado.value.avisoRango)
        assertEquals(1, cambios)
    }

    @Test fun `salir hacia el sitio no lee el GPS`() {
        val m = modelo()
        m.avanzar(orden.copy(estado = EstadoOrden.ASIGNADA))
        assertEquals(0, lecturas)
        assertEquals("en_camino:null:null", api.lugares.single())
    }

    // ------------------------------------------------------------------ firma
    @Test fun `guardar la firma la deja en el estado y permite completar`() {
        val m = modelo()
        m.marcarPaso(m.estado.value.pasos[0], ResultadoPaso.HECHO)
        m.guardarFirma("  Rosa Medina ", byteArrayOf(1, 2, 3))
        assertEquals("Rosa Medina", m.estado.value.firma!!.firmante)
        assertFalse(m.estado.value.guardandoFirma)
        m.guardarFirma("Otra", byteArrayOf(9)) // ya hay firma: no se sube otra
        assertEquals(1, api.llamadas.count { it.startsWith("subirfirma") })
        m.avanzar(orden)
        assertTrue(api.llamadas.contains("estado:o1:completada"))
    }

    @Test fun `la firma sin nombre o sin dibujo no se sube`() {
        val m = modelo()
        m.guardarFirma("", byteArrayOf(1))
        assertEquals(MensajesEjecucion.NOMBRE_FIRMANTE, m.estado.value.error)
        m.guardarFirma("Rosa", null)
        assertEquals(MensajesEjecucion.FIRMA_VACIA, m.estado.value.error)
        assertNull(m.estado.value.firma)
        assertTrue(api.llamadas.none { it.startsWith("subirfirma") })
    }

    @Test fun `una firma ya guardada se carga al abrir la orden`() {
        api.firma = pe.rutatecnica.app.datos.Firma("f", "Rosa", "e/o/firma.png", java.time.Instant.EPOCH)
        assertEquals("Rosa", modelo().estado.value.firma!!.firmante)
    }

    @Test fun `el motivo sin firma se edita, se guarda y habilita terminar`() {
        val m = modelo()
        m.marcarPaso(m.estado.value.pasos[0], ResultadoPaso.HECHO)
        m.editarMotivoSinFirma("  El cliente no estaba ")
        assertTrue(m.estado.value.motivoSinGuardar)
        m.guardarMotivoSinFirma()
        assertEquals("El cliente no estaba", m.estado.value.motivoSinFirmaGuardado)
        assertFalse(m.estado.value.motivoSinGuardar)
        m.avanzar(orden)
        assertTrue(api.llamadas.contains("estado:o1:completada"))
    }
}
