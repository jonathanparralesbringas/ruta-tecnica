package pe.rutatecnica.app.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.error
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/** Marca: un camino con un punto de destino (la misma del panel). */
@Composable
fun Logo(modifier: Modifier = Modifier, conNombre: Boolean = true) {
    Row(modifier, verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Espacio.e2)) {
        Canvas(Modifier.size(32.dp).semantics { contentDescription = "" }) {
            val k = size.width / 32f
            drawRoundRect(
                color = Color(Paleta.TINTA),
                size = Size(size.width, size.height),
                cornerRadius = androidx.compose.ui.geometry.CornerRadius(9f * k, 9f * k),
            )
            val camino = Path().apply {
                moveTo(9f * k, 23f * k)
                cubicTo(9f * k, 18f * k, 14f * k, 19f * k, 16f * k, 16f * k)
                cubicTo(18f * k, 13f * k, 14f * k, 10f * k, 18f * k, 8f * k)
            }
            drawPath(camino, Color.White, style = Stroke(width = 2.4f * k, cap = StrokeCap.Round))
            drawCircle(Color(Paleta.PRIMARIO_VIVO), radius = 3.2f * k, center = Offset(22.5f * k, 8.5f * k))
        }
        if (conNombre) {
            Text("Ruta Técnica", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.onBackground)
        }
    }
}

@Composable
fun BotonPrimario(texto: String, onClick: () -> Unit, modifier: Modifier = Modifier, cargando: Boolean = false, habilitado: Boolean = true, textoCargando: String = "Entrando…") {
    Button(
        onClick = onClick,
        enabled = habilitado && !cargando,
        modifier = modifier.fillMaxWidth().heightIn(min = 52.dp),
        shape = MaterialTheme.shapes.medium,
        colors = ButtonDefaults.buttonColors(
            containerColor = Color(Paleta.PRIMARIO),
            contentColor = Color(Paleta.SOBRE_PRIMARIO),
            disabledContainerColor = Color(Paleta.PRIMARIO).copy(alpha = 0.55f),
            disabledContentColor = Color(Paleta.SOBRE_PRIMARIO),
        ),
    ) {
        if (cargando) {
            CircularProgressIndicator(Modifier.size(20.dp), strokeWidth = 2.5.dp, color = Color(Paleta.SOBRE_PRIMARIO))
            Text("  $textoCargando", style = MaterialTheme.typography.labelLarge)
        } else {
            Text(texto, style = MaterialTheme.typography.labelLarge)
        }
    }
}

@Composable
fun BotonSecundario(texto: String, onClick: () -> Unit, modifier: Modifier = Modifier, habilitado: Boolean = true) {
    OutlinedButton(
        onClick = onClick,
        enabled = habilitado,
        modifier = modifier.fillMaxWidth().heightIn(min = 52.dp),
        shape = MaterialTheme.shapes.medium,
        border = BorderStroke(1.5.dp, Color(Paleta.LINEA)),
        colors = ButtonDefaults.outlinedButtonColors(containerColor = Color(Paleta.SUPERFICIE), contentColor = Color(Paleta.TINTA)),
    ) {
        Text(texto, style = MaterialTheme.typography.labelLarge)
    }
}

/** Botón de texto: acción secundaria discreta (por ejemplo, mostrar la contraseña). */
@Composable
fun BotonSuave(texto: String, onClick: () -> Unit, descripcion: String = texto) {
    TextButton(
        onClick = onClick,
        modifier = Modifier.heightIn(min = Espacio.tactil).semantics { contentDescription = descripcion },
        contentPadding = PaddingValues(horizontal = Espacio.e3),
        colors = ButtonDefaults.textButtonColors(contentColor = Color(Paleta.PRIMARIO_TINTA)),
    ) {
        Text(texto, style = MaterialTheme.typography.labelMedium)
    }
}

@Composable
fun Campo(
    valor: String,
    alCambiar: (String) -> Unit,
    etiqueta: String,
    modifier: Modifier = Modifier,
    error: String? = null,
    teclado: KeyboardType = KeyboardType.Text,
    accion: ImeAction = ImeAction.Next,
    alAccion: () -> Unit = {},
    transformacion: VisualTransformation = VisualTransformation.None,
    lineas: Int = 1,
    final: @Composable (() -> Unit)? = null,
) {
    Column(modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(Espacio.e1)) {
        OutlinedTextField(
            value = valor,
            onValueChange = alCambiar,
            label = { Text(etiqueta) },
            singleLine = lineas == 1,
            minLines = lineas,
            isError = error != null,
            visualTransformation = transformacion,
            trailingIcon = final,
            keyboardOptions = KeyboardOptions(keyboardType = teclado, imeAction = accion),
            keyboardActions = KeyboardActions(onNext = { alAccion() }, onDone = { alAccion() }),
            shape = MaterialTheme.shapes.medium,
            colors = OutlinedTextFieldDefaults.colors(
                focusedContainerColor = Color(Paleta.SUPERFICIE),
                unfocusedContainerColor = Color(Paleta.SUPERFICIE),
                focusedBorderColor = Color(Paleta.PRIMARIO),
                unfocusedBorderColor = Color(Paleta.LINEA),
                focusedLabelColor = Color(Paleta.PRIMARIO_TINTA),
                unfocusedLabelColor = Color(Paleta.TINTA_SUAVE),
                cursorColor = Color(Paleta.PRIMARIO),
                errorBorderColor = Color(Paleta.PELIGRO),
                errorLabelColor = Color(Paleta.PELIGRO_TINTA),
                errorContainerColor = Color(Paleta.SUPERFICIE),
            ),
            modifier = Modifier.fillMaxWidth().heightIn(min = 56.dp).then(
                if (error != null) Modifier.semantics { error(error) } else Modifier,
            ),
        )
        if (error != null) {
            Text(error, color = Color(Paleta.PELIGRO_TINTA), style = MaterialTheme.typography.bodyMedium, modifier = Modifier.padding(horizontal = Espacio.e1))
        }
    }
}

@Composable
fun Tarjeta(modifier: Modifier = Modifier, contenido: @Composable () -> Unit) {
    Column(
        modifier
            .fillMaxWidth()
            .background(Color(Paleta.SUPERFICIE), MaterialTheme.shapes.large)
            .border(1.dp, Color(Paleta.LINEA), MaterialTheme.shapes.large)
            .padding(Espacio.e5),
    ) { contenido() }
}

enum class Tono { NEUTRO, PRIMARIO, EXITO, PELIGRO }

/** Etiqueta de estado: texto sobre fondo suave, con contraste AA. */
@Composable
fun Etiqueta(texto: String, tono: Tono = Tono.PRIMARIO) {
    val (fondo, tinta) = when (tono) {
        Tono.NEUTRO -> Paleta.SUPERFICIE_SUAVE to Paleta.TINTA_SUAVE
        Tono.PRIMARIO -> Paleta.PRIMARIO_SUAVE to Paleta.PRIMARIO_TINTA
        Tono.EXITO -> Paleta.EXITO_SUAVE to Paleta.EXITO_TINTA
        Tono.PELIGRO -> Paleta.PELIGRO_SUAVE to Paleta.PELIGRO_TINTA
    }
    Text(
        texto,
        color = Color(tinta),
        style = MaterialTheme.typography.labelMedium,
        modifier = Modifier
            .background(Color(fondo), RoundedCornerShape(50))
            .padding(horizontal = Espacio.e3, vertical = Espacio.e1 + 1.dp),
    )
}

/** Opción de una elección corta (Hecho / No aplica…, antes / durante / después). Mínimo 48 dp de alto. */
@Composable
fun Opcion(texto: String, seleccionada: Boolean, onClick: () -> Unit, modifier: Modifier = Modifier, habilitada: Boolean = true) {
    val fondo = if (seleccionada) Paleta.PRIMARIO else Paleta.SUPERFICIE
    val tinta = if (seleccionada) Paleta.SOBRE_PRIMARIO else Paleta.TINTA
    Box(
        modifier
            .heightIn(min = Espacio.tactil)
            .background(Color(fondo), RoundedCornerShape(50))
            .border(1.5.dp, Color(if (seleccionada) Paleta.PRIMARIO else Paleta.LINEA), RoundedCornerShape(50))
            .clickable(enabled = habilitada, role = Role.RadioButton, onClick = onClick)
            .semantics { selected = seleccionada }
            .padding(horizontal = Espacio.e4),
        contentAlignment = Alignment.Center,
    ) {
        Text(texto, color = Color(tinta).copy(alpha = if (habilitada) 1f else 0.5f), style = MaterialTheme.typography.labelLarge)
    }
}
