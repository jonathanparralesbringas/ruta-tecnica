package pe.rutatecnica.app.ui

import android.graphics.BitmapFactory
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import android.Manifest
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.TextButton
import androidx.core.content.ContextCompat
import pe.rutatecnica.app.datos.EstadoOrden
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.core.content.FileProvider
import java.io.File
import pe.rutatecnica.app.datos.EtiquetaFoto
import pe.rutatecnica.app.datos.Foto
import pe.rutatecnica.app.datos.Material
import pe.rutatecnica.app.datos.OrdenAgenda
import pe.rutatecnica.app.datos.PasoOrden
import pe.rutatecnica.app.datos.ResultadoPaso
import pe.rutatecnica.app.ordenes.Ejecucion

@Composable
private fun Titulo(texto: String) =
    Text(texto, style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.onSurface)

@Composable
private fun Nota(texto: String, peligro: Boolean = false) {
    val (fondo, tinta) = if (peligro) Paleta.PELIGRO_SUAVE to Paleta.PELIGRO_TINTA else Paleta.EXITO_SUAVE to Paleta.EXITO_TINTA
    Text(
        texto,
        color = Color(tinta),
        style = MaterialTheme.typography.bodyMedium,
        modifier = Modifier.fillMaxWidth().background(Color(fondo), MaterialTheme.shapes.small).padding(Espacio.e3),
    )
}

/** El botón grande que lleva la orden al siguiente estado, más los avisos de la última operación. */
@Composable
fun BotonDeAvance(
    orden: OrdenAgenda,
    estado: EstadoDetalle,
    alAvanzar: () -> Unit,
    alConfirmarRango: () -> Unit = {},
    alCancelarRango: () -> Unit = {},
) {
    val accion = Ejecucion.siguienteAccion(orden.estado)
    val contexto = LocalContext.current
    var explicando by rememberSaveable { mutableStateOf(false) }
    var yaPreguntado by rememberSaveable { mutableStateOf(false) }
    val permisos = rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) {
        // Con o sin permiso se sigue: sin él, la orden queda anotada «sin ubicación».
        alAvanzar()
    }
    estado.error?.let { Nota(it, peligro = true) }
    estado.aviso?.let { Nota(it) }
    if (accion != null) {
        val registraLugar = accion.destino == EstadoOrden.EN_EJECUCION || accion.destino == EstadoOrden.COMPLETADA
        BotonPrimario(
            accion.texto,
            onClick = {
                if (registraLugar && !tienePermisoUbicacion(contexto) && !yaPreguntado) explicando = true else alAvanzar()
            },
            cargando = estado.ocupado,
            textoCargando = if (registraLugar) "Buscando ubicación…" else "Guardando…",
        )
    }
    if (explicando) {
        AlertDialog(
            onDismissRequest = { explicando = false },
            title = { Text("Ubicación para verificar la visita") },
            text = {
                Text(
                    "Al llegar y al terminar necesitamos saber dónde estás para confirmar la visita al sitio. " +
                        "Solo se lee en ese momento; no te seguimos durante el día. " +
                        "Si prefieres no darla, puedes continuar igual: quedará anotado.",
                )
            },
            confirmButton = {
                TextButton(onClick = {
                    explicando = false
                    yaPreguntado = true
                    permisos.launch(arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION))
                }) { Text("Permitir ubicación") }
            },
            dismissButton = {
                TextButton(onClick = {
                    explicando = false
                    yaPreguntado = true
                    alAvanzar()
                }) { Text("Ahora no") }
            },
        )
    }
    estado.avisoRango?.let { aviso ->
        val aproximada = aviso.precisionM?.takeIf { it > 100f }?.let { " (la precisión del GPS es de unos ${it.toInt()} m)" }.orEmpty()
        AlertDialog(
            onDismissRequest = alCancelarRango,
            title = { Text("Parece que estás lejos del sitio") },
            text = {
                Text(
                    "Según el GPS estás a ${aviso.distanciaM} m del sitio$aproximada; el límite es ${pe.rutatecnica.app.ordenes.Geo.RANGO_M} m. " +
                        "Si de verdad estás en el sitio, continúa: quedará marcado como fuera de rango.",
                )
            },
            confirmButton = { TextButton(onClick = alConfirmarRango) { Text("Continuar de todos modos") } },
            dismissButton = { TextButton(onClick = alCancelarRango) { Text("Cancelar") } },
        )
    }
}

internal fun tienePermisoUbicacion(contexto: android.content.Context): Boolean =
    ContextCompat.checkSelfPermission(contexto, Manifest.permission.ACCESS_FINE_LOCATION) == android.content.pm.PackageManager.PERMISSION_GRANTED ||
        ContextCompat.checkSelfPermission(contexto, Manifest.permission.ACCESS_COARSE_LOCATION) == android.content.pm.PackageManager.PERMISSION_GRANTED

@Composable
fun SeccionesEjecucion(orden: OrdenAgenda, modelo: ModeloDetalle, estado: EstadoDetalle) {
    SeccionesDeCampo(orden, modelo, estado)
    Comentarios(estado, modelo)
    if (orden.estado == EstadoOrden.ASIGNADA || orden.estado == EstadoOrden.EN_CAMINO || orden.estado == EstadoOrden.EN_EJECUCION) {
        ReportarProblema(estado, modelo)
    }
}

/** Conversación con la coordinación sobre esta orden. Lo escrito sin internet sale marcado y se envía solo. */
@Composable
private fun Comentarios(estado: EstadoDetalle, modelo: ModeloDetalle) {
    var texto by rememberSaveable { mutableStateOf("") }
    Tarjeta {
        Titulo("Comentarios")
        Spacer(Modifier.height(Espacio.e2))
        if (estado.comentarios.isEmpty() && estado.comentariosPendientes.isEmpty()) {
            Text(
                if (estado.sinConexion) "Sin internet: los comentarios anteriores se ven al volver la conexión." else "Todavía no hay comentarios.",
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
        estado.comentarios.forEach { c ->
            Text("${c.autor ?: "Alguien"} · ${c.creadoEn.take(16).replace('T', ' ')}", style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
            Text(c.texto, style = MaterialTheme.typography.bodyLarge, color = MaterialTheme.colorScheme.onSurface)
            Spacer(Modifier.height(Espacio.e2))
        }
        estado.comentariosPendientes.forEach { c ->
            Text("Tú · por enviar", style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
            Text(c.texto, style = MaterialTheme.typography.bodyLarge, color = MaterialTheme.colorScheme.onSurface)
            Spacer(Modifier.height(Espacio.e2))
        }
        Spacer(Modifier.height(Espacio.e2))
        Campo(valor = texto, alCambiar = { texto = it.take(Ejecucion.MAX_COMENTARIO) }, etiqueta = "Escribe un comentario", lineas = 3)
        Spacer(Modifier.height(Espacio.e3))
        BotonSecundario("Enviar comentario", onClick = { modelo.comentar(texto) { texto = "" } }, habilitado = texto.isNotBlank() && !estado.ocupado)
    }
}

/** Para avisar al supervisor de algo que impide o complica el trabajo; queda en la orden y le llega un aviso. */
@Composable
private fun ReportarProblema(estado: EstadoDetalle, modelo: ModeloDetalle) {
    var abierto by rememberSaveable { mutableStateOf(false) }
    var texto by rememberSaveable { mutableStateOf("") }
    Tarjeta {
        Titulo("¿Hay un problema?")
        Spacer(Modifier.height(Espacio.e2))
        Text(
            "Si no puedes entrar, falta algo o hay un riesgo, avisa al supervisor. Funciona sin internet: se envía solo.",
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        Spacer(Modifier.height(Espacio.e3))
        BotonSecundario("Reportar un problema", onClick = { abierto = true }, habilitado = !estado.ocupado)
    }
    if (abierto) {
        AlertDialog(
            onDismissRequest = { abierto = false },
            title = { Text("Reportar un problema") },
            text = { Campo(valor = texto, alCambiar = { texto = it.take(Ejecucion.MAX_INCIDENTE) }, etiqueta = "Qué pasó", lineas = 4) },
            confirmButton = {
                TextButton(
                    onClick = { modelo.reportarIncidente(texto) { abierto = false; texto = "" } },
                    enabled = texto.trim().length >= Ejecucion.MIN_INCIDENTE && !estado.ocupado,
                ) { Text("Enviar aviso") }
            },
            dismissButton = { TextButton(onClick = { abierto = false }) { Text("Cancelar") } },
        )
    }
}

@Composable
private fun SeccionesDeCampo(orden: OrdenAgenda, modelo: ModeloDetalle, estado: EstadoDetalle) {
    val activa = Ejecucion.puedeRegistrar(orden.estado)
    if (!activa && estado.pasos.isEmpty() && estado.materiales.isEmpty() && estado.fotos.isEmpty() && orden.notasTecnico.isNullOrBlank() && estado.firma == null && estado.motivoSinFirmaGuardado.isBlank()) {
        if (orden.estado.ordinal in 1..2) {
            Text(
                "Los pasos, las notas, los materiales y las fotos se habilitan cuando inicies el trabajo.",
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
        return
    }
    if (estado.pasos.isNotEmpty()) Checklist(estado.pasos, activa, estado.ocupado, modelo)
    Fotos(estado.fotos, estado.fotosPendientes, activa, estado.subiendoFoto, modelo)
    Materiales(estado.materiales, activa, estado.ocupado, modelo)
    Notas(estado, activa, modelo)
    TarjetaFirma(orden, estado, activa, modelo)
}

@Composable
private fun Checklist(pasos: List<PasoOrden>, activa: Boolean, ocupado: Boolean, modelo: ModeloDetalle) {
    val resueltos = pasos.count { it.resultado != ResultadoPaso.PENDIENTE }
    Tarjeta {
        Titulo("Checklist")
        Text("$resueltos de ${pasos.size} resueltos", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
        Spacer(Modifier.height(Espacio.e3))
        Column(verticalArrangement = Arrangement.spacedBy(Espacio.e4)) {
            pasos.forEach { PasoFila(it, activa && !ocupado, modelo) }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun PasoFila(paso: PasoOrden, habilitado: Boolean, modelo: ModeloDetalle) {
    var escribiendo by rememberSaveable(paso.id) { mutableStateOf(false) }
    var obs by rememberSaveable(paso.id, paso.observacion) { mutableStateOf(paso.observacion.orEmpty()) }
    Column(verticalArrangement = Arrangement.spacedBy(Espacio.e2)) {
        Text(
            paso.descripcion + if (paso.obligatorio) "" else " (opcional)",
            style = MaterialTheme.typography.bodyLarge,
            color = MaterialTheme.colorScheme.onSurface,
            fontWeight = FontWeight.Bold,
        )
        FlowRow(horizontalArrangement = Arrangement.spacedBy(Espacio.e2), verticalArrangement = Arrangement.spacedBy(Espacio.e2)) {
            Opcion("Hecho", paso.resultado == ResultadoPaso.HECHO, { escribiendo = false; modelo.marcarPaso(paso, ResultadoPaso.HECHO) }, habilitada = habilitado)
            Opcion("No aplica", paso.resultado == ResultadoPaso.NO_APLICA, { escribiendo = false; modelo.marcarPaso(paso, ResultadoPaso.NO_APLICA) }, habilitada = habilitado)
            Opcion("Con observación", paso.resultado == ResultadoPaso.CON_OBSERVACION || escribiendo, { escribiendo = true }, habilitada = habilitado)
        }
        if (escribiendo || paso.resultado == ResultadoPaso.CON_OBSERVACION) {
            if (habilitado && escribiendo) {
                Campo(valor = obs, alCambiar = { obs = it }, etiqueta = "Observación", lineas = 2)
                BotonSecundario("Guardar observación", onClick = { modelo.marcarPaso(paso, ResultadoPaso.CON_OBSERVACION, obs); escribiendo = false })
            } else if (!paso.observacion.isNullOrBlank()) {
                Text(paso.observacion, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun Fotos(fotos: List<Foto>, pendientes: List<pe.rutatecnica.app.ordenes.FotoPendiente>, activa: Boolean, subiendo: Boolean, modelo: ModeloDetalle) {
    val contexto = LocalContext.current
    var etiqueta by rememberSaveable { mutableStateOf(EtiquetaFoto.ANTES) }
    var rutaTemporal by rememberSaveable { mutableStateOf<String?>(null) }

    val camara = rememberLauncherForActivityResult(ActivityResultContracts.TakePicture()) { tomada ->
        val archivo = rutaTemporal?.let(::File)
        rutaTemporal = null
        if (archivo != null && tomada) {
            modelo.agregarFoto(etiqueta) { archivo.readBytes().also { archivo.delete() } }
        } else archivo?.delete()
    }
    val galeria = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri: Uri? ->
        if (uri != null) modelo.agregarFoto(etiqueta) { contexto.contentResolver.openInputStream(uri)?.use { it.readBytes() } }
    }
    val total = fotos.size + pendientes.size
    val lleno = total >= Ejecucion.MAX_FOTOS

    Tarjeta {
        Titulo("Fotos")
        Text("$total de ${Ejecucion.MAX_FOTOS}" + if (pendientes.isNotEmpty()) " · ${pendientes.size} por subir" else "", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
        if (activa) {
            Spacer(Modifier.height(Espacio.e3))
            Text("Etiqueta de la próxima foto", style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
            Row(horizontalArrangement = Arrangement.spacedBy(Espacio.e2)) {
                EtiquetaFoto.entries.forEach { Opcion(it.nombre, etiqueta == it, { etiqueta = it }) }
            }
            Spacer(Modifier.height(Espacio.e3))
            BotonPrimario(
                "Tomar foto",
                onClick = {
                    val dir = File(contexto.cacheDir, "fotos").apply { mkdirs() }
                    val archivo = File.createTempFile("foto_", ".jpg", dir)
                    rutaTemporal = archivo.absolutePath
                    camara.launch(FileProvider.getUriForFile(contexto, "${contexto.packageName}.fotos", archivo))
                },
                habilitado = !lleno && !subiendo,
            )
            Spacer(Modifier.height(Espacio.e2))
            BotonSecundario("Elegir de la galería", onClick = { galeria.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) })
            if (lleno) Text("Llegaste al máximo de ${Ejecucion.MAX_FOTOS} fotos.", style = MaterialTheme.typography.bodyMedium, color = Color(Paleta.PELIGRO_TINTA))
        }
        if (subiendo) {
            Spacer(Modifier.height(Espacio.e3))
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Espacio.e2)) {
                CircularProgressIndicator(Modifier.size(20.dp), strokeWidth = 2.5.dp, color = Color(Paleta.PRIMARIO))
                Text("Subiendo foto…", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
        if (fotos.isNotEmpty() || pendientes.isNotEmpty()) {
            Spacer(Modifier.height(Espacio.e3))
            FlowRow(horizontalArrangement = Arrangement.spacedBy(Espacio.e3), verticalArrangement = Arrangement.spacedBy(Espacio.e3)) {
                fotos.forEach { Miniatura(it, modelo) }
                pendientes.forEach { MiniaturaPendiente(it, modelo) }
            }
        }
    }
}

@Composable
private fun MiniaturaPendiente(foto: pe.rutatecnica.app.ordenes.FotoPendiente, modelo: ModeloDetalle) {
    val imagen by produceState<androidx.compose.ui.graphics.ImageBitmap?>(null, foto.archivo) {
        value = modelo.bytesPendiente(foto.archivo)?.let { bytes ->
            val o = BitmapFactory.Options().apply { inSampleSize = 4 }
            BitmapFactory.decodeByteArray(bytes, 0, bytes.size, o)?.asImageBitmap()
        }
    }
    Column(Modifier.semantics(mergeDescendants = true) { contentDescription = "Foto ${foto.etiqueta.nombre.lowercase()}, por subir" }, horizontalAlignment = Alignment.CenterHorizontally) {
        Box(Modifier.size(96.dp).clip(MaterialTheme.shapes.small).background(Color(Paleta.SUPERFICIE_SUAVE)), contentAlignment = Alignment.Center) {
            imagen?.let { Image(it, contentDescription = null, contentScale = ContentScale.Crop, modifier = Modifier.fillMaxWidth().height(96.dp)) }
        }
        Text("${foto.etiqueta.nombre} · por subir", style = MaterialTheme.typography.labelMedium, color = Color(Paleta.PRIMARIO_TINTA))
    }
}

@Composable
private fun Miniatura(foto: Foto, modelo: ModeloDetalle) {
    val imagen by produceState<androidx.compose.ui.graphics.ImageBitmap?>(null, foto.ruta) {
        value = modelo.bytesFoto(foto.ruta)?.let { bytes ->
            val o = BitmapFactory.Options().apply { inSampleSize = 4 }
            BitmapFactory.decodeByteArray(bytes, 0, bytes.size, o)?.asImageBitmap()
        }
    }
    Column(Modifier.semantics(mergeDescendants = true) { contentDescription = "Foto, ${foto.etiqueta.nombre.lowercase()}" }, horizontalAlignment = Alignment.CenterHorizontally) {
        Box(Modifier.size(96.dp).clip(MaterialTheme.shapes.small).background(Color(Paleta.SUPERFICIE_SUAVE)), contentAlignment = Alignment.Center) {
            imagen?.let { Image(it, contentDescription = null, contentScale = ContentScale.Crop, modifier = Modifier.fillMaxWidth().height(96.dp)) }
        }
        Text(foto.etiqueta.nombre, style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}

@Composable
private fun Materiales(materiales: List<Material>, activa: Boolean, ocupado: Boolean, modelo: ModeloDetalle) {
    var nombre by rememberSaveable { mutableStateOf("") }
    var cantidad by rememberSaveable { mutableStateOf("") }
    var unidad by rememberSaveable { mutableStateOf("") }
    if (!activa && materiales.isEmpty()) return
    Tarjeta {
        Titulo("Materiales usados")
        if (materiales.isEmpty()) {
            Text("Todavía no agregaste materiales.", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        materiales.forEach { m ->
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
                Text("${m.nombre} · ${cantidadTexto(m.cantidad)}${m.unidad?.let { " $it" }.orEmpty()}", style = MaterialTheme.typography.bodyLarge, color = MaterialTheme.colorScheme.onSurface, modifier = Modifier.weight(1f))
                if (activa) BotonSuave("Quitar", onClick = { modelo.quitarMaterial(m) }, descripcion = "Quitar ${m.nombre}")
            }
        }
        if (activa) {
            Spacer(Modifier.height(Espacio.e3))
            Campo(valor = nombre, alCambiar = { nombre = it }, etiqueta = "Material")
            Spacer(Modifier.height(Espacio.e2))
            Row(horizontalArrangement = Arrangement.spacedBy(Espacio.e2)) {
                Campo(valor = cantidad, alCambiar = { cantidad = it }, etiqueta = "Cantidad", teclado = KeyboardType.Decimal, modifier = Modifier.weight(1f))
                Campo(valor = unidad, alCambiar = { unidad = it }, etiqueta = "Unidad", modifier = Modifier.weight(1f))
            }
            Spacer(Modifier.height(Espacio.e3))
            BotonSecundario("Agregar material", onClick = {
                if (!ocupado) modelo.agregarMaterial(nombre, cantidad, unidad) { nombre = ""; cantidad = ""; unidad = "" }
            })
        }
    }
}

internal fun cantidadTexto(c: Double): String = if (c % 1.0 == 0.0) c.toLong().toString() else c.toString().trimEnd('0')

@Composable
private fun Notas(estado: EstadoDetalle, activa: Boolean, modelo: ModeloDetalle) {
    if (!activa && estado.notasGuardadas.isBlank()) return
    Tarjeta {
        Titulo("Notas del trabajo")
        Spacer(Modifier.height(Espacio.e2))
        if (activa) {
            Campo(valor = estado.notas, alCambiar = modelo::editarNotas, etiqueta = "Qué hiciste, qué encontraste", lineas = 4)
            Spacer(Modifier.height(Espacio.e3))
            BotonSecundario(if (estado.notasSinGuardar) "Guardar notas" else "Notas guardadas", onClick = modelo::guardarNotas)
        } else {
            Text(estado.notasGuardadas, style = MaterialTheme.typography.bodyLarge, color = MaterialTheme.colorScheme.onSurface)
        }
    }
}
