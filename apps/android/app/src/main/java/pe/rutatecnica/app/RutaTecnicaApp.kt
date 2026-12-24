package pe.rutatecnica.app

import android.app.Application
import pe.rutatecnica.app.auth.AlmacenSesionCifrado
import pe.rutatecnica.app.auth.ServicioAuth
import pe.rutatecnica.app.red.ApiSupabaseHttp

class RutaTecnicaApp : Application() {
    /** Servicio de autenticación compartido por toda la app. */
    val servicioAuth: ServicioAuth by lazy {
        ServicioAuth(
            api = ApiSupabaseHttp(BuildConfig.SUPABASE_URL, BuildConfig.SUPABASE_CLAVE),
            almacen = AlmacenSesionCifrado(this),
        )
    }
}
