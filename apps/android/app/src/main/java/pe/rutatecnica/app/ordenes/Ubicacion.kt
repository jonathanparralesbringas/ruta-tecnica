package pe.rutatecnica.app.ordenes

import kotlin.math.asin
import kotlin.math.cos
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlin.math.sqrt
import pe.rutatecnica.app.datos.Sitio

/** Un punto del mapa. [precisionM] es el radio de error que informa el teléfono (puede faltar). */
data class Ubicacion(val latitud: Double, val longitud: Double, val precisionM: Float? = null)

/** Por qué no hay ubicación. Las claves viajan al servidor y quedan en la bitácora de la orden. */
enum class MotivoSinUbicacion(val clave: String) {
    /** El técnico no dio (o quitó) el permiso. */
    DENEGADA("denegada"),

    /** Hay permiso, pero el GPS está apagado o no respondió a tiempo. */
    NO_DISPONIBLE("no_disponible"),
}

sealed interface LecturaUbicacion {
    data class Obtenida(val ubicacion: Ubicacion) : LecturaUbicacion

    data class Sin(val motivo: MotivoSinUbicacion) : LecturaUbicacion
}

/** Quien sabe dónde está el teléfono. En la app es el GPS; en las pruebas, un doble. */
fun interface ProveedorUbicacion {
    suspend fun actual(): LecturaUbicacion
}

object Geo {
    /** A más de esta distancia del sitio, la llegada o el término quedan «fuera de rango». */
    const val RANGO_M = 200

    private const val RADIO_TIERRA_M = 6_371_000.0

    /** Distancia en metros entre dos puntos (haversine); la misma fórmula que usa la base de datos. */
    fun distanciaMetros(lat1: Double, lon1: Double, lat2: Double, lon2: Double): Int {
        val f1 = Math.toRadians(lat1)
        val f2 = Math.toRadians(lat2)
        val df = Math.toRadians(lat2 - lat1)
        val dl = Math.toRadians(lon2 - lon1)
        val a = sin(df / 2) * sin(df / 2) + cos(f1) * cos(f2) * sin(dl / 2) * sin(dl / 2)
        return (2 * RADIO_TIERRA_M * asin(min(1.0, sqrt(a)))).roundToInt()
    }

    /** Metros entre [u] y el sitio, o `null` si el sitio no tiene coordenadas. */
    fun distanciaAlSitio(u: Ubicacion, sitio: Sitio): Int? {
        val lat = sitio.latitud ?: return null
        val lon = sitio.longitud ?: return null
        return distanciaMetros(u.latitud, u.longitud, lat, lon)
    }

    fun fueraDeRango(distanciaM: Int) = distanciaM > RANGO_M
}
