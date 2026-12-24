package pe.rutatecnica.app.auth

import pe.rutatecnica.app.datos.Perfil
import pe.rutatecnica.app.datos.Rol
import pe.rutatecnica.app.datos.Sesion
import pe.rutatecnica.app.datos.SesionGuardada
import pe.rutatecnica.app.red.ApiSupabase
import pe.rutatecnica.app.red.ErrorApi
import pe.rutatecnica.app.red.TipoErrorApi
import pe.rutatecnica.app.red.TokensAuth

sealed interface ResultadoAuth {
    data class Exito(val sesion: Sesion) : ResultadoAuth
    data class Fallo(val codigo: CodigoError, val mensaje: String, val campo: Campo? = null) : ResultadoAuth
}

/** Resultado de pedir el enlace de recuperación: `Enviado` no revela si la cuenta existe. */
sealed interface ResultadoRecuperacion {
    data object Enviado : ResultadoRecuperacion
    data class Fallo(val mensaje: String) : ResultadoRecuperacion
}

/**
 * Inicio de sesión del técnico. Reglas (las mismas del panel web):
 *  - un solo mensaje para correo o contraseña malos (no se revela cuál falló);
 *  - usuario inactivo o sin perfil: no entra;
 *  - esta app es solo para técnicos;
 *  - la sesión se guarda cifrada y se restaura sin internet (la app debe abrir en campo sin señal).
 */
class ServicioAuth(
    private val api: ApiSupabase,
    private val almacen: AlmacenSesion,
    private val ahora: () -> Long = { System.currentTimeMillis() / 1000 },
) {
    suspend fun iniciarSesion(correo: String, clave: String): ResultadoAuth {
        validarCredenciales(correo, clave)?.let {
            return ResultadoAuth.Fallo(CodigoError.VALIDACION, it.mensaje, it.campo)
        }
        val tokens = try {
            api.iniciarSesion(correo.trim(), clave)
        } catch (e: ErrorApi) {
            return if (e.tipo == TipoErrorApi.CREDENCIALES) {
                ResultadoAuth.Fallo(CodigoError.CREDENCIALES, Mensajes.CREDENCIALES)
            } else if (e.tipo == TipoErrorApi.RED) {
                ResultadoAuth.Fallo(CodigoError.RED, Mensajes.RED)
            } else {
                ResultadoAuth.Fallo(CodigoError.DESCONOCIDO, Mensajes.DESCONOCIDO)
            }
        }
        val perfil = try {
            api.leerPerfil(tokens.accessToken, tokens.userId)
        } catch (e: ErrorApi) {
            api.cerrarSesion(tokens.accessToken)
            return if (e.tipo == TipoErrorApi.RED) {
                ResultadoAuth.Fallo(CodigoError.RED, Mensajes.RED)
            } else {
                ResultadoAuth.Fallo(CodigoError.DESCONOCIDO, Mensajes.DESCONOCIDO)
            }
        }
        val rechazo = rechazar(perfil)
        if (rechazo != null) {
            api.cerrarSesion(tokens.accessToken)
            return rechazo
        }
        val guardada = guardada(tokens, perfil!!)
        almacen.guardar(guardada)
        return ResultadoAuth.Exito(guardada.aSesion())
    }

    /**
     * Recupera la sesión al abrir la app. Con internet confirma que la cuenta sigue activa; sin
     * internet usa lo guardado, para que el técnico pueda abrir su agenda sin señal.
     */
    suspend fun recuperarClave(correo: String): ResultadoRecuperacion {
        validarCorreo(correo)?.let { return ResultadoRecuperacion.Fallo(it) }
        return try {
            api.recuperarClave(correo.trim())
            ResultadoRecuperacion.Enviado
        } catch (e: ErrorApi) {
            ResultadoRecuperacion.Fallo(
                when (e.tipo) {
                    TipoErrorApi.RED -> Mensajes.RED
                    TipoErrorApi.LIMITE -> Mensajes.LIMITE
                    TipoErrorApi.CORREO_INVALIDO -> Mensajes.CORREO_INVALIDO
                    else -> Mensajes.DESCONOCIDO
                },
            )
        }
    }

    suspend fun restaurar(): Sesion? {
        var sesion = almacen.leer() ?: return null
        if (sesion.perfil.rol != Rol.TECNICO) return cerrarLocal()

        if (sesion.caducaEn - MARGEN_SEG <= ahora()) {
            val nuevos = try {
                api.refrescar(sesion.refreshToken)
            } catch (e: ErrorApi) {
                return if (e.tipo == TipoErrorApi.RED) sesion.aSesion() else cerrarLocal()
            }
            sesion = sesion.copy(
                accessToken = nuevos.accessToken,
                refreshToken = nuevos.refreshToken,
                caducaEn = nuevos.caducaEn,
            )
            almacen.guardar(sesion)
        }

        val perfil = try {
            api.leerPerfil(sesion.accessToken, sesion.userId)
        } catch (e: ErrorApi) {
            return if (e.tipo == TipoErrorApi.RED || e.tipo == TipoErrorApi.OTRO) sesion.aSesion() else cerrarLocal()
        }
        if (rechazar(perfil) != null) return cerrarLocal()
        sesion = sesion.copy(perfil = perfil!!)
        almacen.guardar(sesion)
        return sesion.aSesion()
    }

    /**
     * Un token de acceso vigente para pedir datos: renueva el guardado si está por caducar.
     * Lanza [ErrorApi] (`SESION_CADUCADA` si ya no hay sesión o el servidor rechaza el refresco,
     * `RED` si no hay internet para renovarlo).
     */
    suspend fun tokenValido(): String {
        var sesion = almacen.leer() ?: throw ErrorApi(TipoErrorApi.SESION_CADUCADA)
        if (sesion.caducaEn - MARGEN_SEG <= ahora()) {
            val nuevos = api.refrescar(sesion.refreshToken)
            sesion = sesion.copy(
                accessToken = nuevos.accessToken,
                refreshToken = nuevos.refreshToken,
                caducaEn = nuevos.caducaEn,
            )
            almacen.guardar(sesion)
        }
        return sesion.accessToken
    }

    suspend fun cerrarSesion() {
        val guardada = almacen.leer()
        almacen.borrar() // primero lo local: aunque falle la red, el teléfono queda sin datos de sesión
        if (guardada != null) api.cerrarSesion(guardada.accessToken)
    }

    private fun cerrarLocal(): Sesion? {
        almacen.borrar()
        return null
    }

    private fun rechazar(perfil: Perfil?): ResultadoAuth.Fallo? = when {
        perfil == null -> ResultadoAuth.Fallo(CodigoError.SIN_PERFIL, Mensajes.SIN_PERFIL)
        !perfil.activo -> ResultadoAuth.Fallo(CodigoError.INACTIVO, Mensajes.INACTIVO)
        perfil.rol != Rol.TECNICO -> ResultadoAuth.Fallo(CodigoError.ROL_NO_PERMITIDO, Mensajes.ROL_NO_PERMITIDO)
        else -> null
    }

    private fun guardada(t: TokensAuth, perfil: Perfil) =
        SesionGuardada(t.accessToken, t.refreshToken, t.caducaEn, t.userId, t.email, perfil)

    private fun SesionGuardada.aSesion() = Sesion(userId, email, perfil)

    private companion object {
        /** Se refresca un minuto antes de que caduque. */
        const val MARGEN_SEG = 60L
    }
}
