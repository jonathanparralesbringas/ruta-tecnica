package pe.rutatecnica.app.ordenes

import pe.rutatecnica.app.datos.EstadoOrden
import pe.rutatecnica.app.datos.EtiquetaFoto
import pe.rutatecnica.app.datos.Foto
import pe.rutatecnica.app.datos.Material
import pe.rutatecnica.app.datos.OrdenAgenda
import pe.rutatecnica.app.datos.PasoOrden
import pe.rutatecnica.app.datos.ResultadoPaso
import pe.rutatecnica.app.red.ApiEjecucion
import pe.rutatecnica.app.red.ErrorApi
import pe.rutatecnica.app.red.TipoErrorApi

sealed interface Resultado<out T> {
    data class Ok<T>(val valor: T) : Resultado<T>

    /** [sesionCaducada]: hay que volver a iniciar sesión. */
    data class Error(val mensaje: String, val sesionCaducada: Boolean = false) : Resultado<Nothing>
}

object MensajesEjecucion {
    const val RED = "No hay conexión. Esto se guarda con internet; inténtalo de nuevo."
    const val SESION = "Tu sesión caducó. Vuelve a iniciar sesión."
    const val DESCONOCIDO = "No pudimos guardar. Inténtalo de nuevo."
    const val FALTAN_PASOS = "Faltan pasos obligatorios por completar."
    const val OBSERVACION = "Escribe la observación del paso."
    const val NOMBRE_MATERIAL = "Escribe el nombre del material."
    const val CANTIDAD = "La cantidad debe ser un número mayor que cero."
    const val NOTAS_LARGAS = "Las notas son demasiado largas."
    const val MAX_FOTOS = "Una orden admite hasta 10 fotos."
}

/** Lo que el técnico hace durante el trabajo. Valida lo evidente antes de llamar al servidor; la base de datos decide el resto. */
class ServicioEjecucion(
    private val token: suspend () -> String,
    private val api: ApiEjecucion,
) {
    private suspend fun <T> intentar(bloque: suspend (String) -> T): Resultado<T> = try {
        Resultado.Ok(bloque(token()))
    } catch (e: ErrorApi) {
        when (e.tipo) {
            TipoErrorApi.RED -> Resultado.Error(MensajesEjecucion.RED)
            TipoErrorApi.SESION_CADUCADA -> Resultado.Error(MensajesEjecucion.SESION, sesionCaducada = true)
            TipoErrorApi.REGLA -> Resultado.Error(e.message?.takeIf { it.isNotBlank() } ?: MensajesEjecucion.DESCONOCIDO)
            else -> Resultado.Error(MensajesEjecucion.DESCONOCIDO)
        }
    }

    suspend fun pasos(ordenId: String) = intentar { api.pasos(it, ordenId) }
    suspend fun materiales(ordenId: String) = intentar { api.materiales(it, ordenId) }
    suspend fun fotos(ordenId: String) = intentar { api.fotos(it, ordenId) }

    /** Pasa la orden al siguiente estado. Al terminar, avisa antes de llamar si quedan pasos obligatorios. */
    suspend fun avanzar(orden: OrdenAgenda, pasos: List<PasoOrden>): Resultado<EstadoOrden> {
        val accion = Ejecucion.siguienteAccion(orden.estado) ?: return Resultado.Error("Esta orden ya no admite cambios.")
        if (accion.destino == EstadoOrden.COMPLETADA && Ejecucion.pendientesObligatorios(pasos).isNotEmpty()) {
            return Resultado.Error(MensajesEjecucion.FALTAN_PASOS)
        }
        return intentar { api.cambiarEstado(it, orden.id, accion.destino); accion.destino }
    }

    suspend fun marcarPaso(paso: PasoOrden, resultado: ResultadoPaso, observacion: String?): Resultado<PasoOrden> {
        val obs = observacion?.trim()?.takeIf { it.isNotEmpty() }
        if (resultado == ResultadoPaso.CON_OBSERVACION && obs == null) return Resultado.Error(MensajesEjecucion.OBSERVACION)
        val guardada = if (resultado == ResultadoPaso.CON_OBSERVACION) obs else null
        return intentar {
            api.marcarPaso(it, paso.id, resultado, guardada)
            paso.copy(resultado = resultado, observacion = guardada)
        }
    }

    suspend fun guardarNotas(ordenId: String, notas: String): Resultado<String?> {
        val limpias = notas.trim().takeIf { it.isNotEmpty() }
        if ((limpias?.length ?: 0) > Ejecucion.MAX_NOTAS) return Resultado.Error(MensajesEjecucion.NOTAS_LARGAS)
        return intentar { api.guardarNotas(it, ordenId, limpias); limpias }
    }

    suspend fun agregarMaterial(ordenId: String, nombre: String, cantidad: String, unidad: String): Resultado<Material> {
        val n = nombre.trim()
        if (n.isEmpty()) return Resultado.Error(MensajesEjecucion.NOMBRE_MATERIAL)
        val c = Ejecucion.leerCantidad(cantidad) ?: return Resultado.Error(MensajesEjecucion.CANTIDAD)
        return intentar { api.agregarMaterial(it, ordenId, n.take(120), c, unidad.trim().take(20).takeIf { u -> u.isNotEmpty() }) }
    }

    suspend fun quitarMaterial(id: String) = intentar { api.quitarMaterial(it, id) }

    suspend fun subirFoto(
        ordenId: String,
        empresaId: String,
        userId: String,
        etiqueta: EtiquetaFoto,
        jpeg: ByteArray,
        yaSubidas: Int,
    ): Resultado<Foto> {
        if (yaSubidas >= Ejecucion.MAX_FOTOS) return Resultado.Error(MensajesEjecucion.MAX_FOTOS)
        return intentar { api.subirFoto(it, empresaId, ordenId, userId, etiqueta, jpeg) }
    }

    suspend fun descargarFoto(ruta: String) = intentar { api.descargarFoto(it, ruta) }
}
