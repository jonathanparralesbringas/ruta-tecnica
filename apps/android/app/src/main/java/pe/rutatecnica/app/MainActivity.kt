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
                    is EstadoApp.ConSesion -> key(e.sesion.userId) { Agenda(ordenes, ejecucion, ubicacion, sincronizador, e.sesion, acciones, modelo::salir) }
                }
            }
        }
    }
}

@Composable
private fun Agenda(ordenes: ServicioOrdenes, ejecucion: ServicioEjecucion, ubicacion: pe.rutatecnica.app.ordenes.ProveedorUbicacion, sincronizador: pe.rutatecnica.app.ordenes.Sincronizador, sesion: Sesion, acciones: Acciones, alSalir: () -> Unit) {
    val modelo: ModeloAgenda = viewModel(
        key = "agenda-${sesion.userId}",
        factory = object : ViewModelProvider.Factory {
            @Suppress("UNCHECKED_CAST")
            override fun <T : ViewModel> create(modelClass: Class<T>): T = ModeloAgenda(ordenes, sincronizador = sincronizador) as T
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
        PantallaDetalleOrden(abierta, zona, detalle, modelo::cerrarDetalle, acciones::llamar, acciones::irAlSitio, alSalir)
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
        )
    }
}
