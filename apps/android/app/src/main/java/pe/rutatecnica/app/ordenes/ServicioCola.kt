package pe.rutatecnica.app.ordenes

import java.time.Instant
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import pe.rutatecnica.app.datos.Material
import pe.rutatecnica.app.datos.OrdenAgenda
import pe.rutatecnica.app.datos.PasoOrden

/** Lo que el indicador de sincronización muestra. */
data class ResumenCola(
    /** Cambios por enviar (incluye los que fallaron). */
    val pendientes: Int = 0,
    /** De esos, los que el servidor rechazó y piden atención. */
    val fallidas: Int = 0,
    val sincronizando: Boolean = false,
    val sinConexion: Boolean = false,
)

/** Una foto tomada que todavía no se subió. */
data class ComentarioPendiente(val id: String, val texto: String)
data class FotoPendiente(val id: String, val etiqueta: pe.rutatecnica.app.datos.EtiquetaFoto, val archivo: String)

/** Una firma hecha que todavía no se subió. */
data class FirmaPendiente(val id: String, val firmante: String, val archivo: String)

/** La cola vista por la app: agrega cambios, cuenta lo pendiente y le pone encima de lo leído lo que aún no se envió. */
class ServicioCola(
    private val cola: ColaLocal,
    private val archivos: ArchivosPendientes,
    private val usuario: () -> String?,
    /** Pide que se envíe pronto (en Android, agenda un trabajo de WorkManager). */
    private val disparar: () -> Unit = {},
) {
    private val _resumen = MutableStateFlow(ResumenCola())
    val resumen: StateFlow<ResumenCola> = _resumen.asStateFlow()

    suspend fun encolar(op: Operacion) {
        val u = usuario() ?: return
        cola.encolar(u, op)
        refrescar()
        disparar()
    }

    suspend fun guardarArchivo(nombre: String, bytes: ByteArray) = archivos.guardar(nombre, bytes)

    suspend fun leerArchivo(nombre: String): ByteArray? = archivos.leer(nombre)

    suspend fun pendientes(): List<Pendiente> = usuario()?.let { cola.pendientes(it) }.orEmpty()

    suspend fun pendientesDe(ordenId: String): List<Pendiente> = pendientes().filter { it.operacion.ordenId == ordenId }

    suspend fun refrescar() {
        val p = pendientes()
        _resumen.value = _resumen.value.copy(pendientes = p.size, fallidas = p.count { it.estado == EstadoPendiente.FALLIDA })
    }

    fun sincronizando(si: Boolean) { _resumen.value = _resumen.value.copy(sincronizando = si) }

    fun conexion(enLinea: Boolean) { _resumen.value = _resumen.value.copy(sinConexion = !enLinea) }

    suspend fun reintentar(id: Long) {
        cola.reintentar(id)
        refrescar()
        disparar()
    }

    /** El técnico renuncia a un cambio que el servidor no aceptó. */
    suspend fun descartar(pendiente: Pendiente) {
        cola.eliminar(pendiente.id)
        pendiente.operacion.archivoLocal?.let { archivos.borrar(it) }
        refrescar()
    }

    /** Borra todo lo pendiente y los archivos guardados (al cerrar sesión a propósito). */
    suspend fun vaciarTodo() {
        cola.vaciar()
        archivos.borrarTodos()
        refrescar()
    }

    suspend fun fotosPendientes(ordenId: String): List<FotoPendiente> =
        pendientesDe(ordenId).mapNotNull { (it.operacion as? Operacion.SubirFoto)?.let { f -> FotoPendiente(f.evidenciaId, f.etiqueta, f.archivo) } }

    /** Comentarios escritos y aún no enviados, del más viejo al más nuevo. */
    suspend fun comentariosPendientes(ordenId: String): List<ComentarioPendiente> =
        pendientesDe(ordenId).mapNotNull { (it.operacion as? Operacion.Comentar)?.let { c -> ComentarioPendiente(c.comentarioId, c.texto) } }

    suspend fun firmaPendiente(ordenId: String): FirmaPendiente? =
        pendientesDe(ordenId).firstNotNullOfOrNull { (it.operacion as? Operacion.SubirFirma)?.let { f -> FirmaPendiente(f.evidenciaId, f.firmante, f.archivo) } }

    /** Las órdenes tal como las dejó el técnico: con los cambios de estado, notas y motivo que aún no se enviaron. */
    suspend fun superponerOrdenes(ordenes: List<OrdenAgenda>): List<OrdenAgenda> {
        val p = pendientes()
        if (p.isEmpty()) return ordenes
        return ordenes.map { Superposicion.orden(it, p.filter { x -> x.operacion.ordenId == it.id }.map { x -> x.operacion }) }
    }

    /** El checklist y los materiales con lo marcado sin enviar. */
    suspend fun superponerDetalle(ordenId: String, pasos: List<PasoOrden>, materiales: List<Material>): DetalleLocal {
        val ops = pendientesDe(ordenId).map { it.operacion }
        return Superposicion.detalle(DetalleLocal(pasos, materiales), ops)
    }
}

/** Aplica, en orden, lo pendiente sobre lo leído. Es una función pura: repetirla da el mismo resultado. */
object Superposicion {
    fun orden(base: OrdenAgenda, ops: List<Operacion>): OrdenAgenda = ops.fold(base) { o, op ->
        when (op) {
            is Operacion.CambiarEstado -> o.copy(estado = op.destino)
            is Operacion.GuardarNotas -> o.copy(notasTecnico = op.notas)
            is Operacion.GuardarMotivoSinFirma -> o.copy(motivoSinFirma = op.motivo)
            else -> o
        }
    }

    fun detalle(base: DetalleLocal, ops: List<Operacion>): DetalleLocal = ops.fold(base) { d, op ->
        when (op) {
            is Operacion.MarcarPaso -> d.copy(
                pasos = d.pasos.map {
                    if (it.id == op.pasoId) it.copy(resultado = op.resultado, observacion = if (op.resultado == pe.rutatecnica.app.datos.ResultadoPaso.CON_OBSERVACION) op.observacion else null) else it
                },
            )
            is Operacion.AgregarMaterial ->
                if (d.materiales.any { it.id == op.materialId }) d else d.copy(materiales = d.materiales + Material(op.materialId, op.nombre, op.cantidad, op.unidad))
            is Operacion.QuitarMaterial -> d.copy(materiales = d.materiales.filterNot { it.id == op.materialId })
            else -> d
        }
    }
}

/** Reúne el envío de la cola y la descarga de lo nuevo, de una en una. */
class Sincronizacion(
    private val procesador: ProcesadorCola,
    private val sincronizador: Sincronizador,
    private val cola: ServicioCola,
    private val usuario: () -> String?,
) {
    private val candado = Mutex()

    /** Envía lo pendiente y, si hubo conexión, baja la agenda al día. `null` si no hay sesión. */
    suspend fun correr(): ResultadoProceso? {
        val u = usuario() ?: return null
        return candado.withLock {
            cola.sincronizando(true)
            try {
                val r = procesador.procesar(u)
                cola.refrescar()
                if (!r.sinConexion && !r.sesionCaducada) sincronizador.sincronizar(forzar = true)
                r
            } finally {
                cola.sincronizando(false)
            }
        }
    }
}
