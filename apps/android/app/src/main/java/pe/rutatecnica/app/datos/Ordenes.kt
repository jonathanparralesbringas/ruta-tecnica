package pe.rutatecnica.app.datos

import java.time.Instant

/** Estados de una orden. Las claves son las del tipo `estado_orden` de la base de datos. */
enum class EstadoOrden(val clave: String, val nombre: String) {
    PENDIENTE("pendiente", "Pendiente"),
    ASIGNADA("asignada", "Asignada"),
    EN_CAMINO("en_camino", "En camino"),
    EN_EJECUCION("en_ejecucion", "En ejecución"),
    COMPLETADA("completada", "Completada"),
    CANCELADA("cancelada", "Cancelada");

    companion object {
        fun deClave(clave: String): EstadoOrden? = entries.firstOrNull { it.clave == clave }
    }
}

enum class Prioridad(val clave: String, val nombre: String) {
    BAJA("baja", "Baja"),
    NORMAL("normal", "Normal"),
    ALTA("alta", "Alta"),
    URGENTE("urgente", "Urgente");

    companion object {
        fun deClave(clave: String): Prioridad? = entries.firstOrNull { it.clave == clave }
    }
}

/** El lugar del trabajo. Las coordenadas son opcionales: sin ellas se usa la dirección escrita. */
data class Sitio(
    val nombre: String,
    val direccion: String?,
    val referencia: String?,
    val latitud: Double?,
    val longitud: Double?,
    val contactoNombre: String?,
    val contactoTelefono: String?,
)

/** Una orden tal como la ve el técnico en su agenda y en el detalle. */
data class OrdenAgenda(
    val id: String,
    val numero: Long,
    val estado: EstadoOrden,
    val prioridad: Prioridad,
    val programadaPara: Instant,
    val descripcion: String?,
    val observaciones: String?,
    val clienteNombre: String,
    val clienteTelefono: String?,
    val sitio: Sitio,
    val tipoServicio: String?,
)
