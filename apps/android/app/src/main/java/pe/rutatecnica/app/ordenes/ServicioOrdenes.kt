package pe.rutatecnica.app.ordenes

import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import pe.rutatecnica.app.datos.OrdenAgenda
import pe.rutatecnica.app.red.ApiOrdenes
import pe.rutatecnica.app.red.ErrorApi
import pe.rutatecnica.app.red.TipoErrorApi

sealed interface ResultadoAgenda {
    /** [datosDe] distinto de `null`: no hay internet y se muestra la copia del teléfono, tomada en ese momento. */
    data class Exito(val ordenes: List<OrdenAgenda>, val datosDe: Instant? = null) : ResultadoAgenda

    /** [sesionCaducada]: hay que volver a iniciar sesión; reintentar no sirve. */
    data class Fallo(val mensaje: String, val sesionCaducada: Boolean = false) : ResultadoAgenda
}

object MensajesOrdenes {
    const val RED = "No hay conexión. Revisa tu internet e inténtalo de nuevo."
    const val SESION = "Tu sesión caducó. Vuelve a iniciar sesión."
    const val DESCONOCIDO = "No pudimos cargar tu agenda. Inténtalo de nuevo."
    const val FUERA_DE_COPIA = "Sin conexión. Sin internet solo puedes ver hoy y los dos días siguientes."
}

/**
 * Agenda del técnico: las órdenes de un día, de la hora más temprana a la más tardía.
 * [token] entrega un token vigente (renovándolo si hace falta) o lanza [ErrorApi].
 */
class ServicioOrdenes(
    private val token: suspend () -> String,
    private val api: ApiOrdenes,
    /** Copia local para cuando no hay internet; sin ella la agenda solo funciona en línea. */
    private val local: AlmacenLocal? = null,
    /** Con la cola, a lo leído se le suman los cambios del técnico que aún no se enviaron. */
    private val cola: ServicioCola? = null,
    private val zona: () -> ZoneId = { ZoneId.systemDefault() },
) {
    suspend fun agenda(dia: LocalDate): ResultadoAgenda {
        val z = zona()
        return try {
            val desde = dia.atStartOfDay(z).toInstant()
            val hasta = dia.plusDays(1).atStartOfDay(z).toInstant() // por el cambio de hora, no «+24 h»
            val ordenes = api.agenda(token(), desde, hasta)
            // Lo que se acaba de leer con internet deja la copia local al día (por ejemplo, el estado nuevo de una orden).
            runCatching { local?.actualizarOrdenes(ordenes) }
            ResultadoAgenda.Exito(conPendientes(ordenes).sortedWith(compareBy({ it.programadaPara }, { it.numero })))
        } catch (e: ErrorApi) {
            when (e.tipo) {
                TipoErrorApi.RED -> sinConexion(dia, z)
                TipoErrorApi.SESION_CADUCADA -> ResultadoAgenda.Fallo(MensajesOrdenes.SESION, sesionCaducada = true)
                else -> ResultadoAgenda.Fallo(MensajesOrdenes.DESCONOCIDO)
            }
        }
    }

    /** Sin internet: la copia del teléfono, si cubre ese día. */
    private suspend fun sinConexion(dia: LocalDate, z: ZoneId): ResultadoAgenda {
        val copia = local ?: return ResultadoAgenda.Fallo(MensajesOrdenes.RED)
        val ventana = runCatching { copia.ventana() }.getOrNull() ?: return ResultadoAgenda.Fallo(MensajesOrdenes.RED)
        val desde = dia.atStartOfDay(z).toInstant()
        val hasta = dia.plusDays(1).atStartOfDay(z).toInstant()
        if (desde < ventana.desde || hasta > ventana.hasta) return ResultadoAgenda.Fallo(MensajesOrdenes.FUERA_DE_COPIA)
        val ordenes = runCatching { copia.ordenes(desde, hasta) }.getOrNull() ?: return ResultadoAgenda.Fallo(MensajesOrdenes.RED)
        return ResultadoAgenda.Exito(conPendientes(ordenes).sortedWith(compareBy({ it.programadaPara }, { it.numero })), datosDe = ventana.sincronizadoEn)
    }

    private suspend fun conPendientes(ordenes: List<OrdenAgenda>) = cola?.superponerOrdenes(ordenes) ?: ordenes
}
