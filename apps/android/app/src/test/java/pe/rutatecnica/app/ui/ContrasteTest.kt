package pe.rutatecnica.app.ui

import kotlin.math.pow
import org.junit.Assert.assertTrue
import org.junit.Test

/** Igual que `tokens.test.ts` del panel: todo par de texto/fondo debe llegar a contraste AA (4.5:1). */
class ContrasteTest {
    private fun luminancia(argb: Long): Double {
        fun canal(c: Long): Double {
            val v = c / 255.0
            return if (v <= 0.03928) v / 12.92 else ((v + 0.055) / 1.055).pow(2.4)
        }
        return 0.2126 * canal((argb shr 16) and 0xFF) + 0.7152 * canal((argb shr 8) and 0xFF) + 0.0722 * canal(argb and 0xFF)
    }

    private fun contraste(a: Long, b: Long): Double {
        val (x, y) = luminancia(a) to luminancia(b)
        return (maxOf(x, y) + 0.05) / (minOf(x, y) + 0.05)
    }

    @Test fun `todos los pares de texto cumplen AA`() {
        val pares = mapOf(
            "tinta sobre fondo" to (Paleta.TINTA to Paleta.FONDO),
            "tinta sobre superficie" to (Paleta.TINTA to Paleta.SUPERFICIE),
            "tinta suave sobre fondo" to (Paleta.TINTA_SUAVE to Paleta.FONDO),
            "tinta suave sobre superficie" to (Paleta.TINTA_SUAVE to Paleta.SUPERFICIE),
            "blanco sobre primario" to (Paleta.SOBRE_PRIMARIO to Paleta.PRIMARIO),
            "blanco sobre primario hover" to (Paleta.SOBRE_PRIMARIO to Paleta.PRIMARIO_HOVER),
            "primario tinta sobre primario suave" to (Paleta.PRIMARIO_TINTA to Paleta.PRIMARIO_SUAVE),
            "primario tinta sobre fondo (botón suave)" to (Paleta.PRIMARIO_TINTA to Paleta.SUPERFICIE),
            "tinta suave sobre superficie suave (etiqueta neutra)" to (Paleta.TINTA_SUAVE to Paleta.SUPERFICIE_SUAVE),
            "exito tinta sobre exito suave" to (Paleta.EXITO_TINTA to Paleta.EXITO_SUAVE),
            "peligro tinta sobre peligro suave" to (Paleta.PELIGRO_TINTA to Paleta.PELIGRO_SUAVE),
            "peligro tinta sobre fondo (mensaje de error)" to (Paleta.PELIGRO_TINTA to Paleta.FONDO),
            "peligro tinta sobre superficie" to (Paleta.PELIGRO_TINTA to Paleta.SUPERFICIE),
        )
        val fallos = pares.filter { (_, p) -> contraste(p.first, p.second) < 4.5 }
            .map { (n, p) -> "$n = %.2f".format(contraste(p.first, p.second)) }
        assertTrue("Pares bajo 4.5:1: $fallos", fallos.isEmpty())
    }

    @Test fun `el naranja vivo no se usa para texto porque no llega a AA con blanco`() {
        assertTrue(contraste(Paleta.SOBRE_PRIMARIO, Paleta.PRIMARIO_VIVO) < 4.5)
    }
}
