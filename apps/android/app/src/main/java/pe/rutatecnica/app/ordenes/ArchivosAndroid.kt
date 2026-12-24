package pe.rutatecnica.app.ordenes

import android.content.Context
import java.io.File
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/** Fotos y firmas pendientes, en la carpeta privada de la app (nadie más las ve; se borran al desinstalar). */
class ArchivosAndroid(contexto: Context) : ArchivosPendientes {
    private val carpeta = File(contexto.applicationContext.filesDir, "pendientes").apply { mkdirs() }

    private fun archivo(nombre: String) = File(carpeta, nombre.substringAfterLast('/')) // sin rutas: solo el nombre

    override suspend fun guardar(nombre: String, bytes: ByteArray) = withContext(Dispatchers.IO) {
        val destino = archivo(nombre)
        val tmp = File(carpeta, "${destino.name}.tmp")
        tmp.writeBytes(bytes)
        if (!tmp.renameTo(destino)) { destino.writeBytes(bytes); tmp.delete() } // nunca queda un archivo a medias con el nombre final
    }

    override suspend fun leer(nombre: String): ByteArray? = withContext(Dispatchers.IO) { archivo(nombre).takeIf { it.isFile }?.readBytes() }

    override suspend fun borrar(nombre: String) { withContext(Dispatchers.IO) { archivo(nombre).delete() } }

    override suspend fun borrarTodos() { withContext(Dispatchers.IO) { carpeta.listFiles()?.forEach { it.delete() } } }
}
