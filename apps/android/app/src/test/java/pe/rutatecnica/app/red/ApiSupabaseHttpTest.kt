package pe.rutatecnica.app.red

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
import pe.rutatecnica.app.datos.Rol

class ApiSupabaseHttpTest {
    private lateinit var servidor: MockWebServer
    private lateinit var api: ApiSupabaseHttp

    @Before fun preparar() {
        servidor = MockWebServer().also { it.start() }
        api = ApiSupabaseHttp(servidor.url("/").toString(), "llave-publica", ahora = { 1_000L })
    }

    @After fun cerrar() = servidor.shutdown()

    private fun tokenOk() = MockResponse().setBody(
        """{"access_token":"A","refresh_token":"R","expires_in":3600,"token_type":"bearer","user":{"id":"u1","email":"ana@empresa.pe","role":"authenticated"}}""",
    )

    @Test fun `iniciar sesion envia correo y clave con la llave y devuelve los tokens`() = runTest {
        servidor.enqueue(tokenOk())
        val t = api.iniciarSesion("ana@empresa.pe", "clave \"rara\" \\ ñ")
        assertEquals(TokensAuth("A", "R", 4_600L, "u1", "ana@empresa.pe"), t)
        val pedido = servidor.takeRequest()
        assertEquals("/auth/v1/token?grant_type=password", pedido.path)
        assertEquals("llave-publica", pedido.getHeader("apikey"))
        val cuerpo = pedido.body.readUtf8()
        assertTrue(cuerpo, cuerpo.contains("\"email\":\"ana@empresa.pe\""))
        assertTrue("las comillas y barras de la clave deben ir escapadas: $cuerpo", cuerpo.contains("clave \\\"rara\\\" \\\\ ñ"))
    }

    @Test fun `recuperar clave envia solo el correo y acepta la respuesta vacia`() = runTest {
        servidor.enqueue(MockResponse().setResponseCode(200).setBody("{}"))
        api.recuperarClave("ana@empresa.pe")
        val pedido = servidor.takeRequest()
        assertEquals("/auth/v1/recover", pedido.path)
        assertEquals("llave-publica", pedido.getHeader("apikey"))
        assertEquals("{\"email\":\"ana@empresa.pe\"}", pedido.body.readUtf8())
    }

    @Test fun `recuperar clave reporta el limite de envios`() = runTest {
        servidor.enqueue(MockResponse().setResponseCode(429).setBody("{\"error_code\":\"over_email_send_rate_limit\"}"))
        assertEquals(TipoErrorApi.LIMITE, (runCatching { api.recuperarClave("a@b.pe") }.exceptionOrNull() as ErrorApi).tipo)
    }

    @Test fun `recuperar clave reporta una direccion que el servidor rechaza`() = runTest {
        servidor.enqueue(MockResponse().setResponseCode(400).setBody("{\"error_code\":\"email_address_invalid\"}"))
        assertEquals(TipoErrorApi.CORREO_INVALIDO, (runCatching { api.recuperarClave("a@b.test") }.exceptionOrNull() as ErrorApi).tipo)
    }

    @Test fun `recuperar clave sin conexion se reporta como RED`() = runTest {
        servidor.enqueue(MockResponse().setSocketPolicy(SocketPolicy.DISCONNECT_AT_START))
        assertEquals(TipoErrorApi.RED, (runCatching { api.recuperarClave("a@b.pe") }.exceptionOrNull() as ErrorApi).tipo)
    }

    @Test fun `credenciales malas se reportan como CREDENCIALES`() = runTest {
        servidor.enqueue(MockResponse().setResponseCode(400).setBody("""{"error_code":"invalid_credentials","msg":"Invalid login credentials"}"""))
        val e = runCatching { api.iniciarSesion("a@b.pe", "x") }.exceptionOrNull() as ErrorApi
        assertEquals(TipoErrorApi.CREDENCIALES, e.tipo)
    }

    @Test fun `sin conexion se reporta como RED`() = runTest {
        servidor.enqueue(MockResponse().setSocketPolicy(SocketPolicy.DISCONNECT_AT_START))
        val e = runCatching { api.iniciarSesion("a@b.pe", "x") }.exceptionOrNull() as ErrorApi
        assertEquals(TipoErrorApi.RED, e.tipo)
    }

    @Test fun `un error del servidor se reporta como OTRO`() = runTest {
        servidor.enqueue(MockResponse().setResponseCode(500))
        assertEquals(TipoErrorApi.OTRO, (runCatching { api.iniciarSesion("a@b.pe", "x") }.exceptionOrNull() as ErrorApi).tipo)
    }

    @Test fun `una respuesta que no es JSON valido no rompe la app`() = runTest {
        servidor.enqueue(MockResponse().setBody("<html>mantenimiento</html>"))
        assertEquals(TipoErrorApi.OTRO, (runCatching { api.iniciarSesion("a@b.pe", "x") }.exceptionOrNull() as ErrorApi).tipo)
    }

    @Test fun `refrescar usa el refresh token y un rechazo significa sesion caducada`() = runTest {
        servidor.enqueue(tokenOk())
        assertEquals("A", api.refrescar("R0").accessToken)
        assertEquals("/auth/v1/token?grant_type=refresh_token", servidor.takeRequest().path)
        servidor.enqueue(MockResponse().setResponseCode(400).setBody("""{"error_code":"refresh_token_not_found"}"""))
        assertEquals(TipoErrorApi.SESION_CADUCADA, (runCatching { api.refrescar("R0") }.exceptionOrNull() as ErrorApi).tipo)
    }

    @Test fun `lee el perfil con el token del usuario y lo convierte`() = runTest {
        servidor.enqueue(
            MockResponse().setBody(
                """[{"id":"u1","empresa_id":"e1","nombre_completo":"Ana Ríos","rol":"tecnico","activo":true,"creado_en":"2026-12-28T00:00:00Z"}]""",
            ),
        )
        val p = api.leerPerfil("TOKEN", "u1")!!
        assertEquals("Ana Ríos", p.nombreCompleto)
        assertEquals(Rol.TECNICO, p.rol)
        assertTrue(p.activo)
        val pedido = servidor.takeRequest()
        assertEquals("Bearer TOKEN", pedido.getHeader("Authorization"))
        assertEquals("llave-publica", pedido.getHeader("apikey"))
        assertTrue(pedido.path!!, pedido.path!!.contains("id=eq.u1"))
    }

    @Test fun `sin filas o con un rol desconocido no hay perfil`() = runTest {
        servidor.enqueue(MockResponse().setBody("[]"))
        assertNull(api.leerPerfil("T", "u1"))
        servidor.enqueue(MockResponse().setBody("""[{"id":"u1","empresa_id":"e","nombre_completo":"X","rol":"jefazo","activo":true}]"""))
        assertNull(api.leerPerfil("T", "u1"))
    }

    @Test fun `un 401 al leer el perfil significa sesion caducada`() = runTest {
        servidor.enqueue(MockResponse().setResponseCode(401).setBody("""{"message":"JWT expired"}"""))
        assertEquals(TipoErrorApi.SESION_CADUCADA, (runCatching { api.leerPerfil("T", "u1") }.exceptionOrNull() as ErrorApi).tipo)
    }

    @Test fun `cerrar sesion no falla aunque no haya conexion`() = runTest {
        servidor.enqueue(MockResponse().setSocketPolicy(SocketPolicy.DISCONNECT_AT_START))
        api.cerrarSesion("T") // no debe lanzar
    }
}
