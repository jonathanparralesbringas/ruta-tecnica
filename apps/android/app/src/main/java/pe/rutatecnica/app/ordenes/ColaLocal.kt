package pe.rutatecnica.app.ordenes

import java.time.Instant

/** La cola de cambios por enviar. Se guarda en la base del teléfono: sobrevive a cerrar la app y a reiniciar. */
interface ColaLocal {
    /** Agrega al final; devuelve el número que le tocó (el orden de envío es el de los números). */
    suspend fun encolar(usuario: String, operacion: Operacion): Long

    /** Todo lo pendiente de [usuario], en el orden en que se hizo. */
    suspend fun pendientes(usuario: String): List<Pendiente>

    suspend fun eliminar(id: Long)

    suspend fun registrarIntento(id: Long, intentos: Int, proximo: Instant?, error: String?, fallida: Boolean)

    /** Una operación fallida vuelve a la cola para intentarse de nuevo ya. */
    suspend fun reintentar(id: Long)

    /** Borra todo lo pendiente (al cerrar sesión a propósito). */
    suspend fun vaciar()
}

/** Dónde se guardan las fotos y firmas hasta que se suben. */
interface ArchivosPendientes {
    suspend fun guardar(nombre: String, bytes: ByteArray)

    suspend fun leer(nombre: String): ByteArray?

    suspend fun borrar(nombre: String)

    suspend fun borrarTodos()
}
