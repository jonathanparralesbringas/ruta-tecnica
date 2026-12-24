package pe.rutatecnica.app.ordenes

import java.time.Instant
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import pe.rutatecnica.app.datos.EstadoOrden
import pe.rutatecnica.app.datos.EtiquetaFoto
import pe.rutatecnica.app.datos.Firma
import pe.rutatecnica.app.datos.Foto
import pe.rutatecnica.app.datos.Material
import pe.rutatecnica.app.datos.PasoOrden
import pe.rutatecnica.app.datos.ResultadoPaso
import pe.rutatecnica.app.red.ApiEjecucion
import pe.rutatecnica.app.red.ErrorApi
import pe.rutatecnica.app.red.TipoErrorApi

internal class EjecucionFalsa : ApiEjecucion {
    var error: ErrorApi? = null
    val llamadas = mutableListOf<String>()
    var pasos = listOf(PasoOrden("p1", 1, "Revisar", true, ResultadoPaso.PENDIENTE, null))
    var materiales = listOf<Material>()
    var fotos = listOf<Foto>()
    var token: String? = null
    var firma: Firma? = null
    val lugares = mutableListOf<String>()
    val horas = mutableListOf<Instant?>()
    val incidentes = mutableListOf<String>()
    var avisos = listOf<pe.rutatecnica.app.red.AvisoApp>()
    val leidos = mutableListOf<String>()
    /** Cuál es el estado del servidor por orden; `null` en el mapa = no se ve (otro técnico). */
    val estadosPorOrden = mutableMapOf<String, EstadoOrden?>()

    private fun registrar(t: String, texto: String) { token = t; llamadas += texto; error?.let { throw it } }

    override suspend fun cambiarEstado(accessToken: String, ordenId: String, nuevo: EstadoOrden, ubicacion: Ubicacion?, motivo: MotivoSinUbicacion?, ocurrioEn: Instant?) {
        horas += ocurrioEn
        lugares += "${nuevo.clave}:${ubicacion?.latitud}:${motivo?.clave}"
        registrar(accessToken, "estado:$ordenId:${nuevo.clave}")
    }
    override suspend fun firma(accessToken: String, ordenId: String): Firma? { registrar(accessToken, "firma"); return firma }
    override suspend fun subirFirma(accessToken: String, empresaId: String, ordenId: String, userId: String, firmante: String, png: ByteArray, evidenciaId: String?): Firma {
        registrar(accessToken, "subirfirma:$firmante:${png.size}")
        return Firma("fi1", firmante, "$empresaId/$ordenId/firma.png", Instant.EPOCH)
    }
    var estadoServidor: EstadoOrden? = EstadoOrden.EN_EJECUCION
    var consultasEstado = 0
    override suspend fun estado(accessToken: String, ordenId: String): EstadoOrden? { token = accessToken; error?.let { throw it }; consultasEstado++; return if (estadosPorOrden.containsKey(ordenId)) estadosPorOrden[ordenId] else estadoServidor }
    override suspend fun reportarIncidente(accessToken: String, ordenId: String, id: String, motivo: String) = registrar(accessToken, "incidente:$ordenId:$id:$motivo").also { incidentes += motivo }
    val comentariosServidor = mutableListOf<pe.rutatecnica.app.red.ComentarioApp>()
    val comentariosEnviados = mutableListOf<String>()
    override suspend fun comentarios(accessToken: String, ordenId: String): List<pe.rutatecnica.app.red.ComentarioApp> { registrar(accessToken, "comentarios"); return comentariosServidor }
    override suspend fun comentar(accessToken: String, ordenId: String, id: String, texto: String) = registrar(accessToken, "comentario:$ordenId:$id").also { comentariosEnviados += texto }
    override suspend fun avisosSinLeer(accessToken: String): List<pe.rutatecnica.app.red.AvisoApp> { registrar(accessToken, "avisos"); return avisos }
    override suspend fun marcarAvisosLeidos(accessToken: String, ids: List<String>) { registrar(accessToken, "leidos:${ids.size}"); leidos += ids }
    override suspend fun guardarMotivoSinFirma(accessToken: String, ordenId: String, motivo: String?) = registrar(accessToken, "motivofirma:$motivo")
    override suspend fun pasos(accessToken: String, ordenId: String): List<PasoOrden> { registrar(accessToken, "pasos"); return pasos }
    override suspend fun marcarPaso(accessToken: String, pasoId: String, resultado: ResultadoPaso, observacion: String?) = registrar(accessToken, "paso:$pasoId:${resultado.clave}:$observacion")
    override suspend fun guardarNotas(accessToken: String, ordenId: String, notas: String?) = registrar(accessToken, "notas:$notas")
    override suspend fun materiales(accessToken: String, ordenId: String): List<Material> { registrar(accessToken, "materiales"); return materiales }
    override suspend fun agregarMaterial(accessToken: String, ordenId: String, nombre: String, cantidad: Double, unidad: String?, id: String?): Material {
        registrar(accessToken, "material:$nombre:$cantidad:$unidad")
        return Material("m1", nombre, cantidad, unidad)
    }
    override suspend fun quitarMaterial(accessToken: String, materialId: String) = registrar(accessToken, "quitar:$materialId")
    override suspend fun fotos(accessToken: String, ordenId: String): List<Foto> { registrar(accessToken, "fotos"); return fotos }
    override suspend fun subirFoto(accessToken: String, empresaId: String, ordenId: String, userId: String, etiqueta: EtiquetaFoto, jpeg: ByteArray, evidenciaId: String?): Foto {
        registrar(accessToken, "foto:${etiqueta.clave}:${jpeg.size}")
        return Foto("f1", etiqueta, "$empresaId/$ordenId/x.jpg", Instant.EPOCH)
    }
    override suspend fun descargarFoto(accessToken: String, ruta: String): ByteArray { registrar(accessToken, "bajar:$ruta"); return byteArrayOf(1, 2) }
}

class ServicioEjecucionTest {
    private val api = EjecucionFalsa()
    private val servicio = ServicioEjecucion({ "token-vigente" }, api)
    private val orden = orden("o1", 1, "2027-01-04T15:00:00Z", EstadoOrden.EN_EJECUCION)
    private val pendiente = PasoOrden("p1", 1, "Revisar", true, ResultadoPaso.PENDIENTE, null)

    @Test fun `avanzar pasa al siguiente estado usando el token vigente`() = runTest {
        val r = servicio.avanzar(orden.copy(estado = EstadoOrden.ASIGNADA), emptyList())
        assertEquals(Resultado.Ok(EstadoOrden.EN_CAMINO), r)
        assertEquals(listOf("estado:o1:en_camino"), api.llamadas)
        assertEquals("token-vigente", api.token)
    }

    @Test fun `terminar con pasos obligatorios pendientes avisa sin llamar al servidor`() = runTest {
        val r = servicio.avanzar(orden, listOf(pendiente)) as Resultado.Error
        assertEquals(MensajesEjecucion.FALTAN_PASOS, r.mensaje)
        assertTrue(api.llamadas.isEmpty())
    }

    @Test fun `terminar con todo resuelto completa la orden`() = runTest {
        val resuelto = pendiente.copy(resultado = ResultadoPaso.HECHO)
        assertEquals(Resultado.Ok(EstadoOrden.COMPLETADA), servicio.avanzar(orden, listOf(resuelto), DatosAvance(hayFirma = true)))
    }

    @Test fun `terminar sin firma ni motivo avisa sin llamar al servidor`() = runTest {
        val resuelto = pendiente.copy(resultado = ResultadoPaso.HECHO)
        assertEquals(MensajesEjecucion.FALTA_FIRMA, (servicio.avanzar(orden, listOf(resuelto)) as Resultado.Error).mensaje)
        assertEquals(MensajesEjecucion.FALTA_FIRMA, (servicio.avanzar(orden, listOf(resuelto), DatosAvance(motivoSinFirma = "   ")) as Resultado.Error).mensaje)
        assertTrue(api.llamadas.isEmpty())
        assertTrue(servicio.avanzar(orden, listOf(resuelto), DatosAvance(motivoSinFirma = "El cliente no estaba")) is Resultado.Ok)
    }

    @Test fun `al llegar y al terminar viaja la ubicacion o el motivo, y en camino nada`() = runTest {
        val lugar = Ubicacion(-12.05, -77.04)
        servicio.avanzar(orden.copy(estado = EstadoOrden.ASIGNADA), emptyList(), DatosAvance(ubicacion = lugar))
        servicio.avanzar(orden.copy(estado = EstadoOrden.EN_CAMINO), emptyList(), DatosAvance(ubicacion = lugar))
        servicio.avanzar(orden, emptyList(), DatosAvance(motivoSinUbicacion = MotivoSinUbicacion.DENEGADA, hayFirma = true))
        assertEquals(listOf("en_camino:null:null", "en_ejecucion:-12.05:null", "completada:null:denegada"), api.lugares)
    }

    @Test fun `la firma pide nombre y dibujo antes de subir`() = runTest {
        assertEquals(MensajesEjecucion.NOMBRE_FIRMANTE, (servicio.subirFirma("o1", "e1", "u1", "  ", byteArrayOf(1)) as Resultado.Error).mensaje)
        assertEquals(MensajesEjecucion.FIRMA_VACIA, (servicio.subirFirma("o1", "e1", "u1", "Rosa", null) as Resultado.Error).mensaje)
        assertEquals(MensajesEjecucion.FIRMA_VACIA, (servicio.subirFirma("o1", "e1", "u1", "Rosa", ByteArray(0)) as Resultado.Error).mensaje)
        assertTrue(api.llamadas.isEmpty())
        val f = (servicio.subirFirma("o1", "e1", "u1", "  Rosa Medina ", byteArrayOf(1, 2, 3)) as Resultado.Ok).valor
        assertEquals("Rosa Medina", f.firmante)
        assertEquals(listOf("subirfirma:Rosa Medina:3"), api.llamadas)
    }

    @Test fun `el motivo sin firma se recorta, se puede borrar y tiene limite`() = runTest {
        assertEquals(Resultado.Ok<String?>("No estaba"), servicio.guardarMotivoSinFirma("o1", " No estaba "))
        assertEquals(Resultado.Ok<String?>(null), servicio.guardarMotivoSinFirma("o1", "  "))
        assertEquals(listOf("motivofirma:No estaba", "motivofirma:null"), api.llamadas)
        assertEquals(MensajesEjecucion.MOTIVO_LARGO, (servicio.guardarMotivoSinFirma("o1", "a".repeat(501)) as Resultado.Error).mensaje)
    }

    @Test fun `una orden cerrada no avanza`() = runTest {
        assertTrue(servicio.avanzar(orden.copy(estado = EstadoOrden.COMPLETADA), emptyList()) is Resultado.Error)
        assertTrue(api.llamadas.isEmpty())
    }

    @Test fun `con observacion exige texto y lo guarda limpio`() = runTest {
        assertEquals(MensajesEjecucion.OBSERVACION, (servicio.marcarPaso("o1", pendiente, ResultadoPaso.CON_OBSERVACION, "  ") as Resultado.Error).mensaje)
        val r = servicio.marcarPaso("o1", pendiente, ResultadoPaso.CON_OBSERVACION, "  presión baja ") as Resultado.Ok
        assertEquals("presión baja", r.valor.observacion)
        assertEquals(listOf("paso:p1:con_observacion:presión baja"), api.llamadas)
    }

    @Test fun `cambiar de observacion a hecho borra la observacion`() = runTest {
        val r = servicio.marcarPaso("o1", pendiente.copy(resultado = ResultadoPaso.CON_OBSERVACION, observacion = "x"), ResultadoPaso.HECHO, "x") as Resultado.Ok
        assertEquals(null, r.valor.observacion)
        assertEquals(listOf("paso:p1:hecho:null"), api.llamadas)
    }

    @Test fun `las notas se recortan y las vacias se guardan como nulas`() = runTest {
        assertEquals(Resultado.Ok<String?>("listo"), servicio.guardarNotas("o1", "  listo "))
        assertEquals(Resultado.Ok<String?>(null), servicio.guardarNotas("o1", "   "))
        assertEquals(listOf("notas:listo", "notas:null"), api.llamadas)
        assertEquals(MensajesEjecucion.NOTAS_LARGAS, (servicio.guardarNotas("o1", "a".repeat(4001)) as Resultado.Error).mensaje)
    }

    @Test fun `material valida nombre y cantidad antes de llamar`() = runTest {
        assertEquals(MensajesEjecucion.NOMBRE_MATERIAL, (servicio.agregarMaterial("o1", " ", "2", "") as Resultado.Error).mensaje)
        assertEquals(MensajesEjecucion.CANTIDAD, (servicio.agregarMaterial("o1", "Tubo", "0", "") as Resultado.Error).mensaje)
        assertTrue(api.llamadas.isEmpty())
        val m = (servicio.agregarMaterial("o1", " Tubo ", "2,5", " m ") as Resultado.Ok).valor
        assertEquals(Material(m.id, "Tubo", 2.5, "m"), m)
        assertTrue(m.id.isNotBlank())
    }

    @Test fun `la foto numero 11 se rechaza sin subir nada`() = runTest {
        val r = servicio.subirFoto("o1", "e1", "u1", EtiquetaFoto.ANTES, byteArrayOf(1), yaSubidas = 10) as Resultado.Error
        assertEquals(MensajesEjecucion.MAX_FOTOS, r.mensaje)
        assertTrue(api.llamadas.isEmpty())
        assertTrue(servicio.subirFoto("o1", "e1", "u1", EtiquetaFoto.DESPUES, byteArrayOf(1, 2, 3), yaSubidas = 9) is Resultado.Ok)
    }

    @Test fun `una regla del servidor se muestra tal cual`() = runTest {
        api.error = ErrorApi(TipoErrorApi.REGLA, "Los pasos se marcan mientras la orden está en ejecución")
        assertEquals("Los pasos se marcan mientras la orden está en ejecución", (servicio.marcarPaso("o1", pendiente, ResultadoPaso.HECHO, null) as Resultado.Error).mensaje)
    }

    @Test fun `la falta de red y la sesion caducada tienen su propio mensaje`() = runTest {
        api.error = ErrorApi(TipoErrorApi.RED)
        assertEquals(MensajesEjecucion.RED, (servicio.pasos("o1") as Resultado.Error).mensaje)
        api.error = ErrorApi(TipoErrorApi.SESION_CADUCADA)
        assertTrue((servicio.pasos("o1") as Resultado.Error).sesionCaducada)
        api.error = ErrorApi(TipoErrorApi.OTRO, "HTTP 500")
        assertEquals(MensajesEjecucion.DESCONOCIDO, (servicio.pasos("o1") as Resultado.Error).mensaje)
    }

    @Test fun `si no hay token vigente no se llama al servidor`() = runTest {
        val s = ServicioEjecucion({ throw ErrorApi(TipoErrorApi.SESION_CADUCADA) }, api)
        assertTrue((s.pasos("o1") as Resultado.Error).sesionCaducada)
        assertTrue(api.llamadas.isEmpty())
    }
}
