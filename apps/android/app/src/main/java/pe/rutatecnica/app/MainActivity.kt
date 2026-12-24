package pe.rutatecnica.app

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.remember
import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import java.time.LocalDate
import java.time.ZoneId
import pe.rutatecnica.app.ordenes.ServicioEjecucion
import pe.rutatecnica.app.ordenes.ServicioOrdenes
import pe.rutatecnica.app.ui.EstadoApp
import pe.rutatecnica.app.ui.ModeloAgenda
import pe.rutatecnica.app.ui.ModeloAuth
import pe.rutatecnica.app.ui.ModeloDetalle
import pe.rutatecnica.app.ui.PantallaAgenda
import pe.rutatecnica.app.ui.PantallaCarga
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.launch
import pe.rutatecnica.app.ui.IndicadorSincronizacion
import pe.rutatecnica.app.ui.PanelSincronizacion
import androidx.compose.runtime.setValue
import pe.rutatecnica.app.ui.PantallaDetalleOrden
import pe.rutatecnica.app.ui.PantallaLogin
import pe.rutatecnica.app.datos.Sesion
import pe.rutatecnica.app.ui.PantallaRecuperar
import pe.rutatecnica.app.ui.TemaRutaTecnica

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        val servicio = (application as RutaTecnicaApp).servicioAuth
        val ordenes = (application as RutaTecnicaApp).servicioOrdenes
        val ejecucion = (application as RutaTecnicaApp).servicioEjecucion
        val ubicacion = (application as RutaTecnicaApp).proveedorUbicacion
        val sincronizador = (application as RutaTecnicaApp).sincronizador
        val cola = (application as RutaTecnicaApp).servicioCola
        val acciones = Acciones(this)
        setContent {
            TemaRutaTecnica {
                val modelo: ModeloAuth = viewModel(
                    factory = object : ViewModelProvider.Factory {
                        @Suppress("UNCHECKED_CAST")
                        override fun <T : ViewModel> create(modelClass: Class<T>): T = ModeloAuth(servicio) as T
                    },
                )
                val estado by modelo.estado.collectAsStateWithLifecycle()
                val login by modelo.login.collectAsStateWithLifecycle()
                val recuperar by modelo.recuperar.collectAsStateWithLifecycle()
                when (val e = estado) {
                    EstadoApp.Cargando -> PantallaCarga()
                    EstadoApp.SinSesion ->
                        if (recuperar.visible) {
                            PantallaRecuperar(recuperar, modelo::pedirEnlace, modelo::cerrarRecuperar)
                        } else {
                            PantallaLogin(login, modelo::entrar, modelo::limpiarError, modelo::abrirRecuperar)
                        }
                    // La clave por usuario evita que otro técnico vea la agenda del anterior en el mismo teléfono.
                    is EstadoApp.ConSesion -> key(e.sesion.userId) { Agenda(ordenes, ejecucion, ubicacion, sincronizador, cola, e.sesion, acciones, modelo::salir) }
                }
            }
        }
    }
}

@Composable
private fun Agenda(ordenes: ServicioOrdenes, ejecucion: ServicioEjecucion, ubicacion: pe.rutatecnica.app.ordenes.ProveedorUbicacion, sincronizador: pe.rutatecnica.app.ordenes.Sincronizador, cola: pe.rutatecnica.app.ordenes.ServicioCola, sesion: Sesion, acciones: Acciones, alSalirReal: () -> Unit) {
    val resumen by cola.resumen.collectAsStateWithLifecycle()
    val alcance = androidx.compose.runtime.rememberCoroutineScope()
    var panelAbierto by androidx.compose.runtime.saveable.rememberSaveable { androidx.compose.runtime.mutableStateOf(false) }
    var confirmarSalida by androidx.compose.runtime.saveable.rememberSaveable { androidx.compose.runtime.mutableStateOf(false) }
    androidx.compose.runtime.LaunchedEffect(Unit) { cola.refrescar() }
    // Salir con cambios sin enviar los perdería: se pregunta antes.
    val alSalir = { if (resumen.pendientes > 0) confirmarSalida = true else alSalirReal() }
    val indicador: @Composable () -> Unit = { IndicadorSincronizacion(resumen, alTocar = { panelAbierto = true }) }
    if (panelAbierto) {
        val app = androidx.compose.ui.platform.LocalContext.current.applicationContext as RutaTecnicaApp
        PanelSincronizacion(
            resumen = resumen,
            cargarPendientes = cola::pendientes,
            alEnviarAhora = { pe.rutatecnica.app.ordenes.SincronizarWorker.programar(app) },
            alReintentar = { alcance.launch { cola.reintentar(it.id) } },
            alDescartar = { alcance.launch { cola.descartar(it) } },
            alCerrar = { panelAbierto = false },
        )
    }
    if (confirmarSalida) {
        androidx.compose.material3.AlertDialog(
            onDismissRequest = { confirmarSalida = false },
            title = { androidx.compose.material3.Text("Tienes cambios sin enviar") },
            text = { androidx.compose.material3.Text("Hay ${resumen.pendientes} cambio(s) que todavía no llegaron al servidor. Si cierras sesión ahora se perderán. Espera a tener internet para que se envíen.") },
            confirmButton = { androidx.compose.material3.TextButton(onClick = { confirmarSalida = false; alcance.launch { cola.vaciarTodo(); alSalirReal() } }) { androidx.compose.material3.Text("Salir y perderlos") } },
            dismissButton = { androidx.compose.material3.TextButton(onClick = { confirmarSalida = false }) { androidx.compose.material3.Text("Cancelar") } },
        )
    }
    val modelo: ModeloAgenda = viewModel(
        key = "agenda-${sesion.userId}",
        factory = object : ViewModelProvider.Factory {
            @Suppress("UNCHECKED_CAST")
            override fun <T : ViewModel> create(modelClass: Class<T>): T = ModeloAgenda(ordenes, sincronizador = sincronizador, resumenCola = cola.resumen.map { it.pendientes }) as T
        },
    )
    val estado by modelo.estado.collectAsStateWithLifecycle()
    val zona = remember { ZoneId.systemDefault() }
    val abierta = estado.ordenAbierta
    if (abierta != null) {
        val detalle: ModeloDetalle = viewModel(
            key = "detalle-${abierta.id}",
            factory = object : ViewModelProvider.Factory {
                @Suppress("UNCHECKED_CAST")
                override fun <T : ViewModel> create(modelClass: Class<T>): T = ModeloDetalle(
                    servicio = ejecucion,
                    ordenId = abierta.id,
                    empresaId = sesion.perfil.empresaId,
                    userId = sesion.userId,
                    notasIniciales = abierta.notasTecnico,
                    alCambiarEstado = modelo::cargar,
                    ubicacion = ubicacion,
                    motivoSinFirmaInicial = abierta.motivoSinFirma,
                ) as T
            },
        )
        PantallaDetalleOrden(abierta, zona, detalle, modelo::cerrarDetalle, acciones::llamar, acciones::irAlSitio, alSalir, indicador)
    } else {
        PantallaAgenda(
            estado = estado,
            sesion = sesion,
            hoy = LocalDate.now(),
            zona = zona,
            alAbrir = modelo::abrir,
            alAnterior = modelo::diaAnterior,
            alSiguiente = modelo::diaSiguiente,
            alHoy = modelo::irAHoy,
            alReintentar = modelo::cargar,
            alSalir = alSalir,
            indicador = indicador,
        )
    }
}
