package pe.rutatecnica.app.ui

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import java.time.Instant
import java.time.LocalDate
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.drop
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import pe.rutatecnica.app.datos.OrdenAgenda
import pe.rutatecnica.app.ordenes.ResultadoAgenda
import pe.rutatecnica.app.ordenes.ServicioOrdenes
import pe.rutatecnica.app.ordenes.Sincronizador

data class EstadoAgenda(
    val dia: LocalDate,
    val cargando: Boolean = true,
    val ordenes: List<OrdenAgenda> = emptyList(),
    /** `true` cuando ya se cargó al menos una vez este día (para no mostrar «vacío» antes de tiempo). */
    val cargado: Boolean = false,
    val error: String? = null,
    val sesionCaducada: Boolean = false,
    /** Sin internet: la lista es la copia del teléfono, tomada en este momento. */
    val datosDe: Instant? = null,
    /** Id de la orden abierta en el detalle, o `null` si se ve la lista. */
    val abierta: String? = null,
) {
    val ordenAbierta: OrdenAgenda? get() = abierta?.let { id -> ordenes.firstOrNull { it.id == id } }
}

/** Pantalla de agenda: el día que se mira, la lista y la orden abierta. */
class ModeloAgenda(
    private val servicio: ServicioOrdenes,
    private val hoy: () -> LocalDate = { LocalDate.now() },
    /** Si se da, cada vez que se lee la agenda con internet se renueva la copia local. */
    private val sincronizador: Sincronizador? = null,
    /** Cuando cambia lo pendiente de envío, la agenda se vuelve a leer en silencio. */
    private val resumenCola: kotlinx.coroutines.flow.Flow<Int>? = null,
) : ViewModel() {
    private val _estado = MutableStateFlow(EstadoAgenda(dia = hoy()))
    val estado: StateFlow<EstadoAgenda> = _estado.asStateFlow()
    private var trabajo: Job? = null

    init {
        cargar()
        resumenCola?.let { flujo ->
            viewModelScope.launch { flujo.distinctUntilChanged().drop(1).collect { cargar(silencioso = true) } }
        }
    }

    fun cargar(silencioso: Boolean = false) {
        trabajo?.cancel() // si el técnico cambia de día rápido, vale solo la última respuesta
        val dia = _estado.value.dia
        if (!silencioso) _estado.value = _estado.value.copy(cargando = true, error = null)
        trabajo = viewModelScope.launch {
            val r = servicio.agenda(dia)
            _estado.value = when (r) {
                is ResultadoAgenda.Exito -> _estado.value.copy(cargando = false, cargado = true, ordenes = r.ordenes, error = null, datosDe = r.datosDe)
                is ResultadoAgenda.Fallo -> _estado.value.copy(cargando = false, error = r.mensaje, sesionCaducada = r.sesionCaducada, datosDe = null)
            }
            // Con internet, se aprovecha para dejar en el teléfono lo de los próximos días (sin hacer esperar a nadie).
            if (r is ResultadoAgenda.Exito && r.datosDe == null) sincronizador?.sincronizar()
        }
    }

    fun irA(dia: LocalDate) {
        if (dia == _estado.value.dia) return
        _estado.value = EstadoAgenda(dia = dia)
        cargar()
    }

    fun diaAnterior() = irA(_estado.value.dia.minusDays(1))

    fun diaSiguiente() = irA(_estado.value.dia.plusDays(1))

    fun irAHoy() = irA(hoy())

    fun abrir(orden: OrdenAgenda) { _estado.value = _estado.value.copy(abierta = orden.id) }

    fun cerrarDetalle() { _estado.value = _estado.value.copy(abierta = null) }
}
