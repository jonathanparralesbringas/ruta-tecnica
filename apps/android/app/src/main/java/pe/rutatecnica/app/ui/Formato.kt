package pe.rutatecnica.app.ui

import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale

/** Textos de fecha y hora en español para la agenda. */
object Formato {
    private val ES = Locale.forLanguageTag("es-PE")
    private val HORA = DateTimeFormatter.ofPattern("HH:mm", ES)
    private val DIA = DateTimeFormatter.ofPattern("EEEE d 'de' MMMM", ES)
    private val DIA_CORTO = DateTimeFormatter.ofPattern("EEE d MMM", ES)

    fun hora(instante: Instant, zona: ZoneId): String = HORA.format(instante.atZone(zona))

    /** «Hoy», «Mañana», «Ayer» o el día escrito («lunes 4 de enero»). */
    fun dia(dia: LocalDate, hoy: LocalDate): String = when (dia) {
        hoy -> "Hoy"
        hoy.plusDays(1) -> "Mañana"
        hoy.minusDays(1) -> "Ayer"
        else -> DIA.format(dia).replaceFirstChar { it.uppercase(ES) }
    }

    fun diaLargo(dia: LocalDate): String = DIA.format(dia).replaceFirstChar { it.uppercase(ES) }

    fun diaCorto(dia: LocalDate): String = DIA_CORTO.format(dia)

    fun fechaYHora(instante: Instant, zona: ZoneId): String =
        "${diaCorto(instante.atZone(zona).toLocalDate())} · ${hora(instante, zona)}"
}
