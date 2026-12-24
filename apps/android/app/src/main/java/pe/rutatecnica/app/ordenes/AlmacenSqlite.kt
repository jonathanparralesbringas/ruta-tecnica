package pe.rutatecnica.app.ordenes

import android.content.ContentValues
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import java.time.Instant
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import pe.rutatecnica.app.datos.OrdenAgenda

/**
 * La base local del teléfono (SQLite). Guarda cada orden y cada detalle como JSON junto a la columna por la que se busca
 * (la fecha), que es lo único que hace falta consultar. Todo corre fuera del hilo principal.
 */
class AlmacenSqlite(contexto: Context, nombre: String = "ruta_tecnica.db") : AlmacenLocal {
    private class Ayudante(contexto: Context, nombre: String) : SQLiteOpenHelper(contexto, nombre, null, 1) {
        override fun onCreate(db: SQLiteDatabase) {
            db.execSQL("CREATE TABLE ordenes (id TEXT PRIMARY KEY, programada_ms INTEGER NOT NULL, json TEXT NOT NULL)")
            db.execSQL("CREATE INDEX ordenes_fecha ON ordenes (programada_ms)")
            db.execSQL("CREATE TABLE detalles (orden_id TEXT PRIMARY KEY, json TEXT NOT NULL)")
            db.execSQL("CREATE TABLE ventana (id INTEGER PRIMARY KEY CHECK (id = 1), desde_ms INTEGER NOT NULL, hasta_ms INTEGER NOT NULL, sincronizado_ms INTEGER NOT NULL)")
        }

        override fun onUpgrade(db: SQLiteDatabase, antes: Int, ahora: Int) {
            // Es una copia: ante un cambio de versión se descarta y se vuelve a sincronizar.
            listOf("ordenes", "detalles", "ventana").forEach { db.execSQL("DROP TABLE IF EXISTS $it") }
            onCreate(db)
        }
    }

    private val ayudante = Ayudante(contexto.applicationContext, nombre)

    private fun fila(o: OrdenAgenda) = ContentValues().apply {
        put("id", o.id)
        put("programada_ms", o.programadaPara.toEpochMilli())
        put("json", CodecLocal.codificarOrden(o))
    }

    override suspend fun reemplazarVentana(desde: Instant, hasta: Instant, ordenes: List<OrdenAgenda>, detalles: Map<String, DetalleLocal>, ahora: Instant) =
        withContext(Dispatchers.IO) {
            val db = ayudante.writableDatabase
            db.beginTransaction()
            try {
                db.delete("ordenes", null, null)
                db.delete("detalles", null, null)
                ordenes.forEach { db.insertWithOnConflict("ordenes", null, fila(it), SQLiteDatabase.CONFLICT_REPLACE) }
                detalles.forEach { (id, d) ->
                    db.insertWithOnConflict("detalles", null, ContentValues().apply { put("orden_id", id); put("json", CodecLocal.codificarDetalle(d)) }, SQLiteDatabase.CONFLICT_REPLACE)
                }
                db.insertWithOnConflict(
                    "ventana", null,
                    ContentValues().apply { put("id", 1); put("desde_ms", desde.toEpochMilli()); put("hasta_ms", hasta.toEpochMilli()); put("sincronizado_ms", ahora.toEpochMilli()) },
                    SQLiteDatabase.CONFLICT_REPLACE,
                )
                db.setTransactionSuccessful()
            } finally {
                db.endTransaction()
            }
        }

    override suspend fun ordenes(desde: Instant, hasta: Instant): List<OrdenAgenda> = withContext(Dispatchers.IO) {
        ayudante.readableDatabase.query(
            "ordenes", arrayOf("json"), "programada_ms >= ? AND programada_ms < ?",
            arrayOf(desde.toEpochMilli().toString(), hasta.toEpochMilli().toString()), null, null, "programada_ms ASC",
        ).use { c ->
            buildList { while (c.moveToNext()) CodecLocal.decodificarOrden(c.getString(0))?.let(::add) }
        }
    }

    override suspend fun ventana(): VentanaLocal? = withContext(Dispatchers.IO) {
        ayudante.readableDatabase.query("ventana", arrayOf("desde_ms", "hasta_ms", "sincronizado_ms"), null, null, null, null, null).use { c ->
            if (c.moveToFirst()) VentanaLocal(Instant.ofEpochMilli(c.getLong(0)), Instant.ofEpochMilli(c.getLong(1)), Instant.ofEpochMilli(c.getLong(2))) else null
        }
    }

    override suspend fun actualizarOrdenes(ordenes: List<OrdenAgenda>) = withContext(Dispatchers.IO) {
        val db = ayudante.writableDatabase
        db.beginTransaction()
        try {
            ordenes.forEach { db.insertWithOnConflict("ordenes", null, fila(it), SQLiteDatabase.CONFLICT_REPLACE) }
            db.setTransactionSuccessful()
        } finally {
            db.endTransaction()
        }
    }

    override suspend fun detalle(ordenId: String): DetalleLocal? = withContext(Dispatchers.IO) {
        ayudante.readableDatabase.query("detalles", arrayOf("json"), "orden_id = ?", arrayOf(ordenId), null, null, null).use { c ->
            if (c.moveToFirst()) CodecLocal.decodificarDetalle(c.getString(0)) else null
        }
    }

    override suspend fun guardarDetalle(ordenId: String, detalle: DetalleLocal) = withContext(Dispatchers.IO) {
        ayudante.writableDatabase.insertWithOnConflict(
            "detalles", null,
            ContentValues().apply { put("orden_id", ordenId); put("json", CodecLocal.codificarDetalle(detalle)) },
            SQLiteDatabase.CONFLICT_REPLACE,
        )
        Unit
    }

    override suspend fun borrarTodo() = withContext(Dispatchers.IO) {
        val db = ayudante.writableDatabase
        db.beginTransaction()
        try {
            listOf("ordenes", "detalles", "ventana").forEach { db.delete(it, null, null) }
            db.setTransactionSuccessful()
        } finally {
            db.endTransaction()
        }
    }
}
