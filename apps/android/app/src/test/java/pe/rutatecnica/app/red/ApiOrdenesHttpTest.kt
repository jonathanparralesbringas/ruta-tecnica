package pe.rutatecnica.app.red

import java.time.Instant
import kotlinx.coroutines.test.runTest
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import okhttp3.mockwebserver.SocketPolicy
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import pe.rutatecnica.app.datos.EstadoOrden
import pe.rutatecnica.app.datos.Prioridad

class ApiOrdenesHttpTest {
    private lateinit var servidor: MockWebServer
    private lateinit var api: ApiOrdenesHttp
    private val desde = Instant.parse("2027-01-04T05:00:00Z")
    private val hasta = Instant.parse("2027-01-05T05:00:00Z")

    @Before fun preparar() {
        servidor = MockWebServer().also { it.start() }
        api = ApiOrdenesHttp(servidor.url("/").toString(), "llave-publica")
    }

    @After fun cerrar() = servidor.shutdown()

    private val completa = """
        {"id":"o1","numero":12,"estado":"asignada","prioridad":"alta","programada_para":"2027-01-04T14:30:00+00:00",
         "descripcion":"No enfría","observaciones":"Pedir acceso en recepción",
         "clientes":{"nombre":"Clínica San Felipe","telefono":"+51 987 654 321"},
         "sitios":{"nombre":"Sede Central","direccion":"Av. Brasil 100","referencia":"Frente al parque","latitud":-12.0464,"longitud":-77.0428,
                   "contacto_nombre":"Rosa","contacto_telefono":"999 888 777"},
         "tipos_servicio":{"nombre":"Mantenimiento"}}
    """.trimIndent()

    @Test fun `pide las ordenes del rango con el token y los datos relacionados`() = runTest {
        servidor.enqueue(MockResponse().setBody("[]"))
        api.agenda("token-1", desde, hasta)
        val p = servidor.takeRequest()
        assertEquals("llave-publica", p.getHeader("apikey"))
        assertEquals("Bearer token-1", p.getHeader("Authorization"))
        val url = p.requestUrl!!
        assertEquals("/rest/v1/ordenes", url.encodedPath)
        assertEquals(listOf("gte.2027-01-04T05:00:00Z", "lt.2027-01-05T05:00:00Z"), url.queryParameterValues("programada_para"))
        assertEquals("programada_para.asc,numero.asc", url.queryParameter("order"))
        val columnas = url.queryParameter("select")!!
        assertTrue(columnas, columnas.contains("clientes(nombre,telefono)") && columnas.contains("contacto_telefono") && columnas.contains("observaciones"))
    }

    @Test fun `convierte una orden completa`() = runTest {
        servidor.enqueue(MockResponse().setBody("[$completa]"))
        val o = api.agenda("t", desde, hasta).single()
        assertEquals(12L, o.numero)
        assertEquals(EstadoOrden.ASIGNADA, o.estado)
        assertEquals(Prioridad.ALTA, o.prioridad)
        assertEquals(Instant.parse("2027-01-04T14:30:00Z"), o.programadaPara)
        assertEquals("Clínica San Felipe", o.clienteNombre)
        assertEquals("+51 987 654 321", o.clienteTelefono)
        assertEquals("Pedir acceso en recepción", o.observaciones)
        assertEquals("Mantenimiento", o.tipoServicio)
        assertEquals(-12.0464, o.sitio.latitud!!, 0.0)
        assertEquals("Rosa", o.sitio.contactoNombre)
        assertEquals("999 888 777", o.sitio.contactoTelefono)
    }

    @Test fun `acepta campos vacios y sin tipo de servicio`() = runTest {
        servidor.enqueue(
            MockResponse().setBody(
                """[{"id":"o2","numero":13,"estado":"pendiente","prioridad":"normal","programada_para":"2027-01-04T15:00:00.123456+00:00",
                    "descripcion":null,"observaciones":null,"clientes":{"nombre":"Cliente","telefono":null},
                    "sitios":{"nombre":"Sitio","direccion":null,"referencia":null,"latitud":null,"longitud":null,"contacto_nombre":null,"contacto_telefono":null},
                    "tipos_servicio":null,"campo_nuevo":1}]""",
            ),
        )
        val o = api.agenda("t", desde, hasta).single()
        assertNull(o.tipoServicio)
        assertNull(o.sitio.latitud)
        assertNull(o.clienteTelefono)
    }

    @Test fun `una orden que no se entiende se omite sin romper la agenda`() = runTest {
        val rara = completa.replace("\"asignada\"", "\"estado_del_futuro\"").replace("\"o1\"", "\"o9\"")
        servidor.enqueue(MockResponse().setBody("[$rara,$completa]"))
        assertEquals(listOf("o1"), api.agenda("t", desde, hasta).map { it.id })
    }

    @Test fun `token vencido da sesion caducada`() = runTest {
        servidor.enqueue(MockResponse().setResponseCode(401).setBody("""{"message":"JWT expired"}"""))
        try { api.agenda("t", desde, hasta); throw AssertionError("debía fallar") } catch (e: ErrorApi) {
            assertEquals(TipoErrorApi.SESION_CADUCADA, e.tipo)
        }
    }

    @Test fun `sin conexion da error de red`() = runTest {
        servidor.enqueue(MockResponse().setSocketPolicy(SocketPolicy.DISCONNECT_AT_START))
        try { api.agenda("t", desde, hasta); throw AssertionError("debía fallar") } catch (e: ErrorApi) {
            assertEquals(TipoErrorApi.RED, e.tipo)
        }
    }

    @Test fun `un error del servidor o una respuesta rara dan error generico`() = runTest {
        servidor.enqueue(MockResponse().setResponseCode(500))
        servidor.enqueue(MockResponse().setBody("<html>no es json</html>"))
        repeat(2) {
            try { api.agenda("t", desde, hasta); throw AssertionError("debía fallar") } catch (e: ErrorApi) {
                assertEquals(TipoErrorApi.OTRO, e.tipo)
            }
        }
    }
}
