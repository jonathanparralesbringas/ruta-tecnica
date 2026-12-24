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
    val notasTecnico: String? = null,
    val motivoSinFirma: String? = null,
)

enum class ResultadoPaso(val clave: String, val nombre: String) {
    PENDIENTE("pendiente", "Pendiente"),
    HECHO("hecho", "Hecho"),
    NO_APLICA("no_aplica", "No aplica"),
    CON_OBSERVACION("con_observacion", "Con observación");

    companion object {
        fun deClave(clave: String): ResultadoPaso? = entries.firstOrNull { it.clave == clave }
    }
}

/** Un paso del checklist de la orden. */
data class PasoOrden(
    val id: String,
    val orden: Int,
    val descripcion: String,
    val obligatorio: Boolean,
    val resultado: ResultadoPaso,
    val observacion: String?,
)

data class Material(val id: String, val nombre: String, val cantidad: Double, val unidad: String?)

enum class EtiquetaFoto(val clave: String, val nombre: String) {
    ANTES("antes", "Antes"),
    DURANTE("durante", "Durante"),
    DESPUES("despues", "Después");

    companion object {
        fun deClave(clave: String): EtiquetaFoto? = entries.firstOrNull { it.clave == clave }
    }
}

/** La firma del cliente ya subida: [ruta] es el PNG en el almacén y [firmante] quien firmó. */
data class Firma(val id: String, val firmante: String, val ruta: String, val tomadaEn: Instant)

/** Una foto ya subida. [ruta] es el nombre del archivo en el almacén («empresa/orden/archivo.jpg»). */
data class Foto(val id: String, val etiqueta: EtiquetaFoto, val ruta: String, val tomadaEn: Instant)
