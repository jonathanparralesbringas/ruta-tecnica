package pe.rutatecnica.app.ui

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import pe.rutatecnica.app.auth.ResultadoAuth
import pe.rutatecnica.app.auth.ServicioAuth
import pe.rutatecnica.app.datos.Sesion

sealed interface EstadoApp {
    data object Cargando : EstadoApp
    data object SinSesion : EstadoApp
    data class ConSesion(val sesion: Sesion) : EstadoApp
}

data class EstadoLogin(val enviando: Boolean = false, val error: ResultadoAuth.Fallo? = null)

class ModeloAuth(private val servicio: ServicioAuth) : ViewModel() {
    private val _estado = MutableStateFlow<EstadoApp>(EstadoApp.Cargando)
    val estado: StateFlow<EstadoApp> = _estado.asStateFlow()

    private val _login = MutableStateFlow(EstadoLogin())
    val login: StateFlow<EstadoLogin> = _login.asStateFlow()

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
