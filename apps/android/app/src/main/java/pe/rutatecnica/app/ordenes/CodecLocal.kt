package pe.rutatecnica.app.ordenes

import java.time.Instant
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import pe.rutatecnica.app.datos.EstadoOrden
import pe.rutatecnica.app.datos.Material
import pe.rutatecnica.app.datos.OrdenAgenda
import pe.rutatecnica.app.datos.PasoOrden
import pe.rutatecnica.app.datos.Prioridad
import pe.rutatecnica.app.datos.ResultadoPaso
import pe.rutatecnica.app.datos.Sitio

/** Convierte órdenes y detalles a texto JSON y de vuelta, para guardarlos en la base local. Lo ilegible devuelve `null`. */
object CodecLocal {
    private val json = Json { ignoreUnknownKeys = true; encodeDefaults = true }

    @Serializable
    private data class SitioDto(
        val nombre: String,
        val direccion: String? = null,
        val referencia: String? = null,
        val latitud: Double? = null,
        val longitud: Double? = null,
        val contactoNombre: String? = null,
        val contactoTelefono: String? = null,
    )

    @Serializable
    private data class OrdenDto(
        val id: String,
        val numero: Long,
        val estado: String,
        val prioridad: String,
        val programadaPara: String,
        val descripcion: String? = null,
        val observaciones: String? = null,
        val clienteNombre: String,
        val clienteTelefono: String? = null,
        val sitio: SitioDto,
        val tipoServicio: String? = null,
        val notasTecnico: String? = null,
        val motivoSinFirma: String? = null,
    )

    @Serializable
    private data class PasoDto(val id: String, val orden: Int, val descripcion: String, val obligatorio: Boolean, val resultado: String, val observacion: String? = null)

    @Serializable
    private data class MaterialDto(val id: String, val nombre: String, val cantidad: Double, val unidad: String? = null)

    @Serializable
    private data class DetalleDto(val pasos: List<PasoDto> = emptyList(), val materiales: List<MaterialDto> = emptyList())

    fun codificarOrden(o: OrdenAgenda): String = json.encodeToString(
        OrdenDto(
            o.id, o.numero, o.estado.clave, o.prioridad.clave, o.programadaPara.toString(), o.descripcion, o.observaciones,
            o.clienteNombre, o.clienteTelefono,
            SitioDto(o.sitio.nombre, o.sitio.direccion, o.sitio.referencia, o.sitio.latitud, o.sitio.longitud, o.sitio.contactoNombre, o.sitio.contactoTelefono),
            o.tipoServicio, o.notasTecnico, o.motivoSinFirma,
        ),
    )

    fun decodificarOrden(texto: String): OrdenAgenda? = runCatching {
        val d = json.decodeFromString<OrdenDto>(texto)
        OrdenAgenda(
            id = d.id,
            numero = d.numero,
            estado = EstadoOrden.deClave(d.estado) ?: return null,
            prioridad = Prioridad.deClave(d.prioridad) ?: return null,
            programadaPara = Instant.parse(d.programadaPara),
            descripcion = d.descripcion,
            observaciones = d.observaciones,
            clienteNombre = d.clienteNombre,
            clienteTelefono = d.clienteTelefono,
            sitio = Sitio(d.sitio.nombre, d.sitio.direccion, d.sitio.referencia, d.sitio.latitud, d.sitio.longitud, d.sitio.contactoNombre, d.sitio.contactoTelefono),
            tipoServicio = d.tipoServicio,
            notasTecnico = d.notasTecnico,
            motivoSinFirma = d.motivoSinFirma,
        )
    }.getOrNull()

    fun codificarDetalle(d: DetalleLocal): String = json.encodeToString(
        DetalleDto(
            d.pasos.map { PasoDto(it.id, it.orden, it.descripcion, it.obligatorio, it.resultado.clave, it.observacion) },
            d.materiales.map { MaterialDto(it.id, it.nombre, it.cantidad, it.unidad) },
        ),
    )

    fun decodificarDetalle(texto: String): DetalleLocal? = runCatching {
        val d = json.decodeFromString<DetalleDto>(texto)
        DetalleLocal(
            pasos = d.pasos.mapNotNull { p -> ResultadoPaso.deClave(p.resultado)?.let { PasoOrden(p.id, p.orden, p.descripcion, p.obligatorio, it, p.observacion) } },
            materiales = d.materiales.map { Material(it.id, it.nombre, it.cantidad, it.unidad) },
        )
    }.getOrNull()
}
