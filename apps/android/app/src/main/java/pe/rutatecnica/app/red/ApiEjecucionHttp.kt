package pe.rutatecnica.app.red

import java.io.IOException
import java.time.Instant
import java.time.OffsetDateTime
import java.util.UUID
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.Response
import pe.rutatecnica.app.datos.EstadoOrden
import pe.rutatecnica.app.datos.EtiquetaFoto
import pe.rutatecnica.app.datos.Foto
import pe.rutatecnica.app.datos.Material
import pe.rutatecnica.app.datos.PasoOrden
import pe.rutatecnica.app.datos.ResultadoPaso

/** Implementación real de [ApiEjecucion] sobre PostgREST y Supabase Storage. */
class ApiEjecucionHttp(
    url: String,
    private val llave: String,
    private val http: OkHttpClient = OkHttpClient(),
    private val nuevoId: () -> String = { UUID.randomUUID().toString() },
) : ApiEjecucion {
    private val base = url.trim().trimEnd('/')
    private val json = Json { ignoreUnknownKeys = true }
    private val tipoJson = "application/json".toMediaType()

    @Serializable
    private data class FilaPaso(
        val id: String,
        val orden: Int,
        val descripcion: String,
        val obligatorio: Boolean,
        val resultado: String,
        val observacion: String? = null,
    )

    @Serializable
    private data class FilaMaterial(val id: String, val nombre: String, val cantidad: Double, val unidad: String? = null)

    @Serializable
    private data class FilaFoto(
        val id: String,
        val etiqueta: String? = null,
        @SerialName("ruta_archivo") val ruta: String,
        @SerialName("tomada_en") val tomadaEn: String,
    )

    override suspend fun cambiarEstado(accessToken: String, ordenId: String, nuevo: EstadoOrden) {
        // `x-origen` queda en la bitácora: así se sabe que el cambio salió de la app y no del panel.
        modificar(accessToken, "ordenes", "id=eq.$ordenId", buildJsonObject { put("estado", nuevo.clave) }, origen = true)
    }

    override suspend fun pasos(accessToken: String, ordenId: String): List<PasoOrden> =
        leer<FilaPaso>(accessToken, "orden_pasos", "select" to "id,orden,descripcion,obligatorio,resultado,observacion", "orden_id" to "eq.$ordenId", "order" to "orden.asc")
            .mapNotNull { f -> ResultadoPaso.deClave(f.resultado)?.let { PasoOrden(f.id, f.orden, f.descripcion, f.obligatorio, it, f.observacion) } }

    override suspend fun marcarPaso(accessToken: String, pasoId: String, resultado: ResultadoPaso, observacion: String?) {
        val cuerpo = buildJsonObject {
            put("resultado", resultado.clave)
            if (observacion == null) put("observacion", JsonNull) else put("observacion", observacion)
        }
        modificar(accessToken, "orden_pasos", "id=eq.$pasoId", cuerpo)
    }

    override suspend fun guardarNotas(accessToken: String, ordenId: String, notas: String?) {
        val cuerpo = buildJsonObject { if (notas == null) put("notas_tecnico", JsonNull) else put("notas_tecnico", notas) }
        modificar(accessToken, "ordenes", "id=eq.$ordenId", cuerpo)
    }

    override suspend fun materiales(accessToken: String, ordenId: String): List<Material> =
        leer<FilaMaterial>(accessToken, "orden_materiales", "select" to "id,nombre,cantidad,unidad", "orden_id" to "eq.$ordenId", "order" to "creado_en.asc")
            .map { Material(it.id, it.nombre, it.cantidad, it.unidad) }

    override suspend fun agregarMaterial(accessToken: String, ordenId: String, nombre: String, cantidad: Double, unidad: String?): Material {
        val cuerpo = buildJsonObject {
            put("orden_id", ordenId)
            put("nombre", nombre)
            put("cantidad", cantidad)
            if (unidad == null) put("unidad", JsonNull) else put("unidad", unidad)
        }
        val filas = insertar<FilaMaterial>(accessToken, "orden_materiales", cuerpo.toString().toRequestBody(tipoJson), "id,nombre,cantidad,unidad")
        val f = filas.firstOrNull() ?: throw ErrorApi(TipoErrorApi.OTRO, "Respuesta vacía")
        return Material(f.id, f.nombre, f.cantidad, f.unidad)
    }

    override suspend fun quitarMaterial(accessToken: String, materialId: String) {
        val url = "$base/rest/v1/orden_materiales".toHttpUrl().newBuilder().addQueryParameter("id", "eq.$materialId").build()
        ejecutar(Request.Builder().url(url).headers(cabeceras(accessToken)).delete().build()) { }
    }

    override suspend fun fotos(accessToken: String, ordenId: String): List<Foto> =
        leer<FilaFoto>(accessToken, "evidencias", "select" to "id,etiqueta,ruta_archivo,tomada_en", "orden_id" to "eq.$ordenId", "tipo" to "eq.foto", "order" to "tomada_en.asc")
            .mapNotNull { f -> aFoto(f) }

    override suspend fun subirFoto(
        accessToken: String,
        empresaId: String,
        ordenId: String,
        userId: String,
        etiqueta: EtiquetaFoto,
        jpeg: ByteArray,
    ): Foto {
        val ruta = "$empresaId/$ordenId/${nuevoId()}.jpg"
        // Primero el archivo y luego el registro: si falla el segundo queda un archivo suelto (inofensivo),
        // en vez de un registro que apunta a una foto que no existe.
        val subida = Request.Builder().url("$base/storage/v1/object/evidencias/$ruta")
            .headers(cabeceras(accessToken))
            .post(jpeg.toRequestBody("image/jpeg".toMediaType()))
            .build()
        ejecutar(subida) { }
        val cuerpo = buildJsonObject {
            put("empresa_id", empresaId)
            put("orden_id", ordenId)
            put("tipo", "foto")
            put("etiqueta", etiqueta.clave)
            put("ruta_archivo", ruta)
            put("creada_por", userId)
        }
        val f = insertar<FilaFoto>(accessToken, "evidencias", cuerpo.toString().toRequestBody(tipoJson), "id,etiqueta,ruta_archivo,tomada_en").firstOrNull()
            ?: throw ErrorApi(TipoErrorApi.OTRO, "Respuesta vacía")
        return aFoto(f) ?: throw ErrorApi(TipoErrorApi.OTRO, "Respuesta inesperada")
    }

    override suspend fun descargarFoto(accessToken: String, ruta: String): ByteArray {
        val pedido = Request.Builder().url("$base/storage/v1/object/authenticated/evidencias/$ruta")
            .headers(cabeceras(accessToken)).get().build()
        return ejecutar(pedido) { it.body?.bytes() ?: ByteArray(0) }
    }

    // ------------------------------------------------------------------ internos
    private fun aFoto(f: FilaFoto): Foto? {
        val etiqueta = f.etiqueta?.let { EtiquetaFoto.deClave(it) } ?: return null
        val cuando = runCatching { OffsetDateTime.parse(f.tomadaEn).toInstant() }.getOrNull() ?: return null
        return Foto(f.id, etiqueta, f.ruta, cuando)
    }

    private fun cabeceras(token: String, origen: Boolean = false) = okhttp3.Headers.Builder()
        .add("apikey", llave)
        .add("Authorization", "Bearer $token")
        .also { if (origen) it.add("x-origen", "app") }
        .build()

    private suspend inline fun <reified T> leer(token: String, tabla: String, vararg params: Pair<String, String>): List<T> {
        val url = "$base/rest/v1/$tabla".toHttpUrl().newBuilder().also { b -> params.forEach { (k, v) -> b.addQueryParameter(k, v) } }.build()
        val texto = ejecutar(Request.Builder().url(url).headers(cabeceras(token)).get().build()) { it.body?.string().orEmpty() }
        return decodificar(texto)
    }

    private suspend inline fun <reified T> insertar(token: String, tabla: String, cuerpo: RequestBody, columnas: String): List<T> {
        val url = "$base/rest/v1/$tabla".toHttpUrl().newBuilder().addQueryParameter("select", columnas).build()
        val pedido = Request.Builder().url(url).headers(cabeceras(token)).header("Prefer", "return=representation").post(cuerpo).build()
        return decodificar(ejecutar(pedido) { it.body?.string().orEmpty() })
    }

    private suspend fun modificar(token: String, tabla: String, filtro: String, cuerpo: JsonObject, origen: Boolean = false) {
        val (k, v) = filtro.split("=", limit = 2)
        val url = "$base/rest/v1/$tabla".toHttpUrl().newBuilder().addQueryParameter(k, v).build()
        // return=representation: si RLS no deja ver la fila, vuelve una lista vacía y se avisa en vez de «guardar» en vano.
        val pedido = Request.Builder().url(url).headers(cabeceras(token, origen)).header("Prefer", "return=representation")
            .patch(cuerpo.toString().toRequestBody(tipoJson)).build()
        val texto = ejecutar(pedido) { it.body?.string().orEmpty() }
        if (texto.trim() == "[]") throw ErrorApi(TipoErrorApi.OTRO, "No se encontró lo que se quería cambiar")
    }

    private inline fun <reified T> decodificar(texto: String): List<T> = try {
        json.decodeFromString<List<T>>(texto)
    } catch (e: Exception) {
        throw ErrorApi(TipoErrorApi.OTRO, "Respuesta inesperada", e)
    }

    private suspend fun <R> ejecutar(pedido: Request, leer: (Response) -> R): R = withContext(Dispatchers.IO) {
        try {
            http.newCall(pedido).execute().use {
                if (!it.isSuccessful) throw errorDe(it)
                leer(it)
            }
        } catch (e: IOException) {
            throw ErrorApi(TipoErrorApi.RED, "Sin conexión", e)
        }
    }

    private fun errorDe(r: Response): ErrorApi {
        if (r.code == 401) return ErrorApi(TipoErrorApi.SESION_CADUCADA)
        val texto = r.body?.string().orEmpty()
        val obj = runCatching { json.parseToJsonElement(texto).jsonObject }.getOrNull()
        val codigo = obj?.get("code")?.jsonPrimitive?.content
        val mensaje = obj?.get("message")?.jsonPrimitive?.content
        // RT001 = regla del negocio que escribimos en la base de datos; su mensaje ya está en español.
        return if (codigo == "RT001" && !mensaje.isNullOrBlank()) ErrorApi(TipoErrorApi.REGLA, mensaje) else ErrorApi(TipoErrorApi.OTRO, "HTTP ${r.code}")
    }
}
