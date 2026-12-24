package pe.rutatecnica.app.ordenes

import java.time.LocalDate
import java.time.ZoneId
import pe.rutatecnica.app.datos.OrdenAgenda
import pe.rutatecnica.app.red.ApiOrdenes
import pe.rutatecnica.app.red.ErrorApi
import pe.rutatecnica.app.red.TipoErrorApi

sealed interface ResultadoAgenda {
    data class Exito(val ordenes: List<OrdenAgenda>) : ResultadoAgenda

    /** [sesionCaducada]: hay que volver a iniciar sesión; reintentar no sirve. */
    data class Fallo(val mensaje: String, val sesionCaducada: Boolean = false) : ResultadoAgenda
}

object MensajesOrdenes {
    const val RED = "No hay conexión. Revisa tu internet e inténtalo de nuevo."
    const val SESION = "Tu sesión caducó. Vuelve a iniciar sesión."
    const val DESCONOCIDO = "No pudimos cargar tu agenda. Inténtalo de nuevo."
}

/**
 * Agenda del técnico: las órdenes de un día, de la hora más temprana a la más tardía.
 * [token] entrega un token vigente (renovándolo si hace falta) o lanza [ErrorApi].
 */
class ServicioOrdenes(
    private val token: suspend () -> String,
    private val api: ApiOrdenes,
    private val zona: () -> ZoneId = { ZoneId.systemDefault() },
) {
    suspend fun agenda(dia: LocalDate): ResultadoAgenda {
        val z = zona()
        return try {
            val desde = dia.atStartOfDay(z).toInstant()
            val hasta = dia.plusDays(1).atStartOfDay(z).toInstant() // por el cambio de hora, no «+24 h»
            val ordenes = api.agenda(token(), desde, hasta)
            ResultadoAgenda.Exito(ordenes.sortedWith(compareBy({ it.programadaPara }, { it.numero })))
        } catch (e: ErrorApi) {
            when (e.tipo) {
                TipoErrorApi.RED -> ResultadoAgenda.Fallo(MensajesOrdenes.RED)
                TipoErrorApi.SESION_CADUCADA -> ResultadoAgenda.Fallo(MensajesOrdenes.SESION, sesionCaducada = true)
                else -> ResultadoAgenda.Fallo(MensajesOrdenes.DESCONOCIDO)
            }
        }
    }
}
