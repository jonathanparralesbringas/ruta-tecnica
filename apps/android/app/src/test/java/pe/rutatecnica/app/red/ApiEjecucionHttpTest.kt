package pe.rutatecnica.app.red

import kotlinx.coroutines.test.runTest
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import okhttp3.mockwebserver.SocketPolicy
import org.junit.After
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import pe.rutatecnica.app.datos.EstadoOrden
import pe.rutatecnica.app.datos.EtiquetaFoto
import pe.rutatecnica.app.datos.ResultadoPaso

class ApiEjecucionHttpTest {
    private lateinit var servidor: MockWebServer
    private lateinit var api: ApiEjecucionHttp

    @Before fun preparar() {
        servidor = MockWebServer().also { it.start() }
        api = ApiEjecucionHttp(servidor.url("/").toString(), "llave", nuevoId = { "id-fijo" })
    }

    @After fun cerrar() = servidor.shutdown()

    private suspend fun fallo(bloque: suspend () -> Unit): ErrorApi = try { bloque(); throw AssertionError("debía fallar") } catch (e: ErrorApi) { e }

    @Test fun `cambiar el estado manda el origen app y el nuevo estado`() = runTest {
        servidor.enqueue(MockResponse().setBody("""[{"id":"o1"}]"""))
        api.cambiarEstado("tok", "o1", EstadoOrden.EN_CAMINO)
        val p = servidor.takeRequest()
        assertEquals("PATCH", p.method)
        assertEquals("eq.o1", p.requestUrl!!.queryParameter("id"))
        assertEquals("app", p.getHeader("x-origen"))
        assertEquals("Bearer tok", p.getHeader("Authorization"))
        assertEquals("""{"estado":"en_camino"}""", p.body.readUtf8())
    }

    @Test fun `si no se cambio ninguna fila avisa en vez de fingir que guardo`() = runTest {
        servidor.enqueue(MockResponse().setBody("[]"))
        assertEquals(TipoErrorApi.OTRO, fallo { api.cambiarEstado("t", "o1", EstadoOrden.EN_CAMINO) }.tipo)
    }

    @Test fun `una regla de la base de datos llega con su mensaje`() = runTest {
        servidor.enqueue(MockResponse().setResponseCode(400).setBody("""{"code":"RT001","details":null,"hint":null,"message":"Faltan pasos obligatorios por completar"}"""))
        val e = fallo { api.cambiarEstado("t", "o1", EstadoOrden.COMPLETADA) }
        assertEquals(TipoErrorApi.REGLA, e.tipo)
        assertEquals("Faltan pasos obligatorios por completar", e.message)
    }

    @Test fun `otros errores del servidor no muestran su texto`() = runTest {
        servidor.enqueue(MockResponse().setResponseCode(403).setBody("""{"code":"42501","message":"new row violates row-level security policy"}"""))
        assertEquals(TipoErrorApi.OTRO, fallo { api.guardarNotas("t", "o1", "x") }.tipo)
        servidor.enqueue(MockResponse().setResponseCode(401).setBody("{}"))
        assertEquals(TipoErrorApi.SESION_CADUCADA, fallo { api.guardarNotas("t", "o1", "x") }.tipo)
    }

    @Test fun `sin conexion da error de red`() = runTest {
        servidor.enqueue(MockResponse().setSocketPolicy(SocketPolicy.DISCONNECT_AT_START))
        assertEquals(TipoErrorApi.RED, fallo { api.guardarNotas("t", "o1", "x") }.tipo)
    }

    @Test fun `lee los pasos en orden y omite resultados desconocidos`() = runTest {
        servidor.enqueue(MockResponse().setBody("""[
          {"id":"p1","orden":1,"descripcion":"Revisar presión","obligatorio":true,"resultado":"pendiente","observacion":null},
          {"id":"p2","orden":2,"descripcion":"Limpiar","obligatorio":false,"resultado":"con_observacion","observacion":"sucio"},
          {"id":"p3","orden":3,"descripcion":"Raro","obligatorio":true,"resultado":"futuro","observacion":null}]"""))
        val pasos = api.pasos("t", "o1")
        assertEquals(listOf("p1", "p2"), pasos.map { it.id })
        assertEquals(ResultadoPaso.CON_OBSERVACION, pasos[1].resultado)
        assertEquals("sucio", pasos[1].observacion)
        val url = servidor.takeRequest().requestUrl!!
        assertEquals("eq.o1", url.queryParameter("orden_id"))
        assertEquals("orden.asc", url.queryParameter("order"))
    }

    @Test fun `marcar un paso manda resultado y observacion nula cuando no hay`() = runTest {
        servidor.enqueue(MockResponse().setBody("""[{"id":"p1"}]"""))
        api.marcarPaso("t", "p1", ResultadoPaso.HECHO, null)
        assertEquals("""{"resultado":"hecho","observacion":null}""", servidor.takeRequest().body.readUtf8())
    }

    @Test fun `agrega un material y devuelve la fila creada`() = runTest {
        servidor.enqueue(MockResponse().setBody("""[{"id":"m1","nombre":"Tubo \"PVC\"","cantidad":2.5,"unidad":"m"}]"""))
        val m = api.agregarMaterial("t", "o1", "Tubo \"PVC\"", 2.5, "m")
        assertEquals("m1", m.id)
        assertEquals(2.5, m.cantidad, 0.0)
        val p = servidor.takeRequest()
        assertEquals("POST", p.method)
        assertEquals("return=representation", p.getHeader("Prefer"))
        val cuerpo = p.body.readUtf8()
        assertTrue(cuerpo, cuerpo.contains("\"orden_id\":\"o1\"") && cuerpo.contains("Tubo \\\"PVC\\\"") && cuerpo.contains("\"cantidad\":2.5"))
    }

    @Test fun `subir una foto sube el archivo y luego registra la evidencia`() = runTest {
        servidor.enqueue(MockResponse().setBody("""{"Key":"evidencias/e1/o1/id-fijo.jpg"}"""))
        servidor.enqueue(MockResponse().setBody("""[{"id":"f1","etiqueta":"despues","ruta_archivo":"e1/o1/id-fijo.jpg","tomada_en":"2027-01-04T15:00:00.5+00:00"}]"""))
        val foto = api.subirFoto("tok", "e1", "o1", "u1", EtiquetaFoto.DESPUES, byteArrayOf(9, 8, 7))
        assertEquals(EtiquetaFoto.DESPUES, foto.etiqueta)
        assertEquals("e1/o1/id-fijo.jpg", foto.ruta)
        val subida = servidor.takeRequest()
        assertEquals("POST", subida.method)
        assertEquals("/storage/v1/object/evidencias/e1/o1/id-fijo.jpg", subida.path)
        assertEquals("image/jpeg", subida.getHeader("Content-Type"))
        assertEquals("Bearer tok", subida.getHeader("Authorization"))
        assertArrayEquals(byteArrayOf(9, 8, 7), subida.body.readByteArray())
        val registro = servidor.takeRequest().body.readUtf8()
        assertTrue(registro, registro.contains("\"ruta_archivo\":\"e1/o1/id-fijo.jpg\"") && registro.contains("\"creada_por\":\"u1\"") && registro.contains("\"etiqueta\":\"despues\""))
    }

    @Test fun `si falla la subida del archivo no se registra la evidencia`() = runTest {
        servidor.enqueue(MockResponse().setResponseCode(403).setBody("""{"statusCode":"403","message":"new row violates row-level security policy"}"""))
        fallo { api.subirFoto("t", "e1", "o1", "u1", EtiquetaFoto.ANTES, byteArrayOf(1)) }
        assertEquals(1, servidor.requestCount)
    }

    @Test fun `la foto 11 la rechaza la base de datos con su mensaje`() = runTest {
        servidor.enqueue(MockResponse().setBody("{}"))
        servidor.enqueue(MockResponse().setResponseCode(400).setBody("""{"code":"RT001","message":"Una orden admite hasta 10 fotos"}"""))
        assertEquals("Una orden admite hasta 10 fotos", fallo { api.subirFoto("t", "e1", "o1", "u1", EtiquetaFoto.ANTES, byteArrayOf(1)) }.message)
    }

    @Test fun `descarga una foto con el token y devuelve sus bytes`() = runTest {
        servidor.enqueue(MockResponse().setBody(okio.Buffer().write(byteArrayOf(1, 2, 3))))
        assertArrayEquals(byteArrayOf(1, 2, 3), api.descargarFoto("tok", "e1/o1/a.jpg"))
        val p = servidor.takeRequest()
        assertEquals("/storage/v1/object/authenticated/evidencias/e1/o1/a.jpg", p.path)
        assertEquals("Bearer tok", p.getHeader("Authorization"))
    }

    @Test fun `lee las fotos y omite las que no se entienden`() = runTest {
        servidor.enqueue(MockResponse().setBody("""[
          {"id":"f1","etiqueta":"antes","ruta_archivo":"a","tomada_en":"2027-01-04T15:00:00+00:00"},
          {"id":"f2","etiqueta":null,"ruta_archivo":"b","tomada_en":"2027-01-04T15:00:00+00:00"},
          {"id":"f3","etiqueta":"durante","ruta_archivo":"c","tomada_en":"basura"}]"""))
        assertEquals(listOf("f1"), api.fotos("t", "o1").map { it.id })
    }

    @Test fun `quitar un material filtra por su id`() = runTest {
        servidor.enqueue(MockResponse().setResponseCode(204))
        api.quitarMaterial("t", "m9")
        val p = servidor.takeRequest()
        assertEquals("DELETE", p.method)
        assertEquals("eq.m9", p.requestUrl!!.queryParameter("id"))
        assertNull(p.getHeader("x-origen"))
    }

    @Test fun `la ubicacion viaja en cabeceras y no en el cuerpo`() = runTest {
        servidor.enqueue(MockResponse().setBody("""[{"id":"o1"}]"""))
        api.cambiarEstado("tok", "o1", EstadoOrden.EN_EJECUCION, pe.rutatecnica.app.ordenes.Ubicacion(-12.0464, -77.0428, 12f))
        val p = servidor.takeRequest()
        assertEquals("-12.046400", p.getHeader("x-latitud"))
        assertEquals("-77.042800", p.getHeader("x-longitud"))
        assertNull(p.getHeader("x-ubicacion"))
        assertEquals("""{"estado":"en_ejecucion"}""", p.body.readUtf8())
    }

    @Test fun `sin ubicacion se manda el motivo`() = runTest {
        servidor.enqueue(MockResponse().setBody("""[{"id":"o1"}]"""))
        api.cambiarEstado("tok", "o1", EstadoOrden.COMPLETADA, null, pe.rutatecnica.app.ordenes.MotivoSinUbicacion.DENEGADA)
        val p = servidor.takeRequest()
        assertEquals("denegada", p.getHeader("x-ubicacion"))
        assertNull(p.getHeader("x-latitud"))
    }

    @Test fun `subir la firma sube el PNG y registra la evidencia con el firmante`() = runTest {
        servidor.enqueue(MockResponse().setBody("""{"Key":"x"}"""))
        servidor.enqueue(MockResponse().setBody("""[{"id":"f1","firmante":"Rosa Medina","ruta_archivo":"e1/o1/firma-id-fijo.png","tomada_en":"2027-01-04T15:00:00+00:00"}]"""))
        val f = api.subirFirma("tok", "e1", "o1", "u1", "Rosa Medina", byteArrayOf(1, 2, 3))
        assertEquals("Rosa Medina", f.firmante)
        val subida = servidor.takeRequest()
        assertEquals("/storage/v1/object/evidencias/e1/o1/firma-id-fijo.png", subida.path)
        assertEquals("image/png", subida.getHeader("Content-Type"))
        val registro = servidor.takeRequest().body.readUtf8()
        assertTrue(registro.contains(""""tipo":"firma"""") && registro.contains(""""firmante":"Rosa Medina""""))
    }

    @Test fun `la firma de la orden se lee y si no hay devuelve nulo`() = runTest {
        servidor.enqueue(MockResponse().setBody("[]"))
        assertNull(api.firma("t", "o1"))
        servidor.enqueue(MockResponse().setBody("""[{"id":"f1","firmante":"Rosa","ruta_archivo":"e1/o1/f.png","tomada_en":"2027-01-04T15:00:00+00:00"}]"""))
        assertEquals("Rosa", api.firma("t", "o1")!!.firmante)
        servidor.takeRequest()
        assertEquals("eq.firma", servidor.takeRequest().requestUrl!!.queryParameter("tipo"))
    }

    @Test fun `el motivo sin firma se guarda y se puede borrar`() = runTest {
        servidor.enqueue(MockResponse().setBody("""[{"id":"o1"}]"""))
        api.guardarMotivoSinFirma("t", "o1", "No estaba")
        assertEquals("""{"motivo_sin_firma":"No estaba"}""", servidor.takeRequest().body.readUtf8())
        servidor.enqueue(MockResponse().setBody("""[{"id":"o1"}]"""))
        api.guardarMotivoSinFirma("t", "o1", null)
        assertEquals("""{"motivo_sin_firma":null}""", servidor.takeRequest().body.readUtf8())
    }

    @Test fun `un cambio hecho sin conexion manda la hora real en la cabecera`() = runTest {
        servidor.enqueue(MockResponse().setBody("""[{"id":"o1"}]"""))
        api.cambiarEstado("tok", "o1", EstadoOrden.EN_CAMINO, ocurrioEn = java.time.Instant.parse("2027-01-04T14:02:03Z"))
        assertEquals("2027-01-04T14:02:03Z", servidor.takeRequest().getHeader("x-ocurrio-en"))
    }

    @Test fun `reportar un incidente manda su id y repetirlo no es un error`() = runTest {
        servidor.enqueue(MockResponse().setResponseCode(201).setBody("""[{"id":"i1"}]"""))
        api.reportarIncidente("tok", "o1", "i1", "Sin acceso")
        val p = servidor.takeRequest()
        assertEquals("POST", p.method)
        assertEquals("/rest/v1/incidentes", p.requestUrl!!.encodedPath)
        assertEquals("""{"id":"i1","orden_id":"o1","motivo":"Sin acceso"}""", p.body.readUtf8())
        servidor.enqueue(MockResponse().setResponseCode(409).setBody("""{"code":"23505","message":"duplicate key"}"""))
        api.reportarIncidente("tok", "o1", "i1", "Sin acceso")
        servidor.enqueue(MockResponse().setResponseCode(400).setBody("""{"code":"RT001","message":"No se reportan incidentes en una orden cancelada"}"""))
        assertEquals(TipoErrorApi.REGLA, fallo { api.reportarIncidente("tok", "o1", "i2", "Otro") }.tipo)
    }

    @Test fun `los comentarios se leen con su autor y comentar manda el id y tolera el reenvio`() = runTest {
        servidor.enqueue(MockResponse().setBody("""[{"id":"k1","texto":"Pasa por recepción","creado_en":"2027-01-04T15:00:00+00:00","autor":{"nombre_completo":"Lucía Paredes"}}]"""))
        val lista = api.comentarios("tok", "o1")
        val g = servidor.takeRequest()
        assertEquals("eq.o1", g.requestUrl!!.queryParameter("orden_id"))
        assertEquals("creado_en.asc", g.requestUrl!!.queryParameter("order"))
        assertEquals(listOf(ComentarioApp("k1", "Lucía Paredes", "Pasa por recepción", "2027-01-04T15:00:00+00:00")), lista)
        servidor.enqueue(MockResponse().setResponseCode(201).setBody("""[{"id":"k2"}]"""))
        api.comentar("tok", "o1", "k2", "Voy en camino")
        val p = servidor.takeRequest()
        assertEquals("/rest/v1/comentarios", p.requestUrl!!.encodedPath)
        assertEquals("""{"id":"k2","orden_id":"o1","texto":"Voy en camino"}""", p.body.readUtf8())
        servidor.enqueue(MockResponse().setResponseCode(409).setBody("""{"code":"23505","message":"duplicate key"}"""))
        api.comentar("tok", "o1", "k2", "Voy en camino")
    }

    @Test fun `los avisos sin leer se piden del mas viejo al mas nuevo y se marcan leidos`() = runTest {
        servidor.enqueue(MockResponse().setBody("""[{"id":"a1","tipo":"orden_asignada","orden_id":"o9","titulo":"Nueva orden #9","cuerpo":"Te asignaron la orden #9."}]"""))
        val avisos = api.avisosSinLeer("tok")
        val p = servidor.takeRequest()
        assertEquals("is.null", p.requestUrl!!.queryParameter("leida_en"))
        assertEquals("creada_en.asc", p.requestUrl!!.queryParameter("order"))
        assertEquals(listOf(AvisoApp("a1", "orden_asignada", "o9", "Nueva orden #9", "Te asignaron la orden #9.")), avisos)
        servidor.enqueue(MockResponse().setBody("[]"))
        api.marcarAvisosLeidos("tok", listOf("a1", "a2"))
        val m = servidor.takeRequest()
        assertEquals("PATCH", m.method)
        assertEquals("in.(a1,a2)", m.requestUrl!!.queryParameter("id"))
        assertTrue(m.body.readUtf8().contains("leida_en"))
        api.marcarAvisosLeidos("tok", emptyList())
        assertEquals(2, servidor.requestCount)
    }
}
