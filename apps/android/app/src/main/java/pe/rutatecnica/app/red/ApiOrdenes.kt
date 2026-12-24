package pe.rutatecnica.app.red

import java.time.Instant
import pe.rutatecnica.app.datos.OrdenAgenda

/**
 * Lectura de las órdenes del técnico. Aparte de [ApiSupabase] porque las órdenes crecen con cada
 * sprint (estados, pasos, evidencias) y así la autenticación no se toca. Lanza [ErrorApi].
 */
interface ApiOrdenes {
    /**
     * Órdenes con hora programada en `[desde, hasta)`, de la más temprana a la más tardía.
     * La base de datos solo entrega las del técnico que inició sesión.
     */
    suspend fun agenda(accessToken: String, desde: Instant, hasta: Instant): List<OrdenAgenda>
}
