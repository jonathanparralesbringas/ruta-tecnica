package pe.rutatecnica.app.ordenes

import pe.rutatecnica.app.datos.EstadoOrden
import pe.rutatecnica.app.datos.PasoOrden
import pe.rutatecnica.app.datos.ResultadoPaso

/** El botón grande de la orden: a qué estado pasa y cómo se lee. */
data class AccionEstado(val destino: EstadoOrden, val texto: String)

object Ejecucion {
    const val MAX_FOTOS = 10
    const val MAX_NOTAS = 4000
    const val MIN_INCIDENTE = 3
    const val MAX_INCIDENTE = 500
    const val MAX_COMENTARIO = 1000
    const val MAX_MOTIVO = 500

    /** El siguiente paso del técnico, sin saltos: salir, llegar e iniciar, terminar. `null` si ya no hay. */
    fun siguienteAccion(estado: EstadoOrden): AccionEstado? = when (estado) {
        EstadoOrden.ASIGNADA -> AccionEstado(EstadoOrden.EN_CAMINO, "Salí hacia el sitio")
        EstadoOrden.EN_CAMINO -> AccionEstado(EstadoOrden.EN_EJECUCION, "Llegué e inicio el trabajo")
        EstadoOrden.EN_EJECUCION -> AccionEstado(EstadoOrden.COMPLETADA, "Terminé el trabajo")
        else -> null
    }

    /** Los pasos, notas, materiales y fotos solo se tocan con el trabajo en curso (lo mismo exige la base de datos). */
    fun puedeRegistrar(estado: EstadoOrden): Boolean = estado == EstadoOrden.EN_EJECUCION

    fun pendientesObligatorios(pasos: List<PasoOrden>): List<PasoOrden> =
        pasos.filter { it.obligatorio && it.resultado == ResultadoPaso.PENDIENTE }

    /** Acepta «2», «2.5» y «2,5». `null` si no es un número entre 0 (sin incluir) y 99 999. */
    fun leerCantidad(texto: String): Double? {
        val n = texto.trim().replace(',', '.').toDoubleOrNull() ?: return null
        return n.takeIf { it > 0 && it <= 99_999 && it.isFinite() }
    }
}
