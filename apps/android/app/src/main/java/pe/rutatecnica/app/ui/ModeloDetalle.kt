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
import pe.rutatecnica.app.datos.EtiquetaFoto
import pe.rutatecnica.app.datos.Foto
import pe.rutatecnica.app.datos.Material
import pe.rutatecnica.app.datos.OrdenAgenda
import pe.rutatecnica.app.datos.PasoOrden
import pe.rutatecnica.app.datos.ResultadoPaso
import pe.rutatecnica.app.ordenes.CompresionFoto
import pe.rutatecnica.app.ordenes.Resultado
import pe.rutatecnica.app.ordenes.ServicioEjecucion

data class EstadoDetalle(
    val cargando: Boolean = true,
    val pasos: List<PasoOrden> = emptyList(),
    val materiales: List<Material> = emptyList(),
    val fotos: List<Foto> = emptyList(),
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
) : ViewModel() {
    private val _estado = MutableStateFlow(EstadoDetalle(notas = notasIniciales.orEmpty(), notasGuardadas = notasIniciales.orEmpty()))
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
            val primerError = listOf(pasos, materiales, fotos).filterIsInstance<Resultado.Error>().firstOrNull()
            actualizar {
                copy(
                    cargando = false,
                    pasos = (pasos as? Resultado.Ok)?.valor ?: this.pasos,
                    materiales = (materiales as? Resultado.Ok)?.valor ?: this.materiales,
                    fotos = (fotos as? Resultado.Ok)?.valor ?: this.fotos,
                    error = primerError?.mensaje,
                    sesionCaducada = sesionCaducada || primerError?.sesionCaducada == true,
                )
            }
        }
    }

    fun limpiarMensajes() = actualizar { copy(error = null, aviso = null) }

    fun avanzar(orden: OrdenAgenda) {
        if (_estado.value.ocupado) return
        actualizar { copy(ocupado = true, error = null, aviso = null) }
        viewModelScope.launch {
            when (val r = servicio.avanzar(orden, _estado.value.pasos)) {
                is Resultado.Ok -> {
                    actualizar { copy(ocupado = false, aviso = "Listo: ${r.valor.nombre.lowercase()}.") }
                    alCambiarEstado()
                }
                is Resultado.Error -> fallo(r)
            }
        }
    }

    fun marcarPaso(paso: PasoOrden, resultado: ResultadoPaso, observacion: String? = null) {
        if (_estado.value.ocupado) return
        actualizar { copy(ocupado = true, error = null, aviso = null) }
        viewModelScope.launch {
            when (val r = servicio.marcarPaso(paso, resultado, observacion)) {
                is Resultado.Ok -> actualizar { copy(ocupado = false, pasos = pasos.map { if (it.id == paso.id) r.valor else it }) }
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
                is Resultado.Ok -> actualizar { copy(ocupado = false, materiales = materiales.filterNot { it.id == material.id }) }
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
