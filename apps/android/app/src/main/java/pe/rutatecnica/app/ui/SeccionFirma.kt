package pe.rutatecnica.app.ui

import android.graphics.BitmapFactory
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import pe.rutatecnica.app.datos.OrdenAgenda
import pe.rutatecnica.app.ordenes.FirmaPng

/** Firma del cliente en la pantalla; o, si no puede firmar, el motivo. Sin una de las dos, la orden no se completa. */
@Composable
fun TarjetaFirma(orden: OrdenAgenda, estado: EstadoDetalle, activa: Boolean, modelo: ModeloDetalle) {
    val firma = estado.firma
    val pendiente = estado.firmaPendiente
    if (firma == null && pendiente == null && !activa && estado.motivoSinFirmaGuardado.isBlank()) return
    Tarjeta {
        Text("Firma del cliente", style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.onSurface)
        Spacer(Modifier.height(Espacio.e2))
        when {
            firma != null -> {
                Text("Firmó ${firma.firmante}", style = MaterialTheme.typography.bodyLarge, color = MaterialTheme.colorScheme.onSurface)
                Spacer(Modifier.height(Espacio.e2))
                val imagen by produceState<androidx.compose.ui.graphics.ImageBitmap?>(null, firma.ruta) {
                    value = modelo.bytesFoto(firma.ruta)?.let { BitmapFactory.decodeByteArray(it, 0, it.size)?.asImageBitmap() }
                }
                imagen?.let {
                    Image(
                        it,
                        contentDescription = "Firma de ${firma.firmante}",
                        contentScale = ContentScale.Fit,
                        modifier = Modifier.fillMaxWidth().height(140.dp).background(Color.White, MaterialTheme.shapes.small).border(1.dp, Color(Paleta.LINEA), MaterialTheme.shapes.small),
                    )
                }
            }
            pendiente != null -> {
                Text("Firmó ${pendiente.firmante} · por subir", style = MaterialTheme.typography.bodyLarge, color = MaterialTheme.colorScheme.onSurface)
                Spacer(Modifier.height(Espacio.e2))
                val imagen by produceState<androidx.compose.ui.graphics.ImageBitmap?>(null, pendiente.archivo) {
                    value = modelo.bytesPendiente(pendiente.archivo)?.let { BitmapFactory.decodeByteArray(it, 0, it.size)?.asImageBitmap() }
                }
                imagen?.let {
                    Image(it, contentDescription = "Firma de ${pendiente.firmante}, por subir", contentScale = ContentScale.Fit,
                        modifier = Modifier.fillMaxWidth().height(140.dp).background(Color.White, MaterialTheme.shapes.small).border(1.dp, Color(Paleta.LINEA), MaterialTheme.shapes.small))
                }
                Text("Se sube sola cuando haya internet.", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            activa -> FormularioFirma(estado, modelo)
            else -> Text("Sin firma. Motivo: ${estado.motivoSinFirmaGuardado}", style = MaterialTheme.typography.bodyLarge, color = MaterialTheme.colorScheme.onSurface)
        }
        if (firma == null && pendiente == null && activa) MotivoSinFirma(estado, modelo)
    }
}

@Composable
private fun FormularioFirma(estado: EstadoDetalle, modelo: ModeloDetalle) {
    val trazos = remember { mutableStateListOf<List<Offset>>() }
    var tamano by remember { mutableStateOf(androidx.compose.ui.unit.IntSize.Zero) }
    var nombre by rememberSaveable { mutableStateOf("") }

    Text("Pide al cliente que firme con el dedo dentro del recuadro.", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
    Spacer(Modifier.height(Espacio.e2))
    Canvas(
        Modifier
            .fillMaxWidth()
            .height(180.dp)
            .background(Color.White, MaterialTheme.shapes.small)
            .border(1.5.dp, Color(Paleta.TINTA_SUAVE), MaterialTheme.shapes.small)
            .clipToBounds()
            .onSizeChanged { tamano = it }
            .semantics { contentDescription = "Recuadro de firma" }
            .pointerInput(Unit) {
                detectDragGestures(
                    onDragStart = { p -> trazos.add(listOf(p)) },
                    onDrag = { cambio, _ ->
                        cambio.consume()
                        if (trazos.isNotEmpty()) trazos[trazos.lastIndex] = trazos.last() + cambio.position
                    },
                )
            },
    ) {
        trazos.forEach { t ->
            if (t.size >= 2) {
                val camino = Path().apply {
                    moveTo(t[0].x, t[0].y)
                    for (i in 1 until t.size) lineTo(t[i].x, t[i].y)
                }
                drawPath(camino, Color(Paleta.TINTA), style = Stroke(width = 4.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round))
            }
        }
    }
    if (trazos.isEmpty()) {
        Text("Todavía sin firma", style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(top = Espacio.e1))
    }
    Spacer(Modifier.height(Espacio.e2))
    Campo(valor = nombre, alCambiar = { nombre = it }, etiqueta = "Nombre de quien firma")
    Spacer(Modifier.height(Espacio.e3))
    Row(horizontalArrangement = Arrangement.spacedBy(Espacio.e2)) {
        BotonSecundario("Borrar y repetir", onClick = { trazos.clear() }, habilitado = trazos.isNotEmpty() && !estado.guardandoFirma, modifier = Modifier.weight(1f))
        BotonPrimario(
            "Guardar firma",
            onClick = {
                val png = FirmaPng.generar(trazos.map { t -> t.map { it.x to it.y } }, tamano.width, tamano.height)
                modelo.guardarFirma(nombre, png)
            },
            cargando = estado.guardandoFirma,
            textoCargando = "Subiendo…",
            modifier = Modifier.weight(1f),
        )
    }
}

@Composable
private fun MotivoSinFirma(estado: EstadoDetalle, modelo: ModeloDetalle) {
    Spacer(Modifier.height(Espacio.e4))
    Text("¿El cliente no puede o no quiere firmar?", style = MaterialTheme.typography.bodyLarge, color = MaterialTheme.colorScheme.onSurface)
    Text("Anota el motivo y podrás completar la orden sin firma.", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
    Spacer(Modifier.height(Espacio.e2))
    Campo(valor = estado.motivoSinFirma, alCambiar = modelo::editarMotivoSinFirma, etiqueta = "Motivo para completar sin firma", lineas = 2)
    Spacer(Modifier.height(Espacio.e2))
    BotonSecundario(if (estado.motivoSinGuardar) "Guardar motivo" else "Motivo guardado", onClick = modelo::guardarMotivoSinFirma, habilitado = estado.motivoSinGuardar && !estado.ocupado)
}
