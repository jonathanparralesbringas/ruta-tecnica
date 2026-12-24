package pe.rutatecnica.app.ui

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import pe.rutatecnica.app.datos.EstadoOrden
import pe.rutatecnica.app.datos.EtiquetaFoto
import pe.rutatecnica.app.datos.Firma
import pe.rutatecnica.app.datos.Foto
import pe.rutatecnica.app.datos.Material
import pe.rutatecnica.app.datos.OrdenAgenda
import pe.rutatecnica.app.datos.PasoOrden
import pe.rutatecnica.app.datos.ResultadoPaso
import pe.rutatecnica.app.ordenes.CompresionFoto
import pe.rutatecnica.app.ordenes.DatosAvance
import pe.rutatecnica.app.ordenes.Ejecucion
import pe.rutatecnica.app.ordenes.Geo
import pe.rutatecnica.app.ordenes.LecturaUbicacion
import pe.rutatecnica.app.ordenes.MensajesEjecucion
import pe.rutatecnica.app.ordenes.MotivoSinUbicacion
import pe.rutatecnica.app.ordenes.ProveedorUbicacion
import pe.rutatecnica.app.ordenes.Resultado
import pe.rutatecnica.app.ordenes.ServicioEjecucion

/** El técnico está lejos del sitio: se le pregunta antes de registrar la llegada o el término. */
data class AvisoRango(val distanciaM: Int, val destino: EstadoOrden, val precisionM: Float?)

data class EstadoDetalle(
    val cargando: Boolean = true,
    val pasos: List<PasoOrden> = emptyList(),
    val materiales: List<Material> = emptyList(),
    val fotos: List<Foto> = emptyList(),
    val firma: Firma? = null,
    /** Lo que hay escrito en «motivo para completar sin firma» (puede no estar guardado todavía). */
    val motivoSinFirma: String = "",
    val motivoSinFirmaGuardado: String = "",
    val guardandoFirma: Boolean = false,
    /** Sin internet: el checklist y los materiales son los últimos guardados en el teléfono. */
    val sinConexion: Boolean = false,
    /** Esperando que el técnico confirme que de verdad está en el sitio. */
    val avisoRango: AvisoRango? = null,
    /** Lo que hay escrito en el cuadro de notas (puede no estar guardado todavía). */
    val notas: String = "",
    val notasGuardadas: String = "",
    /** Hay una operación en curso: se bloquean los botones para no repetirla. */
    val ocupado: Boolean = false,
    val subiendoFoto: Boolean = false,
    val error: String? = null,
    val aviso: String? = null,
    val sesionCaducada: Boolean = false,
) {
    val notasSinGuardar: Boolean get() = notas.trim() != notasGuardadas.trim()
    val motivoSinGuardar: Boolean get() = motivoSinFirma.trim() != motivoSinFirmaGuardado.trim()
}

/** Todo lo que se hace dentro de una orden: avanzar de estado, pasos, notas, materiales y fotos. */
class ModeloDetalle(
    private val servicio: ServicioEjecucion,
    private val ordenId: String,
    private val empresaId: String,
    private val userId: String,
    notasIniciales: String?,
    /** Se llama cuando cambió algo que la agenda debe volver a leer (el estado). */
    private val alCambiarEstado: () -> Unit,
    private val comprimir: (ByteArray) -> ByteArray? = CompresionFoto::comprimir,
    private val io: CoroutineDispatcher = Dispatchers.IO,
    private val ubicacion: ProveedorUbicacion = ProveedorUbicacion { LecturaUbicacion.Sin(MotivoSinUbicacion.DENEGADA) },
    motivoSinFirmaInicial: String? = null,
) : ViewModel() {
    private val _estado = MutableStateFlow(
        EstadoDetalle(
            notas = notasIniciales.orEmpty(),
            notasGuardadas = notasIniciales.orEmpty(),
            motivoSinFirma = motivoSinFirmaInicial.orEmpty(),
            motivoSinFirmaGuardado = motivoSinFirmaInicial.orEmpty(),
        ),
    )
    private var lecturaPendiente: LecturaUbicacion? = null
    val estado: StateFlow<EstadoDetalle> = _estado.asStateFlow()
    private val cacheFotos = HashMap<String, ByteArray>()

    init { cargar() }

    private fun actualizar(f: EstadoDetalle.() -> EstadoDetalle) { _estado.value = _estado.value.f() }

    private fun fallo(r: Resultado.Error) = actualizar { copy(error = r.mensaje, sesionCaducada = sesionCaducada || r.sesionCaducada, ocupado = false, subiendoFoto = false) }

    fun cargar() {
        actualizar { copy(cargando = true, error = null) }
        viewModelScope.launch {
            val pasos = servicio.pasos(ordenId)
            val materiales = servicio.materiales(ordenId)
            val fotos = servicio.fotos(ordenId)
            val firma = servicio.firma(ordenId)
            val primerError = listOf(pasos, materiales, fotos, firma).filterIsInstance<Resultado.Error>().firstOrNull()
            if (pasos is Resultado.Ok && materiales is Resultado.Ok) servicio.recordar(ordenId, pasos.valor, materiales.valor)
            if (primerError?.mensaje == MensajesEjecucion.RED) {
                val copia = servicio.detalleLocal(ordenId)
                if (copia != null) {
                    actualizar { copy(cargando = false, pasos = copia.pasos, materiales = copia.materiales, sinConexion = true, error = null) }
                    return@launch
                }
            }
            actualizar {
                copy(
                    cargando = false,
                    pasos = (pasos as? Resultado.Ok)?.valor ?: this.pasos,
                    materiales = (materiales as? Resultado.Ok)?.valor ?: this.materiales,
                    fotos = (fotos as? Resultado.Ok)?.valor ?: this.fotos,
                    firma = (firma as? Resultado.Ok)?.valor ?: this.firma,
                    sinConexion = false,
                    error = primerError?.mensaje,
                    sesionCaducada = sesionCaducada || primerError?.sesionCaducada == true,
                )
            }
        }
    }

    fun limpiarMensajes() = actualizar { copy(error = null, aviso = null) }

    /**
     * Lleva la orden al siguiente estado. Al llegar y al terminar lee la ubicación: si está a más de 200 m del sitio
     * pregunta antes ([EstadoDetalle.avisoRango]); si no hay ubicación, sigue y queda anotado el motivo.
     */
    fun avanzar(orden: OrdenAgenda) = avanzar(orden, confirmada = null)

    /** El técnico confirmó que está en el sitio aunque el GPS diga otra cosa. */
    fun confirmarFueraDeRango(orden: OrdenAgenda) {
        val lectura = lecturaPendiente ?: return
        lecturaPendiente = null
        actualizar { copy(avisoRango = null) }
        avanzar(orden, confirmada = lectura)
    }

    fun cancelarFueraDeRango() {
        lecturaPendiente = null
        actualizar { copy(avisoRango = null) }
    }

    private fun datos(lectura: LecturaUbicacion?): DatosAvance {
        val e = _estado.value
        return DatosAvance(
            ubicacion = (lectura as? LecturaUbicacion.Obtenida)?.ubicacion,
            motivoSinUbicacion = (lectura as? LecturaUbicacion.Sin)?.motivo,
            hayFirma = e.firma != null,
            motivoSinFirma = e.motivoSinFirmaGuardado,
        )
    }

    private fun avanzar(orden: OrdenAgenda, confirmada: LecturaUbicacion?) {
        if (_estado.value.ocupado) return
        actualizar { copy(ocupado = true, error = null, aviso = null, avisoRango = null) }
        viewModelScope.launch {
            // Primero lo que se puede revisar sin gastar GPS ni red (pasos pendientes, firma).
            servicio.revisarAntes(orden, _estado.value.pasos, datos(null))?.let { motivo ->
                fallo(Resultado.Error(motivo))
                return@launch
            }
            val destino = Ejecucion.siguienteAccion(orden.estado)?.destino
            val registraLugar = destino == EstadoOrden.EN_EJECUCION || destino == EstadoOrden.COMPLETADA
            val lectura = if (registraLugar) confirmada ?: ubicacion.actual() else null
            if (confirmada == null && lectura is LecturaUbicacion.Obtenida) {
                val d = Geo.distanciaAlSitio(lectura.ubicacion, orden.sitio)
                if (d != null && Geo.fueraDeRango(d)) {
                    lecturaPendiente = lectura
                    actualizar { copy(ocupado = false, avisoRango = AvisoRango(d, destino!!, lectura.ubicacion.precisionM)) }
                    return@launch
                }
            }
            when (val r = servicio.avanzar(orden, _estado.value.pasos, datos(lectura))) {
                is Resultado.Ok -> {
                    val nota = when {
                        lectura is LecturaUbicacion.Sin -> " Quedó anotado que no hubo ubicación."
                        confirmada != null -> " Quedó marcado como fuera de rango."
                        else -> ""
                    }
                    actualizar { copy(ocupado = false, aviso = "Listo: ${r.valor.nombre.lowercase()}.$nota") }
                    alCambiarEstado()
                }
                is Resultado.Error -> fallo(r)
            }
        }
    }

    fun editarMotivoSinFirma(texto: String) = actualizar { copy(motivoSinFirma = texto, aviso = null) }

    fun guardarMotivoSinFirma() {
        if (_estado.value.ocupado) return
        actualizar { copy(ocupado = true, error = null, aviso = null) }
        viewModelScope.launch {
            when (val r = servicio.guardarMotivoSinFirma(ordenId, _estado.value.motivoSinFirma)) {
                is Resultado.Ok -> actualizar {
                    copy(ocupado = false, motivoSinFirma = r.valor.orEmpty(), motivoSinFirmaGuardado = r.valor.orEmpty(), aviso = if (r.valor == null) "Motivo borrado." else "Motivo guardado.")
                }
                is Resultado.Error -> fallo(r)
            }
        }
    }

    /** [png] es el dibujo del cliente ya convertido; `null` o vacío si no dibujó nada. */
    fun guardarFirma(firmante: String, png: ByteArray?) {
        if (_estado.value.guardandoFirma || _estado.value.firma != null) return
        actualizar { copy(guardandoFirma = true, error = null, aviso = null) }
        viewModelScope.launch {
            when (val r = servicio.subirFirma(ordenId, empresaId, userId, firmante, png)) {
                is Resultado.Ok -> {
                    png?.let { cacheFotos[r.valor.ruta] = it }
                    actualizar { copy(guardandoFirma = false, firma = r.valor, aviso = "Firma guardada.") }
                }
                is Resultado.Error -> actualizar {
                    copy(guardandoFirma = false, error = r.mensaje, sesionCaducada = sesionCaducada || r.sesionCaducada)
                }
            }
        }
    }

    fun marcarPaso(paso: PasoOrden, resultado: ResultadoPaso, observacion: String? = null) {
        if (_estado.value.ocupado) return
        actualizar { copy(ocupado = true, error = null, aviso = null) }
        viewModelScope.launch {
            when (val r = servicio.marcarPaso(paso, resultado, observacion)) {
                is Resultado.Ok -> {
                    actualizar { copy(ocupado = false, pasos = pasos.map { if (it.id == paso.id) r.valor else it }) }
                    servicio.recordar(ordenId, _estado.value.pasos, _estado.value.materiales)
                }
                is Resultado.Error -> fallo(r)
            }
        }
    }

    fun editarNotas(texto: String) = actualizar { copy(notas = texto, aviso = null) }

    fun guardarNotas() {
        if (_estado.value.ocupado) return
        actualizar { copy(ocupado = true, error = null, aviso = null) }
        viewModelScope.launch {
            when (val r = servicio.guardarNotas(ordenId, _estado.value.notas)) {
                is Resultado.Ok -> actualizar { copy(ocupado = false, notas = r.valor.orEmpty(), notasGuardadas = r.valor.orEmpty(), aviso = "Notas guardadas.") }
                is Resultado.Error -> fallo(r)
            }
        }
    }

    fun agregarMaterial(nombre: String, cantidad: String, unidad: String, alAgregar: () -> Unit = {}) {
        if (_estado.value.ocupado) return
        actualizar { copy(ocupado = true, error = null, aviso = null) }
        viewModelScope.launch {
            when (val r = servicio.agregarMaterial(ordenId, nombre, cantidad, unidad)) {
                is Resultado.Ok -> {
                    actualizar { copy(ocupado = false, materiales = materiales + r.valor) }
                    servicio.recordar(ordenId, _estado.value.pasos, _estado.value.materiales)
                    alAgregar()
                }
                is Resultado.Error -> fallo(r)
            }
        }
    }

    fun quitarMaterial(material: Material) {
        if (_estado.value.ocupado) return
        actualizar { copy(ocupado = true, error = null, aviso = null) }
        viewModelScope.launch {
            when (val r = servicio.quitarMaterial(material.id)) {
                is Resultado.Ok -> {
                    actualizar { copy(ocupado = false, materiales = materiales.filterNot { it.id == material.id }) }
                    servicio.recordar(ordenId, _estado.value.pasos, _estado.value.materiales)
                }
                is Resultado.Error -> fallo(r)
            }
        }
    }

    /** [leer] entrega los bytes de la foto original (de la cámara o la galería); se comprime y sube fuera del hilo principal. */
    fun agregarFoto(etiqueta: EtiquetaFoto, leer: suspend () -> ByteArray?) {
        if (_estado.value.subiendoFoto) return
        actualizar { copy(subiendoFoto = true, error = null, aviso = null) }
        viewModelScope.launch {
            val jpeg = withContext(io) { leer()?.let(comprimir) }
            if (jpeg == null) {
                actualizar { copy(subiendoFoto = false, error = "No se pudo leer esa imagen.") }
                return@launch
            }
            when (val r = servicio.subirFoto(ordenId, empresaId, userId, etiqueta, jpeg, _estado.value.fotos.size)) {
                is Resultado.Ok -> {
                    cacheFotos[r.valor.ruta] = jpeg
                    actualizar { copy(subiendoFoto = false, fotos = fotos + r.valor, aviso = "Foto guardada (${etiqueta.nombre.lowercase()}).") }
                }
                is Resultado.Error -> fallo(r)
            }
        }
    }

    /** Bytes de una foto ya subida (para la miniatura); se guardan para no descargarla dos veces. */
    suspend fun bytesFoto(ruta: String): ByteArray? {
        cacheFotos[ruta]?.let { return it }
        return (servicio.descargarFoto(ruta) as? Resultado.Ok)?.valor?.takeIf { it.isNotEmpty() }?.also { cacheFotos[ruta] = it }
    }
}
