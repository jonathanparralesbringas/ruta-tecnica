package pe.rutatecnica.app.ordenes

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationManager
import androidx.core.content.ContextCompat
import androidx.core.location.LocationManagerCompat
import androidx.core.os.CancellationSignal
import java.util.concurrent.Executor
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withTimeoutOrNull
import kotlin.coroutines.resume

/** Lee la posición con el GPS del teléfono (sin Google Play Services). Pide una lectura nueva y, si no llega, usa una reciente. */
class ProveedorUbicacionAndroid(
    private val contexto: Context,
    private val esperaMs: Long = 15_000,
    private val edadMaximaMs: Long = 2 * 60_000,
) : ProveedorUbicacion {

    fun tienePermiso(): Boolean = permitido(Manifest.permission.ACCESS_FINE_LOCATION) || permitido(Manifest.permission.ACCESS_COARSE_LOCATION)

    private fun permitido(p: String) = ContextCompat.checkSelfPermission(contexto, p) == PackageManager.PERMISSION_GRANTED

    @android.annotation.SuppressLint("MissingPermission") // se comprueba arriba con tienePermiso()
    override suspend fun actual(): LecturaUbicacion {
        if (!tienePermiso()) return LecturaUbicacion.Sin(MotivoSinUbicacion.DENEGADA)
        val gestor = contexto.getSystemService(Context.LOCATION_SERVICE) as? LocationManager
            ?: return LecturaUbicacion.Sin(MotivoSinUbicacion.NO_DISPONIBLE)
        val proveedores = listOf(LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER)
            .filter { runCatching { gestor.isProviderEnabled(it) }.getOrDefault(false) }
        if (proveedores.isEmpty()) return LecturaUbicacion.Sin(MotivoSinUbicacion.NO_DISPONIBLE)

        val nueva = withTimeoutOrNull(esperaMs) { leerNueva(gestor, proveedores.first()) }
        val lectura = nueva ?: reciente(gestor, proveedores)
        return lectura?.let { LecturaUbicacion.Obtenida(Ubicacion(it.latitude, it.longitude, if (it.hasAccuracy()) it.accuracy else null)) }
            ?: LecturaUbicacion.Sin(MotivoSinUbicacion.NO_DISPONIBLE)
    }

    @android.annotation.SuppressLint("MissingPermission")
    private suspend fun leerNueva(gestor: LocationManager, proveedor: String): Location? =
        suspendCancellableCoroutine { k ->
            val cancelar = CancellationSignal()
            val ejecutor = Executor { it.run() }
            k.invokeOnCancellation { cancelar.cancel() }
            LocationManagerCompat.getCurrentLocation(gestor, proveedor, cancelar, ejecutor) { if (k.isActive) k.resume(it) }
        }

    @android.annotation.SuppressLint("MissingPermission")
    private fun reciente(gestor: LocationManager, proveedores: List<String>): Location? {
        val ahora = System.currentTimeMillis()
        return proveedores.mapNotNull { runCatching { gestor.getLastKnownLocation(it) }.getOrNull() }
            .filter { ahora - it.time <= edadMaximaMs }
            .maxByOrNull { it.time }
    }
}
