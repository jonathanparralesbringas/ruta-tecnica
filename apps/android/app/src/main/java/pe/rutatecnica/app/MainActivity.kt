package pe.rutatecnica.app

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.runtime.getValue
import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import pe.rutatecnica.app.ui.EstadoApp
import pe.rutatecnica.app.ui.ModeloAuth
import pe.rutatecnica.app.ui.PantallaCarga
import pe.rutatecnica.app.ui.PantallaInicio
import pe.rutatecnica.app.ui.PantallaLogin
import pe.rutatecnica.app.ui.PantallaRecuperar
import pe.rutatecnica.app.ui.TemaRutaTecnica

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        val servicio = (application as RutaTecnicaApp).servicioAuth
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
                    is EstadoApp.ConSesion -> PantallaInicio(e.sesion, modelo::salir)
                }
            }
        }
    }
}
