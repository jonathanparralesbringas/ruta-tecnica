package pe.rutatecnica.app.ordenes

import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import pe.rutatecnica.app.red.ApiEjecucion
import pe.rutatecnica.app.red.ApiOrdenes
import pe.rutatecnica.app.red.ErrorApi

/**
 * Baja de internet la agenda de hoy y los dos días siguientes, con el checklist y los materiales de cada orden,
 * y la guarda en el teléfono para poder trabajar sin conexión. Si algo falla a medias no toca la copia anterior.
 */
class Sincronizador(
    private val token: suspend () -> String,
    private val apiOrdenes: ApiOrdenes,
    private val apiEjecucion: ApiEjecucion,
    private val local: AlmacenLocal,
    private val zona: () -> ZoneId = { ZoneId.systemDefault() },
    private val hoy: () -> LocalDate = { LocalDate.now() },
    private val ahora: () -> Instant = { Instant.now() },
    private val esperaMinimaMs: Long = 60_000,
) {
    private var ultimo: Instant? = null

    /** `true` si se sincronizó; `false` si no hubo red, la sesión caducó o se hizo hace muy poco. */
    suspend fun sincronizar(forzar: Boolean = false): Boolean {
        val previo = ultimo
        if (!forzar && previo != null && ahora().toEpochMilli() - previo.toEpochMilli() < esperaMinimaMs) return false
        return try {
            val z = zona()
            val desde = hoy().atStartOfDay(z).toInstant()
            val hasta = hoy().plusDays(DIAS.toLong()).atStartOfDay(z).toInstant()
            val t = token()
            val ordenes = apiOrdenes.agenda(t, desde, hasta).sortedWith(compareBy({ it.programadaPara }, { it.numero }))
            val detalles = ordenes.associate { it.id to DetalleLocal(apiEjecucion.pasos(t, it.id), apiEjecucion.materiales(t, it.id)) }
            val ya = ahora()
            local.reemplazarVentana(desde, hasta, ordenes, detalles, ya)
            ultimo = ya
            true
        } catch (e: ErrorApi) {
            false
        }
    }

    companion object {
        /** Hoy y los dos días siguientes. */
        const val DIAS = 3
    }
}
