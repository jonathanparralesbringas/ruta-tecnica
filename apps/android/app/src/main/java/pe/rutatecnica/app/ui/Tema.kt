package pe.rutatecnica.app.ui

import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.Typography
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

private fun c(valor: Long) = Color(valor)

private val Colores = lightColorScheme(
    primary = c(Paleta.PRIMARIO),
    onPrimary = c(Paleta.SOBRE_PRIMARIO),
    primaryContainer = c(Paleta.PRIMARIO_SUAVE),
    onPrimaryContainer = c(Paleta.PRIMARIO_TINTA),
    secondary = c(Paleta.TINTA),
    onSecondary = c(Paleta.SOBRE_PRIMARIO),
    background = c(Paleta.FONDO),
    onBackground = c(Paleta.TINTA),
    surface = c(Paleta.SUPERFICIE),
    onSurface = c(Paleta.TINTA),
    surfaceVariant = c(Paleta.SUPERFICIE_SUAVE),
    onSurfaceVariant = c(Paleta.TINTA_SUAVE),
    // Fondo de los cuadros de diálogo: sin esto Material usa su lila de fábrica.
    surfaceContainerHigh = c(Paleta.SUPERFICIE),
    outline = c(Paleta.LINEA),
    outlineVariant = c(Paleta.LINEA),
    error = c(Paleta.PELIGRO_TINTA),
    onError = c(Paleta.SOBRE_PRIMARIO),
    errorContainer = c(Paleta.PELIGRO_SUAVE),
    onErrorContainer = c(Paleta.PELIGRO_TINTA),
)

private val Formas = Shapes(
    small = RoundedCornerShape(10.dp),
    medium = RoundedCornerShape(14.dp),
    large = RoundedCornerShape(20.dp),
)

private val Letras = Typography(
    headlineMedium = TextStyle(fontSize = 26.sp, lineHeight = 32.sp, fontWeight = FontWeight.Bold),
    titleMedium = TextStyle(fontSize = 17.sp, lineHeight = 24.sp, fontWeight = FontWeight.SemiBold),
    bodyLarge = TextStyle(fontSize = 16.sp, lineHeight = 24.sp),
    bodyMedium = TextStyle(fontSize = 14.sp, lineHeight = 20.sp),
    labelLarge = TextStyle(fontSize = 16.sp, lineHeight = 20.sp, fontWeight = FontWeight.Bold),
    labelMedium = TextStyle(fontSize = 13.sp, lineHeight = 16.sp, fontWeight = FontWeight.SemiBold),
)

@Composable
fun TemaRutaTecnica(contenido: @Composable () -> Unit) {
    MaterialTheme(colorScheme = Colores, shapes = Formas, typography = Letras, content = contenido)
}

/** Espaciado en múltiplos de 4 dp, igual que `--rt-1…6` en la web. */
object Espacio {
    val e1 = 4.dp
    val e2 = 8.dp
    val e3 = 12.dp
    val e4 = 16.dp
    val e5 = 24.dp
    val e6 = 32.dp

    /** Alto mínimo de cualquier área táctil (48 dp en Android). */
    val tactil = 48.dp
}
