package pe.rutatecnica.app.red

import pe.rutatecnica.app.datos.Perfil

/** Tokens y usuario que devuelve Supabase al iniciar sesión o refrescarla. */
data class TokensAuth(
    val accessToken: String,
    val refreshToken: String,
    val caducaEn: Long,
    val userId: String,
    val email: String,
)

enum class TipoErrorApi { CREDENCIALES, RED, SESION_CADUCADA, LIMITE, CORREO_INVALIDO,

    /** El servidor rechazó la operación por una regla del negocio; el mensaje de [ErrorApi] se puede mostrar tal cual. */
    REGLA,
    OTRO,
}

class ErrorApi(val tipo: TipoErrorApi, mensaje: String = tipo.name, causa: Throwable? = null, val codigoHttp: Int? = null) :
    Exception(mensaje, causa)

/**
 * Lo que la app necesita de Supabase. Es una interfaz propia (en vez de usar una biblioteca
 * directamente) para poder probar la lógica sin servidor y cambiar de cliente sin tocar el resto.
 * Todas las funciones lanzan [ErrorApi].
 */
interface ApiSupabase {
    suspend fun iniciarSesion(email: String, clave: String): TokensAuth
    suspend fun refrescar(refreshToken: String): TokensAuth

    /** `null` si el usuario no tiene perfil (o las políticas de acceso no se lo dejan ver). */
    suspend fun leerPerfil(accessToken: String, userId: String): Perfil?
    suspend fun cerrarSesion(accessToken: String)

    /** Pide el correo de recuperación. Supabase responde igual exista o no la cuenta. */
    suspend fun recuperarClave(email: String)
}
