package pe.rutatecnica.app.auth

enum class Campo { CORREO, CLAVE }

enum class CodigoError { VALIDACION, CREDENCIALES, INACTIVO, SIN_PERFIL, ROL_NO_PERMITIDO, RED, DESCONOCIDO }

object Mensajes {
    const val CORREO_VACIO = "Escribe tu correo."
    const val CORREO_INVALIDO = "Escribe un correo válido."
    const val CLAVE_VACIA = "Escribe tu contraseña."
    const val CREDENCIALES = "Correo o contraseña incorrectos."
    const val INACTIVO = "Tu cuenta está desactivada. Habla con tu administrador."
    const val SIN_PERFIL = "Tu cuenta aún no está configurada. Habla con tu administrador."
    const val ROL_NO_PERMITIDO = "Esta app es para técnicos. Supervisores y administradores usan el panel web."
    const val RED = "No pudimos conectar. Revisa tu internet e inténtalo de nuevo."
    const val DESCONOCIDO = "Algo salió mal. Inténtalo de nuevo."
    const val LIMITE = "Pediste muchos enlaces seguidos. Espera unos minutos e inténtalo de nuevo."
}

/** Error de validación del formulario: dice en qué campo está. */
data class ErrorValidacion(val campo: Campo, val mensaje: String)

private val CORREO = Regex("^[^\\s@]+@[^\\s@]+\\.[^\\s@]{2,}$")

/** Valida solo el correo (recuperar contraseña). Devuelve el mensaje de error o `null`. */
fun validarCorreo(correo: String): String? {
    val c = correo.trim()
    if (c.isEmpty()) return Mensajes.CORREO_VACIO
    return if (CORREO.matches(c)) null else Mensajes.CORREO_INVALIDO
}

/** Valida el formulario de inicio de sesión. Devuelve `null` si todo está bien. */
fun validarCredenciales(correo: String, clave: String): ErrorValidacion? {
    val c = correo.trim()
    if (c.isEmpty()) return ErrorValidacion(Campo.CORREO, Mensajes.CORREO_VACIO)
    if (!CORREO.matches(c)) return ErrorValidacion(Campo.CORREO, Mensajes.CORREO_INVALIDO)
    if (clave.isEmpty()) return ErrorValidacion(Campo.CLAVE, Mensajes.CLAVE_VACIA)
    return null
}
