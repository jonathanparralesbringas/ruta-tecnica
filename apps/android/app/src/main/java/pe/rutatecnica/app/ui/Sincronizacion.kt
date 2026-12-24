package pe.rutatecnica.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import pe.rutatecnica.app.ordenes.EstadoPendiente
import pe.rutatecnica.app.ordenes.Pendiente
import pe.rutatecnica.app.ordenes.ResumenCola

/** El texto del indicador: En línea, Sin conexión o Sincronizando, más cuántos cambios faltan por enviar. */
object TextoSincronizacion {
    fun estado(r: ResumenCola): String = when {
        r.sincronizando -> "Sincronizando"
        r.sinConexion -> "Sin conexión"
        else -> "En línea"
    }

    fun pendientes(r: ResumenCola): String = when {
        r.pendientes == 0 -> "todo enviado"
        r.pendientes == 1 -> "1 por enviar"
        else -> "${r.pendientes} por enviar"
    }

    fun completo(r: ResumenCola): String = "${estado(r)} · ${pendientes(r)}" + if (r.fallidas > 0) " · ${r.fallidas} con problema" else ""
}

/** Indicador discreto de conexión y de cambios pendientes; al tocarlo se ve el detalle. */
@Composable
fun IndicadorSincronizacion(resumen: ResumenCola, alTocar: () -> Unit, modifier: Modifier = Modifier) {
    val (fondo, tinta, punto) = when {
        resumen.fallidas > 0 -> Triple(Paleta.PELIGRO_SUAVE, Paleta.PELIGRO_TINTA, Paleta.PELIGRO)
        resumen.sinConexion -> Triple(Paleta.PRIMARIO_SUAVE, Paleta.PRIMARIO_TINTA, Paleta.PRIMARIO)
        else -> Triple(Paleta.EXITO_SUAVE, Paleta.EXITO_TINTA, Paleta.EXITO)
    }
    val texto = TextoSincronizacion.completo(resumen)
    Row(
        modifier
            .background(Color(fondo), CircleShape)
            .clickable(role = Role.Button, onClick = alTocar)
            .semantics(mergeDescendants = true) { contentDescription = "$texto. Toca para ver el detalle" }
            .padding(horizontal = 12.dp, vertical = 6.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Spacer(Modifier.size(8.dp).background(Color(punto), CircleShape))
        Text(texto, style = MaterialTheme.typography.labelMedium, color = Color(tinta))
    }
}

/** La lista de cambios por enviar, con «Enviar ahora» y, para los que el servidor rechazó, «Reintentar» y «Descartar». */
@Composable
fun PanelSincronizacion(
    resumen: ResumenCola,
    cargarPendientes: suspend () -> List<Pendiente>,
    alEnviarAhora: () -> Unit,
    alReintentar: (Pendiente) -> Unit,
    alDescartar: (Pendiente) -> Unit,
    alCerrar: () -> Unit,
) {
    var lista by remember { mutableStateOf<List<Pendiente>>(emptyList()) }
    LaunchedEffect(resumen.pendientes, resumen.fallidas) { lista = cargarPendientes() }
    AlertDialog(
        onDismissRequest = alCerrar,
        title = { Text(TextoSincronizacion.estado(resumen) + " · " + TextoSincronizacion.pendientes(resumen)) },
        text = {
            Column(Modifier.heightIn(max = 380.dp).verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                if (lista.isEmpty()) {
                    Text(
                        if (resumen.sinConexion) "No hay nada por enviar. Lo que hagas sin internet se guardará aquí y se enviará solo."
                        else "Todo lo que hiciste ya está en el servidor.",
                        style = MaterialTheme.typography.bodyMedium,
                    )
                }
                lista.forEach { p ->
                    Column(Modifier.fillMaxWidth()) {
                        Text(p.operacion.descripcion, style = MaterialTheme.typography.bodyLarge, fontWeightBold = true)
                        if (p.estado == EstadoPendiente.FALLIDA) {
                            Text(p.error ?: "El servidor no lo aceptó.", style = MaterialTheme.typography.bodyMedium, color = Color(Paleta.PELIGRO_TINTA))
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                TextButton(onClick = { alReintentar(p) }) { Text("Reintentar") }
                                TextButton(onClick = { alDescartar(p) }) { Text("Descartar") }
                            }
                        } else {
                            Text(
                                if (p.intentos > 0) "Esperando para reintentar (intento ${p.intentos})" else "Esperando para enviarse",
                                style = MaterialTheme.typography.bodyMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                    }
                }
            }
        },
        confirmButton = { TextButton(onClick = { alEnviarAhora() }, enabled = !resumen.sincronizando) { Text("Enviar ahora") } },
        dismissButton = { TextButton(onClick = alCerrar) { Text("Cerrar") } },
    )
}

@Composable
private fun Text(texto: String, style: androidx.compose.ui.text.TextStyle, fontWeightBold: Boolean, color: Color = Color.Unspecified) =
    Text(texto, style = style, color = color, fontWeight = if (fontWeightBold) androidx.compose.ui.text.font.FontWeight.Bold else null)
