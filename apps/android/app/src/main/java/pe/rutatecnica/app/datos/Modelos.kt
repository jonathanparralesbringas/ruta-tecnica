package pe.rutatecnica.app.datos

/** Roles de la empresa. Los valores de [clave] son los mismos del tipo `rol_usuario` en la base de datos. */
enum class Rol(val clave: String, val nombre: String) {
    TECNICO("tecnico", "Técnico"),
    SUPERVISOR("supervisor", "Supervisor"),
    ADMIN("admin", "Administrador");

    companion object {
        fun deClave(clave: String): Rol? = entries.firstOrNull { it.clave == clave }
    }
}

data class Perfil(
    val id: String,
    val empresaId: String,
    val nombreCompleto: String,
    val rol: Rol,
    val activo: Boolean,
)

/** Lo que se guarda en el teléfono (cifrado) para no pedir la contraseña cada vez. */
data class SesionGuardada(
    val accessToken: String,
    val refreshToken: String,
    /** Segundos desde 1970 en que caduca el accessToken. */
    val caducaEn: Long,
    val userId: String,
    val email: String,
    val perfil: Perfil,
)

/** La persona que está usando la app. */
data class Sesion(val userId: String, val email: String, val perfil: Perfil)
