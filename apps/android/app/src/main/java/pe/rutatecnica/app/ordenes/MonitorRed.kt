package pe.rutatecnica.app.ordenes

import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities

/** Avisa cuando el teléfono gana o pierde internet (para el indicador y para enviar al volver la señal). */
class MonitorRed(contexto: Context, private val alCambiar: (enLinea: Boolean) -> Unit) {
    private val gestor = contexto.applicationContext.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager

    private fun hayInternet(): Boolean {
        val c = gestor.getNetworkCapabilities(gestor.activeNetwork ?: return false) ?: return false
        return c.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) && c.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)
    }

    fun iniciar() {
        alCambiar(hayInternet())
        runCatching {
            gestor.registerDefaultNetworkCallback(object : ConnectivityManager.NetworkCallback() {
                override fun onAvailable(network: Network) = alCambiar(true)
                override fun onLost(network: Network) = alCambiar(false)
                override fun onCapabilitiesChanged(network: Network, c: NetworkCapabilities) =
                    alCambiar(c.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED))
            })
        }
    }
}
