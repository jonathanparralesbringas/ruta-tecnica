package pe.rutatecnica.app.ordenes

import pe.rutatecnica.app.red.ApiEjecucion
import pe.rutatecnica.app.red.AvisoApp
import pe.rutatecnica.app.red.ErrorApi

/** Muestra un aviso en el teléfono (una notificación). */
fun interface Notificador {
    /** `false` si no se pudo mostrar (por ejemplo, el técnico apagó las notificaciones). */
    fun mostrar(aviso: AvisoApp): Boolean
}

/**
 * Revisa los avisos que el servidor guardó para el técnico (le asignaron, reasignaron o cancelaron una orden) y
 * los muestra como notificaciones. Se corre al sincronizar (con la app cerrada también, desde WorkManager).
 */
class ServicioAvisos(
    private val token: suspend () -> String,
    private val api: ApiEjecucion,
    private val notificador: Notificador,
) {
    /** Cuántos avisos nuevos se mostraron. Con un error de red no hace nada: se reintenta en la próxima pasada. */
    suspend fun revisar(): Int = try {
        val t = token()
        val nuevos = api.avisosSinLeer(t)
        // Si hay muchos de golpe (teléfono apagado días) solo se muestran los más recientes; todos quedan leídos.
        val recientes = nuevos.takeLast(MAX_POR_PASADA)
        val mostrados = recientes.filter { notificador.mostrar(it) }
        // Si no se pudo mostrar (notificaciones apagadas) se dejan sin leer, para mostrarlos cuando se permitan.
        if (nuevos.isNotEmpty() && mostrados.size == recientes.size) api.marcarAvisosLeidos(t, nuevos.map { it.id })
        mostrados.size
    } catch (e: ErrorApi) {
        0
    }

    companion object {
        const val MAX_POR_PASADA = 5
    }
}
