package pe.rutatecnica.app.ordenes

import java.time.Instant
import pe.rutatecnica.app.datos.Material
import pe.rutatecnica.app.datos.OrdenAgenda
import pe.rutatecnica.app.datos.PasoOrden

/** El checklist y los materiales de una orden, tal como estaban la última vez que hubo internet. */
data class DetalleLocal(val pasos: List<PasoOrden>, val materiales: List<Material>)

/** Los días que la copia local cubre y cuándo se tomó. */
data class VentanaLocal(val desde: Instant, val hasta: Instant, val sincronizadoEn: Instant)

/**
 * Copia de lo que el técnico necesita para trabajar sin internet: la agenda de los próximos días con su checklist.
 * Es de un solo usuario: se borra entera al cerrar sesión, para que en un teléfono compartido no se vea la agenda ajena.
 */
interface AlmacenLocal {
    /** Cambia toda la copia por la nueva: órdenes de [desde] a [hasta] (sin incluir) y su detalle. */
    suspend fun reemplazarVentana(desde: Instant, hasta: Instant, ordenes: List<OrdenAgenda>, detalles: Map<String, DetalleLocal>, ahora: Instant)

    /** Las órdenes guardadas con fecha de [desde] a [hasta] (sin incluir), de la más temprana a la más tardía. */
    suspend fun ordenes(desde: Instant, hasta: Instant): List<OrdenAgenda>

    suspend fun ventana(): VentanaLocal?

    /** Pone al día órdenes que ya se leyeron con internet (por ejemplo, tras cambiar su estado). */
    suspend fun actualizarOrdenes(ordenes: List<OrdenAgenda>)

    /** Una orden de la copia local (para ponerle nombre en los avisos). */
    suspend fun orden(ordenId: String): OrdenAgenda?

    suspend fun detalle(ordenId: String): DetalleLocal?

    suspend fun guardarDetalle(ordenId: String, detalle: DetalleLocal)

    suspend fun borrarTodo()
}
