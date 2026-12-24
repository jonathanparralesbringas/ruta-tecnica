package pe.rutatecnica.app

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.widget.Toast
import pe.rutatecnica.app.datos.Sitio
import pe.rutatecnica.app.ordenes.Contacto

/** Lo que la app pide al teléfono: abrir el marcador y abrir el mapa. */
class Acciones(private val contexto: Context) {
    fun llamar(telefono: String?) {
        val uri = Contacto.uriLlamada(telefono) ?: return aviso("Ese número no es válido.")
        // ACTION_DIAL solo abre el marcador con el número: el técnico confirma y no hace falta permiso.
        if (!lanzar(Intent(Intent.ACTION_DIAL, Uri.parse(uri)))) aviso("Este teléfono no puede hacer llamadas.")
    }

    /** Primero cualquier app de mapas (`geo:`); si no hay ninguna, el mapa en el navegador. */
    fun irAlSitio(sitio: Sitio) {
        val geo = Contacto.uriMapa(sitio) ?: return aviso("Esta orden no tiene ubicación ni dirección.")
        if (lanzar(Intent(Intent.ACTION_VIEW, Uri.parse(geo)))) return
        val web = Contacto.uriMapaWeb(sitio)
        if (web == null || !lanzar(Intent(Intent.ACTION_VIEW, Uri.parse(web)))) aviso("No hay ninguna app para abrir el mapa.")
    }

    private fun lanzar(intent: Intent): Boolean = try {
        contexto.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        true
    } catch (_: ActivityNotFoundException) {
        false
    }

    private fun aviso(texto: String) = Toast.makeText(contexto, texto, Toast.LENGTH_LONG).show()
}
