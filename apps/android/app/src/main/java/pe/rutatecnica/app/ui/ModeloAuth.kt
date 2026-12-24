package pe.rutatecnica.app.ui

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import pe.rutatecnica.app.auth.ResultadoAuth
import pe.rutatecnica.app.auth.ResultadoRecuperacion
import pe.rutatecnica.app.auth.ServicioAuth
import pe.rutatecnica.app.datos.Sesion

sealed interface EstadoApp {
    data object Cargando : EstadoApp
    data object SinSesion : EstadoApp
    data class ConSesion(val sesion: Sesion) : EstadoApp
}

data class EstadoLogin(val enviando: Boolean = false, val error: ResultadoAuth.Fallo? = null)

/** Pantalla «¿Olvidaste tu contraseña?»: pedir el enlace y avisar que se envió. */
data class EstadoRecuperar(
    val visible: Boolean = false,
    val enviando: Boolean = false,
    val enviado: Boolean = false,
    val error: String? = null,
)

class ModeloAuth(private val servicio: ServicioAuth) : ViewModel() {
    private val _estado = MutableStateFlow<EstadoApp>(EstadoApp.Cargando)
    val estado: StateFlow<EstadoApp> = _estado.asStateFlow()

    private val _login = MutableStateFlow(EstadoLogin())
    val login: StateFlow<EstadoLogin> = _login.asStateFlow()

    private val _recuperar = MutableStateFlow(EstadoRecuperar())
    val recuperar: StateFlow<EstadoRecuperar> = _recuperar.asStateFlow()

    fun abrirRecuperar() { _recuperar.value = EstadoRecuperar(visible = true) }

    fun cerrarRecuperar() { _recuperar.value = EstadoRecuperar() }

    fun pedirEnlace(correo: String) {
        if (_recuperar.value.enviando) return
        _recuperar.value = EstadoRecuperar(visible = true, enviando = true)
        viewModelScope.launch {
            _recuperar.value = when (val r = servicio.recuperarClave(correo)) {
                ResultadoRecuperacion.Enviado -> EstadoRecuperar(visible = true, enviado = true)
                is ResultadoRecuperacion.Fallo -> EstadoRecuperar(visible = true, error = r.mensaje)
            }
        }
    }

    init {
        viewModelScope.launch {
            val sesion = servicio.restaurar()
            _estado.value = if (sesion != null) EstadoApp.ConSesion(sesion) else EstadoApp.SinSesion
        }
    }

    fun entrar(correo: String, clave: String) {
        if (_login.value.enviando) return
        _login.value = EstadoLogin(enviando = true)
        viewModelScope.launch {
            when (val r = servicio.iniciarSesion(correo, clave)) {
                is ResultadoAuth.Exito -> {
                    _login.value = EstadoLogin()
                    _estado.value = EstadoApp.ConSesion(r.sesion)
                }
                is ResultadoAuth.Fallo -> _login.value = EstadoLogin(error = r)
            }
        }
    }

    fun limpiarError() {
        if (_login.value.error != null) _login.value = EstadoLogin()
    }

    fun salir() {
        viewModelScope.launch {
            servicio.cerrarSesion()
            _login.value = EstadoLogin()
            _estado.value = EstadoApp.SinSesion
        }
    }
}
