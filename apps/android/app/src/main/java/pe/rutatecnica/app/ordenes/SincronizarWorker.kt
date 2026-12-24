package pe.rutatecnica.app.ordenes

import android.content.Context
import androidx.work.BackoffPolicy
import androidx.work.CoroutineWorker
import androidx.work.Constraints
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import java.util.concurrent.TimeUnit
import pe.rutatecnica.app.RutaTecnicaApp

/**
 * El trabajo en segundo plano: envía la cola y baja lo nuevo. WorkManager lo corre solo cuando hay internet,
 * sobrevive a cerrar la app y a reiniciar el teléfono, y lo reintenta con espera creciente si algo falla.
 */
class SincronizarWorker(contexto: Context, parametros: WorkerParameters) : CoroutineWorker(contexto, parametros) {
    override suspend fun doWork(): Result {
        val app = applicationContext as RutaTecnicaApp
        val r = app.sincronizacion.correr() ?: return Result.success() // sin sesión: no hay nada que enviar
        if (!r.sinConexion && !r.sesionCaducada) app.servicioAvisos.revisar()
        val porEnviar = r.quedan - r.fallidas
        // Lo fallido espera al técnico (Reintentar/Descartar); con lo demás se vuelve a intentar.
        return if (r.sinConexion || porEnviar > 0) Result.retry() else Result.success()
    }

    companion object {
        private const val UNICO = "sincronizar"
        private const val PERIODICO = "sincronizar-periodico"
        private val conInternet = Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()

        /** Pide un envío en cuanto haya internet (ya, si ya lo hay). Varias peticiones seguidas se encadenan. */
        fun programar(contexto: Context) {
            val pedido = OneTimeWorkRequestBuilder<SincronizarWorker>()
                .setConstraints(conInternet)
                .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 30, TimeUnit.SECONDS)
                .build()
            WorkManager.getInstance(contexto).enqueueUniqueWork(UNICO, ExistingWorkPolicy.APPEND_OR_REPLACE, pedido)
        }

        /** Además, cada ~15 min con internet: reintenta lo pendiente y trae lo que cambió el supervisor. */
        fun programarPeriodico(contexto: Context) {
            val pedido = PeriodicWorkRequestBuilder<SincronizarWorker>(15, TimeUnit.MINUTES).setConstraints(conInternet).build()
            WorkManager.getInstance(contexto).enqueueUniquePeriodicWork(PERIODICO, ExistingPeriodicWorkPolicy.KEEP, pedido)
        }
    }
}
