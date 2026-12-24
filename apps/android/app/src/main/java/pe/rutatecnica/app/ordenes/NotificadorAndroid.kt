package pe.rutatecnica.app.ordenes

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import pe.rutatecnica.app.MainActivity
import pe.rutatecnica.app.R
import pe.rutatecnica.app.red.AvisoApp

/** Notificaciones del teléfono. Al tocar una se abre la app en esa orden. */
class NotificadorAndroid(private val contexto: Context) : Notificador {
    private val canal = "ordenes"

    private fun permitido(): Boolean {
        if (Build.VERSION.SDK_INT >= 33 &&
            ContextCompat.checkSelfPermission(contexto, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) return false
        return NotificationManagerCompat.from(contexto).areNotificationsEnabled()
    }

    @Suppress("MissingPermission") // se comprueba en permitido()
    override fun mostrar(aviso: AvisoApp): Boolean {
        if (!permitido()) return false
        if (Build.VERSION.SDK_INT >= 26) {
            val gestor = contexto.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            gestor.createNotificationChannel(NotificationChannel(canal, "Órdenes", NotificationManager.IMPORTANCE_HIGH).apply { description = "Órdenes asignadas, reasignadas o canceladas" })
        }
        val abrir = Intent(contexto, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
            aviso.ordenId?.let { putExtra(MainActivity.EXTRA_ORDEN, it) }
        }
        val pendiente = PendingIntent.getActivity(contexto, aviso.id.hashCode(), abrir, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val n = NotificationCompat.Builder(contexto, canal)
            .setSmallIcon(R.drawable.ic_notificacion)
            .setContentTitle(aviso.titulo)
            .setContentText(aviso.cuerpo)
            .setStyle(NotificationCompat.BigTextStyle().bigText(aviso.cuerpo))
            .setAutoCancel(true)
            .setContentIntent(pendiente)
            .build()
        NotificationManagerCompat.from(contexto).notify(aviso.id.hashCode(), n)
        return true
    }
}
