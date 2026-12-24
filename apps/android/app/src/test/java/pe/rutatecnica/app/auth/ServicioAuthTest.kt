package pe.rutatecnica.app.auth

import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import pe.rutatecnica.app.datos.Perfil
import pe.rutatecnica.app.datos.Rol
import pe.rutatecnica.app.datos.SesionGuardada
import pe.rutatecnica.app.red.ApiSupabase
import pe.rutatecnica.app.red.ErrorApi
import pe.rutatecnica.app.red.TipoErrorApi
import pe.rutatecnica.app.red.TokensAuth

private class AlmacenEnMemoria : AlmacenSesion {
    var actual: SesionGuardada? = null
    override fun leer() = actual
    override fun guardar(sesion: SesionGuardada) { actual = sesion }
    override fun borrar() { actual = null }
}

private class ApiFalsa : ApiSupabase {
    var errorSesion: ErrorApi? = null
    var errorRefresco: ErrorApi? = null
    var errorPerfil: ErrorApi? = null
    var perfil: Perfil? = PERFIL_TECNICO
    var cierres = 0
    var errorRecuperar: ErrorApi? = null
    val correosRecuperados = mutableListOf<String>()
    var refrescos = 0

    override suspend fun iniciarSesion(email: String, clave: String): TokensAuth {
        errorSesion?.let { throw it }
        if (clave != "buena") throw ErrorApi(TipoErrorApi.CREDENCIALES)
        return TokensAuth("acceso-1", "refresco-1", 10_000L, "u1", email)
    }

    override suspend fun refrescar(refreshToken: String): TokensAuth {
        refrescos++
        errorRefresco?.let { throw it }
        return TokensAuth("acceso-2", "refresco-2", 20_000L, "u1", "ana@empresa.pe")
    }

    override suspend fun leerPerfil(accessToken: String, userId: String): Perfil? {
        errorPerfil?.let { throw it }
        return perfil
    }

    override suspend fun cerrarSesion(accessToken: String) { cierres++ }

    override suspend fun recuperarClave(email: String) {
        errorRecuperar?.let { throw it }
        correosRecuperados += email
    }
}

private val PERFIL_TECNICO = Perfil("u1", "e1", "Ana Ríos", Rol.TECNICO, true)

class ServicioAuthTest {
    private lateinit var api: ApiFalsa
    private lateinit var almacen: AlmacenEnMemoria
    private var reloj = 1_000L
    private lateinit var servicio: ServicioAuth

    @Before fun preparar() {
        api = ApiFalsa()
        almacen = AlmacenEnMemoria()
        reloj = 1_000L
        servicio = ServicioAuth(api, almacen) { reloj }
    }

    private fun guardada(caducaEn: Long = 10_000L, perfil: Perfil = PERFIL_TECNICO) =
        SesionGuardada("acceso-1", "refresco-1", caducaEn, "u1", "ana@empresa.pe", perfil)

    // --- iniciar sesión
    @Test fun `un tecnico con credenciales validas entra y queda guardado`() = runTest {
        val r = servicio.iniciarSesion(" ana@empresa.pe ", "buena")
        assertTrue(r is ResultadoAuth.Exito)
        assertEquals("Ana Ríos", (r as ResultadoAuth.Exito).sesion.perfil.nombreCompleto)
        assertEquals("ana@empresa.pe", r.sesion.email)
        assertNotNull(almacen.actual)
    }

    @Test fun `no llama al servidor si el formulario es invalido`() = runTest {
        val r = servicio.iniciarSesion("", "buena") as ResultadoAuth.Fallo
        assertEquals(CodigoError.VALIDACION, r.codigo)
        assertEquals(Campo.CORREO, r.campo)
        assertNull(almacen.actual)
    }

    @Test fun `clave incorrecta da un mensaje generico que no dice cual dato fallo`() = runTest {
        val r = servicio.iniciarSesion("ana@empresa.pe", "mala") as ResultadoAuth.Fallo
        assertEquals(CodigoError.CREDENCIALES, r.codigo)
        assertEquals(Mensajes.CREDENCIALES, r.mensaje)
        assertNull(r.campo)
        assertNull(almacen.actual)
    }

    @Test fun `sin internet avisa de la red y no guarda nada`() = runTest {
        api.errorSesion = ErrorApi(TipoErrorApi.RED)
        val r = servicio.iniciarSesion("ana@empresa.pe", "buena") as ResultadoAuth.Fallo
        assertEquals(CodigoError.RED, r.codigo)
        assertNull(almacen.actual)
    }

    @Test fun `un error inesperado del servidor da un mensaje neutro`() = runTest {
        api.errorSesion = ErrorApi(TipoErrorApi.OTRO)
        assertEquals(CodigoError.DESCONOCIDO, (servicio.iniciarSesion("ana@empresa.pe", "buena") as ResultadoAuth.Fallo).codigo)
    }

    @Test fun `un usuario inactivo no entra y se cierra la sesion en el servidor`() = runTest {
        api.perfil = PERFIL_TECNICO.copy(activo = false)
        val r = servicio.iniciarSesion("ana@empresa.pe", "buena") as ResultadoAuth.Fallo
        assertEquals(CodigoError.INACTIVO, r.codigo)
        assertEquals(1, api.cierres)
        assertNull(almacen.actual)
    }

    @Test fun `un usuario sin perfil no entra`() = runTest {
        api.perfil = null
        assertEquals(CodigoError.SIN_PERFIL, (servicio.iniciarSesion("ana@empresa.pe", "buena") as ResultadoAuth.Fallo).codigo)
        assertNull(almacen.actual)
    }

    @Test fun `un supervisor o administrador no usa la app del tecnico`() = runTest {
        for (rol in listOf(Rol.SUPERVISOR, Rol.ADMIN)) {
            api.perfil = PERFIL_TECNICO.copy(rol = rol)
            val r = servicio.iniciarSesion("jefe@empresa.pe", "buena") as ResultadoAuth.Fallo
            assertEquals(CodigoError.ROL_NO_PERMITIDO, r.codigo)
            assertNull(almacen.actual)
        }
    }

    @Test fun `si falla la lectura del perfil por red cierra la sesion y avisa`() = runTest {
        api.errorPerfil = ErrorApi(TipoErrorApi.RED)
        assertEquals(CodigoError.RED, (servicio.iniciarSesion("ana@empresa.pe", "buena") as ResultadoAuth.Fallo).codigo)
        assertEquals(1, api.cierres)
        assertNull(almacen.actual)
    }

    // --- restaurar
    @Test fun `sin nada guardado no hay sesion`() = runTest {
        assertNull(servicio.restaurar())
    }

    @Test fun `con la sesion vigente la restaura y actualiza el perfil`() = runTest {
        almacen.actual = guardada()
        api.perfil = PERFIL_TECNICO.copy(nombreCompleto = "Ana M. Ríos")
        assertEquals("Ana M. Ríos", servicio.restaurar()?.perfil?.nombreCompleto)
        assertEquals("Ana M. Ríos", almacen.actual?.perfil?.nombreCompleto)
        assertEquals(0, api.refrescos)
    }

    @Test fun `sin internet abre con lo guardado para poder trabajar en campo`() = runTest {
        almacen.actual = guardada()
        api.errorPerfil = ErrorApi(TipoErrorApi.RED)
        assertEquals("Ana Ríos", servicio.restaurar()?.perfil?.nombreCompleto)
        assertNotNull(almacen.actual)
    }

    @Test fun `si el token caduco lo refresca y guarda los nuevos`() = runTest {
        reloj = 9_990L // faltan menos de 60 s
        almacen.actual = guardada(caducaEn = 10_000L)
        assertNotNull(servicio.restaurar())
        assertEquals(1, api.refrescos)
        assertEquals("acceso-2", almacen.actual?.accessToken)
        assertEquals(20_000L, almacen.actual?.caducaEn)
    }

    @Test fun `token caducado y sin internet sigue abriendo con lo guardado`() = runTest {
        reloj = 50_000L
        almacen.actual = guardada(caducaEn = 10_000L)
        api.errorRefresco = ErrorApi(TipoErrorApi.RED)
        assertNotNull(servicio.restaurar())
        assertNotNull(almacen.actual)
    }

    @Test fun `si el servidor rechaza el refresco la sesion se borra`() = runTest {
        reloj = 50_000L
        almacen.actual = guardada(caducaEn = 10_000L)
        api.errorRefresco = ErrorApi(TipoErrorApi.SESION_CADUCADA)
        assertNull(servicio.restaurar())
        assertNull(almacen.actual)
    }

    @Test fun `si la cuenta fue desactivada mientras tanto se cierra la sesion`() = runTest {
        almacen.actual = guardada()
        api.perfil = PERFIL_TECNICO.copy(activo = false)
        assertNull(servicio.restaurar())
        assertNull(almacen.actual)
    }

    @Test fun `si dejo de ser tecnico se cierra la sesion`() = runTest {
        almacen.actual = guardada()
        api.perfil = PERFIL_TECNICO.copy(rol = Rol.SUPERVISOR)
        assertNull(servicio.restaurar())
        assertNull(almacen.actual)
    }

    @Test fun `una sesion guardada de otro rol no se restaura`() = runTest {
        almacen.actual = guardada(perfil = PERFIL_TECNICO.copy(rol = Rol.ADMIN))
        assertNull(servicio.restaurar())
        assertNull(almacen.actual)
    }

    // --- recuperar contraseña
    @Test fun `recuperar pide el enlace con el correo sin espacios`() = runTest {
        assertEquals(ResultadoRecuperacion.Enviado, servicio.recuperarClave("  ana@empresa.pe "))
        assertEquals(listOf("ana@empresa.pe"), api.correosRecuperados)
    }

    @Test fun `recuperar valida el correo antes de llamar al servidor`() = runTest {
        assertEquals(ResultadoRecuperacion.Fallo(Mensajes.CORREO_VACIO), servicio.recuperarClave("  "))
        assertEquals(ResultadoRecuperacion.Fallo(Mensajes.CORREO_INVALIDO), servicio.recuperarClave("ana"))
        assertTrue(api.correosRecuperados.isEmpty())
    }

    @Test fun `recuperar explica la falta de red y el limite de envios`() = runTest {
        api.errorRecuperar = ErrorApi(TipoErrorApi.RED)
        assertEquals(ResultadoRecuperacion.Fallo(Mensajes.RED), servicio.recuperarClave("ana@empresa.pe"))
        api.errorRecuperar = ErrorApi(TipoErrorApi.LIMITE)
        assertEquals(ResultadoRecuperacion.Fallo(Mensajes.LIMITE), servicio.recuperarClave("ana@empresa.pe"))
        api.errorRecuperar = ErrorApi(TipoErrorApi.CORREO_INVALIDO)
        assertEquals(ResultadoRecuperacion.Fallo(Mensajes.CORREO_INVALIDO), servicio.recuperarClave("ana@empresa.test"))
        api.errorRecuperar = ErrorApi(TipoErrorApi.OTRO)
        assertEquals(ResultadoRecuperacion.Fallo(Mensajes.DESCONOCIDO), servicio.recuperarClave("ana@empresa.pe"))
    }

    // --- cerrar sesión
    @Test fun `cerrar sesion borra todo lo guardado aunque falle la red`() = runTest {
        almacen.actual = guardada()
        servicio.cerrarSesion()
        assertNull(almacen.actual)
        assertEquals(1, api.cierres)
        assertFalse(almacen.leer() != null)
    }

    // --- token vigente para pedir datos
    @Test fun `tokenValido entrega el guardado si todavia no caduca`() = runTest {
        almacen.actual = guardada(caducaEn = 10_000L)
        assertEquals("acceso-1", servicio.tokenValido())
        assertEquals(0, api.refrescos)
    }

    @Test fun `tokenValido renueva y guarda si esta por caducar`() = runTest {
        almacen.actual = guardada(caducaEn = 1_030L) // faltan 30 s: dentro del margen de un minuto
        assertEquals("acceso-2", servicio.tokenValido())
        assertEquals("refresco-2", almacen.actual!!.refreshToken)
        assertEquals(1, api.refrescos)
    }

    @Test fun `tokenValido sin sesion guardada pide volver a entrar`() = runTest {
        try { servicio.tokenValido(); throw AssertionError("debía fallar") } catch (e: ErrorApi) {
            assertEquals(TipoErrorApi.SESION_CADUCADA, e.tipo)
        }
    }

    @Test fun `tokenValido propaga la falta de red sin borrar la sesion`() = runTest {
        almacen.actual = guardada(caducaEn = 1_030L)
        api.errorRefresco = ErrorApi(TipoErrorApi.RED)
        try { servicio.tokenValido(); throw AssertionError("debía fallar") } catch (e: ErrorApi) {
            assertEquals(TipoErrorApi.RED, e.tipo)
        }
        assertNotNull(almacen.actual)
    }
}
