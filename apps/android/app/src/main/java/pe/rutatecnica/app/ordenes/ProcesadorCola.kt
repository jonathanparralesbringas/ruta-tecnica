package pe.rutatecnica.app.ordenes

import java.time.Instant
import kotlin.math.min
import pe.rutatecnica.app.datos.EstadoOrden
import pe.rutatecnica.app.red.ApiEjecucion
import pe.rutatecnica.app.red.ErrorApi
import pe.rutatecnica.app.red.TipoErrorApi

/** Lo que pasó en una pasada por la cola. */
data class ResultadoProceso(
    val enviadas: Int,
    /** Cuántas siguen pendientes (en cola o fallidas). */
    val quedan: Int,
    val fallidas: Int,
    val sesionCaducada: Boolean,
    /** Cuándo conviene volver a intentar, si hay algo en espera. */
    val proximoIntento: Instant?,
    /** `true` si se cortó por falta de internet (no se gasta un intento por eso). */
    val sinConexion: Boolean,
    /** Órdenes que cambiaron mientras no había conexión (cancelada o pasó a otro técnico): su trabajo queda aparte. */
    val conflictos: List<ConflictoOrden> = emptyList(),
)

/** Una orden que ya no admite el trabajo que el técnico hizo sin conexión. */
data class ConflictoOrden(val ordenId: String, val motivo: String)

/**
 * Envía la cola en orden. Un fallo de red corta la pasada sin gastar intentos; una regla del servidor deja esa
 * operación como FALLIDA (y detiene las siguientes de la misma orden, que dependen de ella); lo demás se reintenta
 * con espera creciente (30 s, 1 min, 2 min… hasta 15 min) y tras [MAX_INTENTOS] queda también como fallida.
 */
class ProcesadorCola(
    private val token: suspend () -> String,
    private val api: ApiEjecucion,
    private val cola: ColaLocal,
    private val archivos: ArchivosPendientes,
    private val ahora: () -> Instant = { Instant.now() },
    /** Cómo se llama una orden en los avisos (por ejemplo «#12»); `null` si no se sabe. */
    private val nombreDe: suspend (String) -> String? = { null },
) {
    suspend fun procesar(usuario: String): ResultadoProceso {
        var enviadas = 0
        var sinConexion = false
        var sesion = false
        val bloqueadas = mutableSetOf<String>()
        val revisadas = mutableSetOf<String>()
        val conflictos = mutableListOf<ConflictoOrden>()
        for (p in cola.pendientes(usuario)) {
            val op = p.operacion
            if (p.estado == EstadoPendiente.FALLIDA || op.ordenId in bloqueadas) {
                bloqueadas += op.ordenId
                continue
            }
            if (p.proximoIntento != null && p.proximoIntento > ahora()) {
                bloqueadas += op.ordenId // lo siguiente de esta orden espera a que esta salga
                continue
            }
            try {
                // Antes del primer envío de cada orden se mira si sigue siendo suya y sigue abierta: si no, lo hecho
                // sin conexión no se pierde, pero tampoco se manda a una orden que ya es de otro o está cancelada.
                if (revisadas.add(op.ordenId)) {
                    val motivo = conflictoDe(token(), op.ordenId)
                    if (motivo != null) {
                        conflictos += ConflictoOrden(op.ordenId, motivo)
                        for (q in cola.pendientes(usuario).filter { it.operacion.ordenId == op.ordenId && it.estado == EstadoPendiente.EN_COLA }) {
                            cola.registrarIntento(q.id, q.intentos, null, motivo, fallida = true)
                        }
                        bloqueadas += op.ordenId
                        continue
                    }
                }
                ejecutar(token(), op)
                cola.eliminar(p.id)
                op.archivoLocal?.let { archivos.borrar(it) }
                enviadas++
            } catch (e: ErrorApi) {
                when (e.tipo) {
                    TipoErrorApi.RED -> { sinConexion = true }
                    TipoErrorApi.SESION_CADUCADA -> { sesion = true }
                    TipoErrorApi.REGLA -> {
                        cola.registrarIntento(p.id, p.intentos + 1, null, e.message, fallida = true)
                        bloqueadas += op.ordenId
                    }
                    else -> {
                        val n = p.intentos + 1
                        val fallida = n >= MAX_INTENTOS
                        cola.registrarIntento(p.id, n, if (fallida) null else ahora().plusSeconds(espera(n)), "No se pudo enviar (${e.message}).", fallida)
                        bloqueadas += op.ordenId
                    }
                }
                if (sinConexion || sesion) break
            }
        }
        val resto = cola.pendientes(usuario)
        return ResultadoProceso(
            enviadas = enviadas,
            quedan = resto.size,
            fallidas = resto.count { it.estado == EstadoPendiente.FALLIDA },
            sesionCaducada = sesion,
            proximoIntento = resto.filter { it.estado == EstadoPendiente.EN_COLA }.mapNotNull { it.proximoIntento }.minOrNull(),
            sinConexion = sinConexion,
            conflictos = conflictos,
        )
    }

    private suspend fun conflictoDe(t: String, ordenId: String): String? {
        val nombre = nombreDe(ordenId)?.let { "La orden $it" } ?: "Esta orden"
        val guardado = "Lo que hiciste sigue guardado aquí; decide si lo descartas."
        return when (api.estado(t, ordenId)) {
            null -> "$nombre pasó a otro técnico o ya no está disponible para ti mientras no tenías conexión. $guardado"
            EstadoOrden.CANCELADA -> "$nombre fue cancelada mientras no tenías conexión. $guardado"
            else -> null
        }
    }

    private suspend fun ejecutar(t: String, op: Operacion) {
        when (op) {
            is Operacion.CambiarEstado -> try {
                api.cambiarEstado(t, op.ordenId, op.destino, op.ubicacion, op.motivoSinUbicacion, op.ocurrioEn)
            } catch (e: ErrorApi) {
                // Si el envío anterior sí llegó pero no se supo, la orden ya está en ese estado: no es un error.
                if (e.tipo == TipoErrorApi.REGLA && yaEstaEn(t, op.ordenId, op.destino)) return
                throw e
            }
            is Operacion.MarcarPaso -> api.marcarPaso(t, op.pasoId, op.resultado, op.observacion)
            is Operacion.GuardarNotas -> api.guardarNotas(t, op.ordenId, op.notas)
            is Operacion.GuardarMotivoSinFirma -> api.guardarMotivoSinFirma(t, op.ordenId, op.motivo)
            is Operacion.AgregarMaterial -> api.agregarMaterial(t, op.ordenId, op.nombre, op.cantidad, op.unidad, op.materialId)
            is Operacion.QuitarMaterial -> api.quitarMaterial(t, op.materialId)
            is Operacion.ReportarIncidente -> api.reportarIncidente(t, op.ordenId, op.incidenteId, op.motivo)
            is Operacion.Comentar -> api.comentar(t, op.ordenId, op.comentarioId, op.texto)
            is Operacion.SubirFoto -> {
                val bytes = archivos.leer(op.archivo) ?: throw ErrorApi(TipoErrorApi.REGLA, "La foto ya no está en el teléfono.")
                api.subirFoto(t, op.empresaId, op.ordenId, op.userId, op.etiqueta, bytes, op.evidenciaId)
            }
            is Operacion.SubirFirma -> {
                val bytes = archivos.leer(op.archivo) ?: throw ErrorApi(TipoErrorApi.REGLA, "La firma ya no está en el teléfono.")
                api.subirFirma(t, op.empresaId, op.ordenId, op.userId, op.firmante, bytes, op.evidenciaId)
            }
        }
    }

    private suspend fun yaEstaEn(t: String, ordenId: String, destino: EstadoOrden) =
        runCatching { api.estado(t, ordenId) == destino }.getOrDefault(false)

    private fun espera(intento: Int): Long = min(900L, 30L shl (intento - 1).coerceAtMost(10))

    companion object {
        const val MAX_INTENTOS = 6
    }
}
