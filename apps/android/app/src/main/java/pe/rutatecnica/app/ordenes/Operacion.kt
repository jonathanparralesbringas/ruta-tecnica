package pe.rutatecnica.app.ordenes

import java.time.Instant
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import pe.rutatecnica.app.datos.EstadoOrden
import pe.rutatecnica.app.datos.EtiquetaFoto
import pe.rutatecnica.app.datos.ResultadoPaso

/**
 * Un cambio que el técnico hizo y que todavía hay que enviar al servidor. Cada uno lleva lo necesario para
 * repetirse sin duplicar nada (los identificadores los elige la app al crearlos).
 */
sealed interface Operacion {
    val ordenId: String

    /** Texto corto para la lista de pendientes. */
    val descripcion: String

    data class CambiarEstado(
        override val ordenId: String,
        val destino: EstadoOrden,
        val ubicacion: Ubicacion?,
        val motivoSinUbicacion: MotivoSinUbicacion?,
        val ocurrioEn: Instant,
    ) : Operacion {
        override val descripcion get() = "Estado: ${destino.nombre.lowercase()}"
    }

    data class MarcarPaso(override val ordenId: String, val pasoId: String, val resultado: ResultadoPaso, val observacion: String?) : Operacion {
        override val descripcion get() = "Paso del checklist: ${resultado.nombre.lowercase()}"
    }

    data class GuardarNotas(override val ordenId: String, val notas: String?) : Operacion {
        override val descripcion get() = "Notas del trabajo"
    }

    data class GuardarMotivoSinFirma(override val ordenId: String, val motivo: String?) : Operacion {
        override val descripcion get() = "Motivo para completar sin firma"
    }

    data class AgregarMaterial(override val ordenId: String, val materialId: String, val nombre: String, val cantidad: Double, val unidad: String?) : Operacion {
        override val descripcion get() = "Material: $nombre"
    }

    data class QuitarMaterial(override val ordenId: String, val materialId: String) : Operacion {
        override val descripcion get() = "Quitar un material"
    }

    /** [archivo] es el nombre del JPEG guardado en el teléfono; se sube y luego se registra la evidencia. */
    data class SubirFoto(
        override val ordenId: String,
        val evidenciaId: String,
        val etiqueta: EtiquetaFoto,
        val archivo: String,
        val empresaId: String,
        val userId: String,
        val tomadaEn: Instant,
    ) : Operacion {
        override val descripcion get() = "Foto (${etiqueta.nombre.lowercase()})"
    }

    data class SubirFirma(
        override val ordenId: String,
        val evidenciaId: String,
        val firmante: String,
        val archivo: String,
        val empresaId: String,
        val userId: String,
    ) : Operacion {
        override val descripcion get() = "Firma de $firmante"
    }

    data class ReportarIncidente(override val ordenId: String, val incidenteId: String, val motivo: String) : Operacion {
        override val descripcion get() = "Incidente: ${motivo.take(40)}${if (motivo.length > 40) "…" else ""}"
    }

    data class Comentar(override val ordenId: String, val comentarioId: String, val texto: String) : Operacion {
        override val descripcion get() = "Comentario: ${texto.take(40)}${if (texto.length > 40) "…" else ""}"
    }

    /** Fotos y firmas pesan: se envían aparte, en segundo plano. */
    val esArchivo: Boolean get() = this is SubirFoto || this is SubirFirma

    /** El nombre del archivo guardado en el teléfono, si la operación lleva uno. */
    val archivoLocal: String? get() = when (this) {
        is SubirFoto -> archivo
        is SubirFirma -> archivo
        else -> null
    }
}

enum class EstadoPendiente { EN_COLA, FALLIDA }

/** Una operación en la cola, con lo que se sabe de sus envíos. [error] se muestra al técnico si [estado] es FALLIDA. */
data class Pendiente(
    val id: Long,
    val operacion: Operacion,
    val estado: EstadoPendiente = EstadoPendiente.EN_COLA,
    val intentos: Int = 0,
    val proximoIntento: Instant? = null,
    val error: String? = null,
)

/** Convierte operaciones a texto para guardarlas en la base local. Una ilegible devuelve `null`. */
object CodecCola {
    private val json = Json { ignoreUnknownKeys = true; encodeDefaults = true }

    @Serializable
    private data class Dto(
        val tipo: String,
        val ordenId: String,
        val destino: String? = null,
        val latitud: Double? = null,
        val longitud: Double? = null,
        val precisionM: Float? = null,
        val sinUbicacion: String? = null,
        val instante: String? = null,
        val pasoId: String? = null,
        val resultado: String? = null,
        val texto: String? = null,
        val id: String? = null,
        val nombre: String? = null,
        val cantidad: Double? = null,
        val unidad: String? = null,
        val etiqueta: String? = null,
        val archivo: String? = null,
        val empresaId: String? = null,
        val userId: String? = null,
    )

    fun codificar(o: Operacion): String = json.encodeToString(
        when (o) {
            is Operacion.CambiarEstado -> Dto(
                "estado", o.ordenId, destino = o.destino.clave, latitud = o.ubicacion?.latitud, longitud = o.ubicacion?.longitud,
                precisionM = o.ubicacion?.precisionM, sinUbicacion = o.motivoSinUbicacion?.clave, instante = o.ocurrioEn.toString(),
            )
            is Operacion.MarcarPaso -> Dto("paso", o.ordenId, pasoId = o.pasoId, resultado = o.resultado.clave, texto = o.observacion)
            is Operacion.GuardarNotas -> Dto("notas", o.ordenId, texto = o.notas)
            is Operacion.GuardarMotivoSinFirma -> Dto("motivo", o.ordenId, texto = o.motivo)
            is Operacion.AgregarMaterial -> Dto("material+", o.ordenId, id = o.materialId, nombre = o.nombre, cantidad = o.cantidad, unidad = o.unidad)
            is Operacion.QuitarMaterial -> Dto("material-", o.ordenId, id = o.materialId)
            is Operacion.ReportarIncidente -> Dto("incidente", o.ordenId, id = o.incidenteId, texto = o.motivo)
            is Operacion.Comentar -> Dto("comentario", o.ordenId, id = o.comentarioId, texto = o.texto)
            is Operacion.SubirFoto -> Dto("foto", o.ordenId, id = o.evidenciaId, etiqueta = o.etiqueta.clave, archivo = o.archivo, empresaId = o.empresaId, userId = o.userId, instante = o.tomadaEn.toString())
            is Operacion.SubirFirma -> Dto("firma", o.ordenId, id = o.evidenciaId, nombre = o.firmante, archivo = o.archivo, empresaId = o.empresaId, userId = o.userId)
        },
    )

    fun decodificar(texto: String): Operacion? = runCatching {
        val d = json.decodeFromString<Dto>(texto)
        when (d.tipo) {
            "estado" -> Operacion.CambiarEstado(
                d.ordenId, EstadoOrden.deClave(d.destino!!)!!,
                if (d.latitud != null && d.longitud != null) Ubicacion(d.latitud, d.longitud, d.precisionM) else null,
                d.sinUbicacion?.let { c -> MotivoSinUbicacion.entries.firstOrNull { it.clave == c } },
                Instant.parse(d.instante!!),
            )
            "paso" -> Operacion.MarcarPaso(d.ordenId, d.pasoId!!, ResultadoPaso.deClave(d.resultado!!)!!, d.texto)
            "notas" -> Operacion.GuardarNotas(d.ordenId, d.texto)
            "motivo" -> Operacion.GuardarMotivoSinFirma(d.ordenId, d.texto)
            "material+" -> Operacion.AgregarMaterial(d.ordenId, d.id!!, d.nombre!!, d.cantidad!!, d.unidad)
            "material-" -> Operacion.QuitarMaterial(d.ordenId, d.id!!)
            "incidente" -> Operacion.ReportarIncidente(d.ordenId, d.id!!, d.texto!!)
            "comentario" -> Operacion.Comentar(d.ordenId, d.id!!, d.texto!!)
            "foto" -> Operacion.SubirFoto(d.ordenId, d.id!!, EtiquetaFoto.deClave(d.etiqueta!!)!!, d.archivo!!, d.empresaId!!, d.userId!!, Instant.parse(d.instante!!))
            "firma" -> Operacion.SubirFirma(d.ordenId, d.id!!, d.nombre!!, d.archivo!!, d.empresaId!!, d.userId!!)
            else -> null
        }
    }.getOrNull()
}
