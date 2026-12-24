package pe.rutatecnica.app.ui

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import java.time.LocalDate
import java.time.ZoneId
import pe.rutatecnica.app.datos.EstadoOrden
import pe.rutatecnica.app.datos.OrdenAgenda
import pe.rutatecnica.app.datos.Prioridad
import pe.rutatecnica.app.datos.Sesion
import pe.rutatecnica.app.datos.Sitio
import pe.rutatecnica.app.ordenes.Contacto

internal fun tonoEstado(e: EstadoOrden) = when (e) {
    EstadoOrden.PENDIENTE, EstadoOrden.CANCELADA -> Tono.NEUTRO
    EstadoOrden.ASIGNADA, EstadoOrden.EN_CAMINO, EstadoOrden.EN_EJECUCION -> Tono.PRIMARIO
    EstadoOrden.COMPLETADA -> Tono.EXITO
}

internal fun tonoPrioridad(p: Prioridad) = when (p) {
    Prioridad.URGENTE -> Tono.PELIGRO
    Prioridad.ALTA -> Tono.PRIMARIO
    Prioridad.BAJA, Prioridad.NORMAL -> Tono.NEUTRO
}

@Composable
private fun Fondo(contenido: @Composable () -> Unit) {
    Box(Modifier.fillMaxSize().background(Color(Paleta.FONDO)).safeDrawingPadding()) { contenido() }
}

@Composable
private fun Aviso(texto: String) {
    Text(
        texto,
        color = Color(Paleta.PELIGRO_TINTA),
        style = MaterialTheme.typography.bodyMedium,
        modifier = Modifier.fillMaxWidth().background(Color(Paleta.PELIGRO_SUAVE), MaterialTheme.shapes.small).padding(Espacio.e3),
    )
}

/** Aviso que no es un error: se trabaja con lo guardado en el teléfono. */
@Composable
private fun AvisoSinConexion(texto: String) {
    Text(
        texto,
        color = Color(Paleta.PRIMARIO_TINTA),
        style = MaterialTheme.typography.bodyMedium,
        modifier = Modifier.fillMaxWidth().background(Color(Paleta.PRIMARIO_SUAVE), MaterialTheme.shapes.small).padding(Espacio.e3),
    )
}

/** Lista de las órdenes del día, con flechas para ver otros días. */
@Composable
fun PantallaAgenda(
    estado: EstadoAgenda,
    sesion: Sesion,
    hoy: LocalDate,
    zona: ZoneId,
    alAbrir: (OrdenAgenda) -> Unit,
    alAnterior: () -> Unit,
    alSiguiente: () -> Unit,
    alHoy: () -> Unit,
    alReintentar: () -> Unit,
    alSalir: () -> Unit,
    indicador: @Composable () -> Unit = {},
) {
    val nombre = sesion.perfil.nombreCompleto.trim().substringBefore(' ')
    Fondo {
        LazyColumn(
            Modifier.fillMaxSize(),
            contentPadding = androidx.compose.foundation.layout.PaddingValues(horizontal = Espacio.e4, vertical = Espacio.e4),
            verticalArrangement = Arrangement.spacedBy(Espacio.e3),
        ) {
            item {
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
                    Logo()
                    BotonSuave("Salir", onClick = alSalir, descripcion = "Cerrar sesión")
                }
                Spacer(Modifier.height(Espacio.e3))
                Text("Hola, $nombre", style = MaterialTheme.typography.headlineMedium, color = MaterialTheme.colorScheme.onBackground)
                Spacer(Modifier.height(Espacio.e2))
                indicador()
            }
            item {
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
                    BotonSuave("‹", onClick = alAnterior, descripcion = "Día anterior")
                    Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.weight(1f)) {
                        Text(Formato.dia(estado.dia, hoy), style = MaterialTheme.typography.titleLarge, color = MaterialTheme.colorScheme.onBackground, fontWeight = FontWeight.Bold)
                        Text(Formato.diaLargo(estado.dia), style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    BotonSuave("›", onClick = alSiguiente, descripcion = "Día siguiente")
                }
                if (estado.dia != hoy) BotonSuave("Volver a hoy", onClick = alHoy)
            }
            if (estado.datosDe != null) {
                item {
                    AvisoSinConexion("Sin conexión. Estás viendo lo guardado a las ${Formato.hora(estado.datosDe, zona)}.")
                }
            }
            if (estado.error != null) {
                item {
                    Aviso(estado.error)
                    Spacer(Modifier.height(Espacio.e2))
                    if (estado.sesionCaducada) BotonPrimario("Volver a iniciar sesión", onClick = alSalir)
                    else BotonSecundario("Reintentar", onClick = alReintentar)
                }
            }
            if (estado.cargando && !estado.cargado) {
                item { Box(Modifier.fillMaxWidth().padding(Espacio.e6), contentAlignment = Alignment.Center) { CircularProgressIndicator(color = Color(Paleta.PRIMARIO)) } }
            } else if (estado.cargado && estado.ordenes.isEmpty() && estado.error == null) {
                item {
                    Tarjeta {
                        Text("Sin órdenes este día", style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.onSurface)
                        Spacer(Modifier.height(Espacio.e1))
                        Text("Cuando te asignen una orden aparecerá aquí.", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
            }
            items(estado.ordenes, key = { it.id }) { orden -> TarjetaOrden(orden, zona, alAbrir = { alAbrir(orden) }) }
            if (estado.cargado) {
                item { BotonSuave("Actualizar", onClick = alReintentar) }
            }
        }
    }
}

@Composable
private fun TarjetaOrden(orden: OrdenAgenda, zona: ZoneId, alAbrir: () -> Unit) {
    val resumen = "Orden ${orden.numero}, ${orden.clienteNombre}, ${Formato.hora(orden.programadaPara, zona)}, ${orden.estado.nombre}"
    Column(
        Modifier
            .fillMaxWidth()
            .background(Color(Paleta.SUPERFICIE), MaterialTheme.shapes.large)
            .border(1.dp, Color(Paleta.LINEA), MaterialTheme.shapes.large)
            .clickable(role = Role.Button, onClick = alAbrir)
            .semantics(mergeDescendants = true) { contentDescription = resumen }
            .padding(Espacio.e4),
        verticalArrangement = Arrangement.spacedBy(Espacio.e2),
    ) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(Espacio.e3), verticalAlignment = Alignment.Top) {
            Text(Formato.hora(orden.programadaPara, zona), style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold, color = Color(Paleta.PRIMARIO_TINTA))
            Column(Modifier.weight(1f)) {
                Text(orden.clienteNombre, style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.onSurface)
                Text(
                    orden.sitio.direccion?.takeIf { it.isNotBlank() } ?: orden.sitio.nombre,
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
        Row(horizontalArrangement = Arrangement.spacedBy(Espacio.e2)) {
            Etiqueta(orden.estado.nombre, tonoEstado(orden.estado))
            Etiqueta("Prioridad ${orden.prioridad.nombre.lowercase()}", tonoPrioridad(orden.prioridad))
        }
    }
}

@Composable
private fun Dato(etiqueta: String, valor: String?) {
    if (valor.isNullOrBlank()) return
    Column(Modifier.fillMaxWidth()) {
        Text(etiqueta, style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
        Text(valor, style = MaterialTheme.typography.bodyLarge, color = MaterialTheme.colorScheme.onSurface)
    }
}

/** Todo lo que el técnico necesita saber de la orden, con «Llamar» y «Cómo llegar». */
@Composable
fun PantallaDetalleOrden(
    orden: OrdenAgenda,
    zona: ZoneId,
    modelo: ModeloDetalle,
    alVolver: () -> Unit,
    alLlamar: (String?) -> Unit,
    alIr: (Sitio) -> Unit,
    alSalir: () -> Unit,
    indicador: @Composable () -> Unit = {},
) {
    BackHandler(onBack = alVolver)
    val detalle by modelo.estado.collectAsStateWithLifecycle()
    val s = orden.sitio
    Fondo {
        Column(
            Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = Espacio.e4, vertical = Espacio.e4),
            verticalArrangement = Arrangement.spacedBy(Espacio.e3),
        ) {
            BotonSuave("‹ Volver a la agenda", onClick = alVolver)
            indicador()
            Text("Orden #${orden.numero}", style = MaterialTheme.typography.headlineMedium, color = MaterialTheme.colorScheme.onBackground)
            Row(horizontalArrangement = Arrangement.spacedBy(Espacio.e2)) {
                Etiqueta(orden.estado.nombre, tonoEstado(orden.estado))
                Etiqueta("Prioridad ${orden.prioridad.nombre.lowercase()}", tonoPrioridad(orden.prioridad))
            }
            if (detalle.sesionCaducada) BotonPrimario("Volver a iniciar sesión", onClick = alSalir)
            if (detalle.sinConexion) AvisoSinConexion("Sin conexión. Puedes consultar la orden y el checklist; para guardar cambios hace falta internet.")
            BotonDeAvance(
                orden,
                detalle,
                alAvanzar = { modelo.avanzar(orden) },
                alConfirmarRango = { modelo.confirmarFueraDeRango(orden) },
                alCancelarRango = modelo::cancelarFueraDeRango,
            )
            Tarjeta {
                Column(verticalArrangement = Arrangement.spacedBy(Espacio.e3)) {
                    Dato("Programada", Formato.fechaYHora(orden.programadaPara, zona))
                    Dato("Tipo de servicio", orden.tipoServicio)
                    Dato("Descripción", orden.descripcion)
                }
            }
            if (!orden.observaciones.isNullOrBlank()) {
                Tarjeta {
                    Text("Observaciones del supervisor", style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.onSurface)
                    Spacer(Modifier.height(Espacio.e2))
                    Text(orden.observaciones, style = MaterialTheme.typography.bodyLarge, color = MaterialTheme.colorScheme.onSurface)
                }
            }
            Tarjeta {
                Column(verticalArrangement = Arrangement.spacedBy(Espacio.e3)) {
                    Dato("Cliente", orden.clienteNombre)
                    Dato("Sitio", s.nombre)
                    Dato("Dirección", s.direccion)
                    Dato("Referencia", s.referencia)
                    if (Contacto.puedeIr(s)) BotonPrimario("Cómo llegar", onClick = { alIr(s) })
                }
            }
            SeccionesEjecucion(orden, modelo, detalle)
            val telCliente = Contacto.telefonoLimpio(orden.clienteTelefono)
            val telSitio = Contacto.telefonoLimpio(s.contactoTelefono)
            if (telCliente != null || telSitio != null) {
                Tarjeta {
                    Column(verticalArrangement = Arrangement.spacedBy(Espacio.e3)) {
                        Text("Contacto", style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.onSurface)
                        if (telSitio != null) {
                            Dato(s.contactoNombre?.takeIf { it.isNotBlank() } ?: "Contacto en el sitio", s.contactoTelefono)
                            BotonSecundario("Llamar al contacto", onClick = { alLlamar(s.contactoTelefono) })
                        }
                        if (telCliente != null) {
                            Dato("Teléfono del cliente", orden.clienteTelefono)
                            BotonSecundario("Llamar al cliente", onClick = { alLlamar(orden.clienteTelefono) })
                        }
                    }
                }
            }
            Spacer(Modifier.heightIn(min = Espacio.e4))
        }
    }
}
