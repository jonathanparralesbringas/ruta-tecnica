package pe.rutatecnica.app.ordenes

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import java.io.ByteArrayOutputStream

/** Convierte los trazos del cliente en un PNG de fondo blanco y tinta oscura. */
object FirmaPng {
    /** Un trazo es la lista de puntos (x, y) entre que el dedo toca y se levanta. */
    fun generar(trazos: List<List<Pair<Float, Float>>>, ancho: Int, alto: Int): ByteArray? {
        if (!hayFirma(trazos) || ancho <= 0 || alto <= 0) return null
        val bitmap = Bitmap.createBitmap(ancho, alto, Bitmap.Config.ARGB_8888)
        val lienzo = Canvas(bitmap)
        lienzo.drawColor(Color.WHITE)
        val pincel = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.rgb(36, 33, 30)
            style = Paint.Style.STROKE
            strokeWidth = ancho / 160f + 2f
            strokeCap = Paint.Cap.ROUND
            strokeJoin = Paint.Join.ROUND
        }
        for (t in trazos) {
            if (t.size < 2) continue
            val camino = Path().apply {
                moveTo(t[0].first, t[0].second)
                for (i in 1 until t.size) lineTo(t[i].first, t[i].second)
            }
            lienzo.drawPath(camino, pincel)
        }
        val salida = ByteArrayOutputStream()
        bitmap.compress(Bitmap.CompressFormat.PNG, 100, salida)
        bitmap.recycle()
        return salida.toByteArray()
    }

    /** Un punto suelto no es una firma: hace falta al menos un trazo con recorrido. */
    fun hayFirma(trazos: List<List<Pair<Float, Float>>>) = trazos.any { it.size >= 2 }
}
