package pe.rutatecnica.app.ordenes

import java.net.URLEncoder
import pe.rutatecnica.app.datos.Sitio

/**
 * Direcciones (URI) para abrir otras apps. Aquí no hay nada de Android: solo se arman los textos,
 * y la pantalla los lanza con un Intent. Así se prueban sin teléfono.
 */
object Contacto {
    /** Deja dígitos (y un «+» inicial). `null` si no parece un teléfono. */
    fun telefonoLimpio(texto: String?): String? {
        val t = texto?.trim().orEmpty()
        val digitos = t.filter { it.isDigit() }
        if (digitos.length < 6) return null
        return if (t.startsWith("+")) "+$digitos" else digitos
    }

    /** Abre el marcador con el número escrito; no llama solo y no pide permisos. */
    fun uriLlamada(telefono: String?): String? = telefonoLimpio(telefono)?.let { "tel:$it" }

    private fun coordenadasValidas(s: Sitio): Boolean {
        val lat = s.latitud
        val lon = s.longitud
        return lat != null && lon != null && lat in -90.0..90.0 && lon in -180.0..180.0
    }

    private fun codificar(t: String) = URLEncoder.encode(t, "UTF-8").replace("+", "%20")

    /** `true` si se puede ir al sitio: con coordenadas o, si no, con la dirección escrita. */
    fun puedeIr(s: Sitio): Boolean = coordenadasValidas(s) || !s.direccion.isNullOrBlank()

    /** Para cualquier app de mapas que entienda `geo:` (Google Maps, Waze, etc.). */
    fun uriMapa(s: Sitio): String? = when {
        coordenadasValidas(s) -> "geo:${s.latitud},${s.longitud}?q=${s.latitud},${s.longitud}(${codificar(s.nombre)})"
        !s.direccion.isNullOrBlank() -> "geo:0,0?q=${codificar(s.direccion.trim())}"
        else -> null
    }

    /** Respaldo si ninguna app de mapas responde: el mapa en el navegador. */
    fun uriMapaWeb(s: Sitio): String? {
        val destino = when {
            coordenadasValidas(s) -> "${s.latitud},${s.longitud}"
            !s.direccion.isNullOrBlank() -> codificar(s.direccion.trim())
            else -> return null
        }
        return "https://www.google.com/maps/dir/?api=1&destination=$destino"
    }
}
