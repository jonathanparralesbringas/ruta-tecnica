package pe.rutatecnica.app

import android.app.Application
import pe.rutatecnica.app.auth.AlmacenSesionCifrado
import pe.rutatecnica.app.auth.ServicioAuth
import pe.rutatecnica.app.ordenes.ServicioEjecucion
import pe.rutatecnica.app.ordenes.ServicioOrdenes
import pe.rutatecnica.app.red.ApiEjecucionHttp
import pe.rutatecnica.app.red.ApiOrdenesHttp
import pe.rutatecnica.app.red.ApiSupabaseHttp

class RutaTecnicaApp : Application() {
    /** Servicio de autenticación compartido por toda la app. */
    val servicioAuth: ServicioAuth by lazy {
        ServicioAuth(
            api = ApiSupabaseHttp(BuildConfig.SUPABASE_URL, BuildConfig.SUPABASE_CLAVE),
            almacen = AlmacenSesionCifrado(this),
        )
    }

    /** Agenda del técnico: usa siempre un token vigente del servicio de autenticación. */
    val servicioOrdenes: ServicioOrdenes by lazy {
        ServicioOrdenes(
            token = servicioAuth::tokenValido,
            api = ApiOrdenesHttp(BuildConfig.SUPABASE_URL, BuildConfig.SUPABASE_CLAVE),
        )
    }

    /** Avanzar la orden, marcar pasos, notas, materiales y fotos. */
    val servicioEjecucion: ServicioEjecucion by lazy {
        ServicioEjecucion(
            token = servicioAuth::tokenValido,
            api = ApiEjecucionHttp(BuildConfig.SUPABASE_URL, BuildConfig.SUPABASE_CLAVE),
        )
    }
}
