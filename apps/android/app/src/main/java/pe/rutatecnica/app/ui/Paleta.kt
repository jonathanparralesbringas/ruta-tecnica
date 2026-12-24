package pe.rutatecnica.app.ui

/**
 * Colores de Ruta Técnica (los mismos tokens del panel web, `packages/ui/src/tokens.css`).
 * Se guardan como enteros ARGB, sin depender de Compose, para poder comprobar el contraste en pruebas.
 * Naranja quemado como único acento; verde solo para "correcto"; rojo solo para problemas.
 */
object Paleta {
    const val FONDO = 0xFFFDF0E3L
    const val SUPERFICIE = 0xFFFFFFFFL
    const val SUPERFICIE_SUAVE = 0xFFFBE8D3L
    const val LINEA = 0xFFEADCCBL

    const val TINTA = 0xFF24211EL
    const val TINTA_SUAVE = 0xFF6B6258L

    const val PRIMARIO = 0xFFB35A12L
    const val PRIMARIO_HOVER = 0xFF9A4C0EL
    /** Solo adornos; nunca para texto (no llega a 4.5:1 con blanco). */
    const val PRIMARIO_VIVO = 0xFFD2761EL
    const val PRIMARIO_SUAVE = 0xFFFBE3C8L
    /** Texto sobre [PRIMARIO_SUAVE]. */
    const val PRIMARIO_TINTA = 0xFF8F4E10L
    const val SOBRE_PRIMARIO = 0xFFFFFFFFL

    const val EXITO = 0xFF2E7D46L
    const val EXITO_SUAVE = 0xFFDDEBDDL
    const val EXITO_TINTA = 0xFF2E6B3EL
    const val PELIGRO = 0xFFC93A2EL
    const val PELIGRO_SUAVE = 0xFFF6DAD6L
    const val PELIGRO_TINTA = 0xFFA32B22L
}
