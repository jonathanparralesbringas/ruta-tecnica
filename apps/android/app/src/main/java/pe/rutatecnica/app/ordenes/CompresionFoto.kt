package pe.rutatecnica.app.ordenes

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.media.ExifInterface
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import kotlin.math.max

/** Reduce una foto para subirla: lado largo de 1600 px y JPEG al 80 %, sin perder legibilidad. */
object CompresionFoto {
    const val LADO_MAXIMO = 1600
    const val CALIDAD = 80

    /** Factor de reducción (potencia de 2) para decodificar sin gastar memoria; la imagen final se escala después. */
    fun muestreo(ancho: Int, alto: Int, maximo: Int = LADO_MAXIMO): Int {
        var m = 1
        while (max(ancho, alto) / (m * 2) >= maximo) m *= 2
        return m
    }

    /** Tamaño final que cabe en [maximo] sin deformar ni agrandar. */
    fun tamanoFinal(ancho: Int, alto: Int, maximo: Int = LADO_MAXIMO): Pair<Int, Int> {
        val lado = max(ancho, alto)
        if (lado <= maximo) return ancho to alto
        val k = maximo.toDouble() / lado
        return maxOf(1, (ancho * k).toInt()) to maxOf(1, (alto * k).toInt())
    }

    /** `null` si los bytes no son una imagen. Respeta la orientación que guardó la cámara. */
    fun comprimir(original: ByteArray): ByteArray? {
        val medidas = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeByteArray(original, 0, original.size, medidas)
        if (medidas.outWidth <= 0 || medidas.outHeight <= 0) return null
        val opciones = BitmapFactory.Options().apply { inSampleSize = muestreo(medidas.outWidth, medidas.outHeight) }
        var imagen = BitmapFactory.decodeByteArray(original, 0, original.size, opciones) ?: return null

        val grados = runCatching {
            when (ExifInterface(ByteArrayInputStream(original)).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL)) {
                ExifInterface.ORIENTATION_ROTATE_90 -> 90f
                ExifInterface.ORIENTATION_ROTATE_180 -> 180f
                ExifInterface.ORIENTATION_ROTATE_270 -> 270f
                else -> 0f
            }
        }.getOrDefault(0f)
        val (w, h) = tamanoFinal(imagen.width, imagen.height)
        if (w != imagen.width || h != imagen.height) imagen = Bitmap.createScaledBitmap(imagen, w, h, true)
        if (grados != 0f) imagen = Bitmap.createBitmap(imagen, 0, 0, imagen.width, imagen.height, Matrix().apply { postRotate(grados) }, true)

        return ByteArrayOutputStream().also { imagen.compress(Bitmap.CompressFormat.JPEG, CALIDAD, it) }.toByteArray()
    }
}
