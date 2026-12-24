package pe.rutatecnica.app.ordenes

import java.time.Instant
import java.util.UUID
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
    /** [pendiente]: no hubo internet; quedó guardado en el teléfono y se enviará solo. */
    data class Ok<T>(val valor: T, val pendiente: Boolean = false) : Resultado<T>

    /** [sesionCaducada]: hay que volver a iniciar sesión. */
    data class Error(val mensaje: String, val sesionCaducada: Boolean = false) : Resultado<Nothing>
}

object MensajesEjecucion {
    const val INCIDENTE_CORTO = "Cuenta qué pasó (al menos 3 letras)."
    const val INCIDENTE_LARGO = "El incidente es muy largo (máximo 500 letras)."
    const val COMENTARIO_VACIO = "Escribe el comentario."
    const val COMENTARIO_LARGO = "El comentario es muy largo (máximo 1000 letras)."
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

/**
 * Lo que el técnico hace durante el trabajo. Valida lo evidente antes de llamar al servidor; la base de datos decide el resto.
 * Con [cola], un cambio que no puede enviarse por falta de internet se guarda en el teléfono y se envía solo después;
 * si ya había cambios pendientes de esa orden, el nuevo entra detrás de ellos para respetar el orden.
 */
class ServicioEjecucion(
    private val token: suspend () -> String,
    private val api: ApiEjecucion,
    /** Copia local del checklist y los materiales, para consultarlos sin internet. */
    private val local: AlmacenLocal? = null,
    private val cola: ServicioCola? = null,
    private val nuevoId: () -> String = { UUID.randomUUID().toString() },
    private val ahora: () -> Instant = { Instant.now() },
) {
    private fun traducir(e: ErrorApi): Resultado.Error = when (e.tipo) {
        TipoErrorApi.RED -> Resultado.Error(MensajesEjecucion.RED)
        TipoErrorApi.SESION_CADUCADA -> Resultado.Error(MensajesEjecucion.SESION, sesionCaducada = true)
        TipoErrorApi.REGLA -> Resultado.Error(e.message?.takeIf { it.isNotBlank() } ?: MensajesEjecucion.DESCONOCIDO)
        else -> Resultado.Error(MensajesEjecucion.DESCONOCIDO)
    }

    private suspend fun <T> intentar(bloque: suspend (String) -> T): Resultado<T> = try {
        Resultado.Ok(bloque(token()))
    } catch (e: ErrorApi) {
        traducir(e)
    }

    /** Escribe en el servidor; sin internet (o con cambios anteriores de esa orden esperando) lo deja en la cola. */
    private suspend fun <T> escribir(op: Operacion, valor: T, directo: suspend (String) -> Unit): Resultado<T> {
        val c = cola ?: return intentar { directo(it); valor }
        if (c.pendientesDe(op.ordenId).isNotEmpty()) {
            c.encolar(op)
            return Resultado.Ok(valor, pendiente = true)
        }
        return try {
            directo(token())
            Resultado.Ok(valor)
        } catch (e: ErrorApi) {
            if (e.tipo == TipoErrorApi.RED) {
                c.encolar(op)
                Resultado.Ok(valor, pendiente = true)
            } else traducir(e)
        }
    }

    /** Lo guardado en el teléfono la última vez que hubo internet, si existe. */
    suspend fun detalleLocal(ordenId: String): DetalleLocal? = runCatching { local?.detalle(ordenId) }.getOrNull()

    /** Deja en el teléfono el checklist y los materiales tal como están ahora. */
    suspend fun recordar(ordenId: String, pasos: List<PasoOrden>, materiales: List<Material>) {
        runCatching { local?.guardarDetalle(ordenId, DetalleLocal(pasos, materiales)) }
    }

    /** Con lo marcado sin enviar encima de lo leído. */
    suspend fun superponer(ordenId: String, pasos: List<PasoOrden>, materiales: List<Material>): DetalleLocal =
        cola?.superponerDetalle(ordenId, pasos, materiales) ?: DetalleLocal(pasos, materiales)

    /** Cambios en la cola de envío (cuántos faltan, si hay internet…). */
    val resumenCola get() = cola?.resumen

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
        val ubicacion = datos.ubicacion.takeIf { registraLugar }
        val motivo = datos.motivoSinUbicacion.takeIf { registraLugar && datos.ubicacion == null }
        val op = Operacion.CambiarEstado(orden.id, accion.destino, ubicacion, motivo, ahora())
        return escribir(op, accion.destino) { api.cambiarEstado(it, orden.id, accion.destino, ubicacion, motivo) }
    }

    suspend fun firma(ordenId: String) = intentar { api.firma(it, ordenId) }

    /** La firma pendiente de subir (si la hubo sin internet). */
    suspend fun firmaPendiente(ordenId: String) = cola?.firmaPendiente(ordenId)

    suspend fun fotosPendientes(ordenId: String) = cola?.fotosPendientes(ordenId).orEmpty()

    suspend fun leerArchivoPendiente(nombre: String) = cola?.leerArchivo(nombre)

    /** Guarda la firma en el teléfono y se sube en segundo plano; sin cola, se sube ya. */
    suspend fun subirFirma(ordenId: String, empresaId: String, userId: String, firmante: String, png: ByteArray?): Resultado<Firma> {
        val nombre = firmante.trim()
        if (nombre.isEmpty()) return Resultado.Error(MensajesEjecucion.NOMBRE_FIRMANTE)
        if (png == null || png.isEmpty()) return Resultado.Error(MensajesEjecucion.FIRMA_VACIA)
        val c = cola ?: return intentar { api.subirFirma(it, empresaId, ordenId, userId, nombre.take(120), png, null) }
        val id = nuevoId()
        val archivo = "firma-$id.png"
        c.guardarArchivo(archivo, png)
        c.encolar(Operacion.SubirFirma(ordenId, id, nombre.take(120), archivo, empresaId, userId))
        return Resultado.Ok(Firma(id, nombre.take(120), "$empresaId/$ordenId/firma-$id.png", ahora()), pendiente = true)
    }

    suspend fun guardarMotivoSinFirma(ordenId: String, motivo: String): Resultado<String?> {
        val limpio = motivo.trim().takeIf { it.isNotEmpty() }
        if ((limpio?.length ?: 0) > Ejecucion.MAX_MOTIVO) return Resultado.Error(MensajesEjecucion.MOTIVO_LARGO)
        return escribir(Operacion.GuardarMotivoSinFirma(ordenId, limpio), limpio) { api.guardarMotivoSinFirma(it, ordenId, limpio) }
    }

    suspend fun marcarPaso(ordenId: String, paso: PasoOrden, resultado: ResultadoPaso, observacion: String?): Resultado<PasoOrden> {
        val obs = observacion?.trim()?.takeIf { it.isNotEmpty() }
        if (resultado == ResultadoPaso.CON_OBSERVACION && obs == null) return Resultado.Error(MensajesEjecucion.OBSERVACION)
        val guardada = if (resultado == ResultadoPaso.CON_OBSERVACION) obs else null
        return escribir(Operacion.MarcarPaso(ordenId, paso.id, resultado, guardada), paso.copy(resultado = resultado, observacion = guardada)) {
            api.marcarPaso(it, paso.id, resultado, guardada)
        }
    }

    /** Avisa al supervisor de un problema en la orden; sin internet queda en el teléfono y se envía solo. */
    suspend fun reportarIncidente(ordenId: String, motivo: String): Resultado<Unit> {
        val limpio = motivo.trim()
        if (limpio.length < Ejecucion.MIN_INCIDENTE) return Resultado.Error(MensajesEjecucion.INCIDENTE_CORTO)
        if (limpio.length > Ejecucion.MAX_INCIDENTE) return Resultado.Error(MensajesEjecucion.INCIDENTE_LARGO)
        val id = nuevoId()
        return escribir(Operacion.ReportarIncidente(ordenId, id, limpio), Unit) { api.reportarIncidente(it, ordenId, id, limpio) }
    }

    suspend fun comentarios(ordenId: String) = intentar { api.comentarios(it, ordenId) }

    suspend fun comentariosPendientes(ordenId: String) = cola?.comentariosPendientes(ordenId).orEmpty()

    /** Escribe en la orden para que lo vea la coordinación; sin internet se guarda y se envía solo. */
    suspend fun comentar(ordenId: String, texto: String): Resultado<Unit> {
        val limpio = texto.trim()
        if (limpio.isEmpty()) return Resultado.Error(MensajesEjecucion.COMENTARIO_VACIO)
        if (limpio.length > Ejecucion.MAX_COMENTARIO) return Resultado.Error(MensajesEjecucion.COMENTARIO_LARGO)
        val id = nuevoId()
        return escribir(Operacion.Comentar(ordenId, id, limpio), Unit) { api.comentar(it, ordenId, id, limpio) }
    }

    suspend fun guardarNotas(ordenId: String, notas: String): Resultado<String?> {
        val limpias = notas.trim().takeIf { it.isNotEmpty() }
        if ((limpias?.length ?: 0) > Ejecucion.MAX_NOTAS) return Resultado.Error(MensajesEjecucion.NOTAS_LARGAS)
        return escribir(Operacion.GuardarNotas(ordenId, limpias), limpias) { api.guardarNotas(it, ordenId, limpias) }
    }

    suspend fun agregarMaterial(ordenId: String, nombre: String, cantidad: String, unidad: String): Resultado<Material> {
        val n = nombre.trim()
        if (n.isEmpty()) return Resultado.Error(MensajesEjecucion.NOMBRE_MATERIAL)
        val c = Ejecucion.leerCantidad(cantidad) ?: return Resultado.Error(MensajesEjecucion.CANTIDAD)
        val u = unidad.trim().take(20).takeIf { it.isNotEmpty() }
        val id = nuevoId() // lo elige la app: si el envío se repite, el servidor no duplica el material
        val material = Material(id, n.take(120), c, u)
        return escribir(Operacion.AgregarMaterial(ordenId, id, material.nombre, c, u), material) { api.agregarMaterial(it, ordenId, material.nombre, c, u, id) }
    }

    suspend fun quitarMaterial(ordenId: String, id: String) =
        escribir(Operacion.QuitarMaterial(ordenId, id), Unit) { api.quitarMaterial(it, id) }

    /** Con cola, la foto se guarda en el teléfono y se sube en segundo plano; sin cola se sube ya. */
    suspend fun subirFoto(
        ordenId: String,
        empresaId: String,
        userId: String,
        etiqueta: EtiquetaFoto,
        jpeg: ByteArray,
        yaSubidas: Int,
    ): Resultado<Foto> {
        if (yaSubidas >= Ejecucion.MAX_FOTOS) return Resultado.Error(MensajesEjecucion.MAX_FOTOS)
        val c = cola ?: return intentar { api.subirFoto(it, empresaId, ordenId, userId, etiqueta, jpeg, null) }
        val id = nuevoId()
        val archivo = "foto-$id.jpg"
        c.guardarArchivo(archivo, jpeg)
        c.encolar(Operacion.SubirFoto(ordenId, id, etiqueta, archivo, empresaId, userId, ahora()))
        return Resultado.Ok(Foto(id, etiqueta, "$empresaId/$ordenId/$id.jpg", ahora()), pendiente = true)
    }

    suspend fun descargarFoto(ruta: String) = intentar { api.descargarFoto(it, ruta) }
}
