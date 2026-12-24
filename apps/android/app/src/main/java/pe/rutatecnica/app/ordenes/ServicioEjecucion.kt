package pe.rutatecnica.app.ordenes

import pe.rutatecnica.app.datos.EstadoOrden
import pe.rutatecnica.app.datos.EtiquetaFoto
import pe.rutatecnica.app.datos.Firma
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
    const val FALTA_FIRMA = "Falta la firma del cliente. Hazla firmar o escribe el motivo por el que no firma."
    const val NOMBRE_FIRMANTE = "Escribe el nombre de quien firma."
    const val FIRMA_VACIA = "El cliente todavía no firmó en el recuadro."
    const val MOTIVO_LARGO = "El motivo es demasiado largo."
}

/** Lo que se sabe al pasar la orden de estado: dónde está el técnico y si ya se firmó. */
data class DatosAvance(
    val ubicacion: Ubicacion? = null,
    val motivoSinUbicacion: MotivoSinUbicacion? = null,
    val hayFirma: Boolean = false,
    val motivoSinFirma: String? = null,
)

/** Lo que el técnico hace durante el trabajo. Valida lo evidente antes de llamar al servidor; la base de datos decide el resto. */
class ServicioEjecucion(
    private val token: suspend () -> String,
    private val api: ApiEjecucion,
    /** Copia local del checklist y los materiales, para consultarlos sin internet. */
    private val local: AlmacenLocal? = null,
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

    /** Lo guardado en el teléfono la última vez que hubo internet, si existe. */
    suspend fun detalleLocal(ordenId: String): DetalleLocal? = runCatching { local?.detalle(ordenId) }.getOrNull()

    /** Deja en el teléfono el checklist y los materiales tal como están ahora. */
    suspend fun recordar(ordenId: String, pasos: List<PasoOrden>, materiales: List<Material>) {
        runCatching { local?.guardarDetalle(ordenId, DetalleLocal(pasos, materiales)) }
    }

    suspend fun pasos(ordenId: String) = intentar { api.pasos(it, ordenId) }
    suspend fun materiales(ordenId: String) = intentar { api.materiales(it, ordenId) }
    suspend fun fotos(ordenId: String) = intentar { api.fotos(it, ordenId) }

    /** Lo que impide terminar la orden ahora mismo (se revisa antes de leer el GPS o llamar al servidor), o `null`. */
    fun revisarAntes(orden: OrdenAgenda, pasos: List<PasoOrden>, datos: DatosAvance): String? {
        val accion = Ejecucion.siguienteAccion(orden.estado) ?: return "Esta orden ya no admite cambios."
        if (accion.destino != EstadoOrden.COMPLETADA) return null
        if (Ejecucion.pendientesObligatorios(pasos).isNotEmpty()) return MensajesEjecucion.FALTAN_PASOS
        if (!datos.hayFirma && datos.motivoSinFirma.isNullOrBlank()) return MensajesEjecucion.FALTA_FIRMA
        return null
    }

    /** Pasa la orden al siguiente estado; al llegar y al terminar manda también la ubicación. */
    suspend fun avanzar(orden: OrdenAgenda, pasos: List<PasoOrden>, datos: DatosAvance = DatosAvance()): Resultado<EstadoOrden> {
        revisarAntes(orden, pasos, datos)?.let { return Resultado.Error(it) }
        val accion = Ejecucion.siguienteAccion(orden.estado) ?: return Resultado.Error("Esta orden ya no admite cambios.")
        val registraLugar = accion.destino == EstadoOrden.EN_EJECUCION || accion.destino == EstadoOrden.COMPLETADA
        return intentar {
            api.cambiarEstado(
                it, orden.id, accion.destino,
                ubicacion = datos.ubicacion.takeIf { registraLugar },
                motivo = datos.motivoSinUbicacion.takeIf { registraLugar && datos.ubicacion == null },
            )
            accion.destino
        }
    }

    suspend fun firma(ordenId: String) = intentar { api.firma(it, ordenId) }

    suspend fun subirFirma(ordenId: String, empresaId: String, userId: String, firmante: String, png: ByteArray?): Resultado<Firma> {
        val nombre = firmante.trim()
        if (nombre.isEmpty()) return Resultado.Error(MensajesEjecucion.NOMBRE_FIRMANTE)
        if (png == null || png.isEmpty()) return Resultado.Error(MensajesEjecucion.FIRMA_VACIA)
        return intentar { api.subirFirma(it, empresaId, ordenId, userId, nombre.take(120), png) }
    }

    suspend fun guardarMotivoSinFirma(ordenId: String, motivo: String): Resultado<String?> {
        val limpio = motivo.trim().takeIf { it.isNotEmpty() }
        if ((limpio?.length ?: 0) > Ejecucion.MAX_MOTIVO) return Resultado.Error(MensajesEjecucion.MOTIVO_LARGO)
        return intentar { api.guardarMotivoSinFirma(it, ordenId, limpio); limpio }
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
