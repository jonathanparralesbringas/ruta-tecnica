package pe.rutatecnica.app

import android.app.Application
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import pe.rutatecnica.app.auth.AlmacenSesionCifrado
import pe.rutatecnica.app.auth.AlmacenSesionConLimpieza
import pe.rutatecnica.app.auth.ServicioAuth
import pe.rutatecnica.app.ordenes.AlmacenLocal
import pe.rutatecnica.app.ordenes.AlmacenSqlite
import pe.rutatecnica.app.ordenes.ArchivosAndroid
import pe.rutatecnica.app.ordenes.MonitorRed
import pe.rutatecnica.app.ordenes.NotificadorAndroid
import pe.rutatecnica.app.ordenes.ProcesadorCola
import pe.rutatecnica.app.ordenes.ServicioAvisos
import pe.rutatecnica.app.ordenes.ServicioCola
import pe.rutatecnica.app.ordenes.Sincronizacion
import pe.rutatecnica.app.ordenes.SincronizarWorker
import pe.rutatecnica.app.ordenes.ProveedorUbicacion
import pe.rutatecnica.app.ordenes.Sincronizador
import pe.rutatecnica.app.ordenes.ServicioEjecucion
import pe.rutatecnica.app.ordenes.ServicioOrdenes
import pe.rutatecnica.app.red.ApiEjecucionHttp
import pe.rutatecnica.app.red.ApiOrdenesHttp
import pe.rutatecnica.app.red.ApiSupabaseHttp

class RutaTecnicaApp : Application() {
    private val urlSupabase get() = BuildConfig.SUPABASE_URL
    private val llaveSupabase get() = BuildConfig.SUPABASE_CLAVE
    private val tareasDeFondo = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    /** La base local del teléfono: agenda de los próximos días y su checklist, para trabajar sin internet. */
    private val baseLocal by lazy { AlmacenSqlite(this) }
    val almacenLocal: AlmacenLocal get() = baseLocal
    private val almacenSesion by lazy { AlmacenSesionCifrado(this) }

    override fun onCreate() {
        super.onCreate()
        // Al ganar o perder internet se actualiza el indicador, y al volver la señal se envía lo pendiente.
        MonitorRed(this) { enLinea ->
            servicioCola.conexion(enLinea)
            if (enLinea) SincronizarWorker.programar(this)
        }.iniciar()
        SincronizarWorker.programarPeriodico(this)
    }

    /** Los cambios hechos que todavía no se enviaron (y las fotos y firmas por subir). */
    val servicioCola: ServicioCola by lazy {
        ServicioCola(
            cola = baseLocal,
            archivos = ArchivosAndroid(this),
            usuario = { almacenSesion.leer()?.userId },
            disparar = { SincronizarWorker.programar(this) },
        )
    }

    /** Convierte los avisos del servidor en notificaciones del teléfono. */
    val servicioAvisos: ServicioAvisos by lazy { ServicioAvisos(servicioAuth::tokenValido, apiEjecucion, NotificadorAndroid(this)) }

    /** Envía la cola y baja lo nuevo; lo usa WorkManager. */
    val sincronizacion: Sincronizacion by lazy {
        Sincronizacion(
            procesador = ProcesadorCola(
                servicioAuth::tokenValido, apiEjecucion, baseLocal, ArchivosAndroid(this),
                nombreDe = { id -> baseLocal.orden(id)?.let { "#${it.numero}" } },
            ),
            sincronizador = sincronizador,
            cola = servicioCola,
            usuario = { almacenSesion.leer()?.userId },
        )
    }

    private val apiOrdenes by lazy { ApiOrdenesHttp(urlSupabase, llaveSupabase) }
    private val apiEjecucion by lazy { ApiEjecucionHttp(urlSupabase, llaveSupabase) }

    /** Servicio de autenticación compartido por toda la app. */
    val servicioAuth: ServicioAuth by lazy {
        ServicioAuth(
            api = ApiSupabaseHttp(BuildConfig.SUPABASE_URL, BuildConfig.SUPABASE_CLAVE),
            // Al cerrar la sesión se borra también la copia local: otro técnico en el mismo teléfono no ve la agenda ajena.
            almacen = AlmacenSesionConLimpieza(almacenSesion) { tareasDeFondo.launch { almacenLocal.borrarTodo() } },
        )
    }

    /** Agenda del técnico: usa siempre un token vigente del servicio de autenticación. */
    val servicioOrdenes: ServicioOrdenes by lazy {
        ServicioOrdenes(
            token = servicioAuth::tokenValido,
            api = apiOrdenes,
            local = almacenLocal,
            cola = servicioCola,
        )
    }

    /** Renueva la copia local con internet: hoy y los dos días siguientes, con su checklist. */
    val sincronizador: Sincronizador by lazy {
        Sincronizador(token = servicioAuth::tokenValido, apiOrdenes = apiOrdenes, apiEjecucion = apiEjecucion, local = almacenLocal)
    }

    /** Dónde está el teléfono; solo se consulta al llegar y al terminar una orden. */
    val proveedorUbicacion: ProveedorUbicacion by lazy { pe.rutatecnica.app.ordenes.ProveedorUbicacionAndroid(this) }

    /** Avanzar la orden, marcar pasos, notas, materiales y fotos. */
    val servicioEjecucion: ServicioEjecucion by lazy {
        ServicioEjecucion(
            token = servicioAuth::tokenValido,
            api = apiEjecucion,
            local = almacenLocal,
            cola = servicioCola,
        )
    }
}
