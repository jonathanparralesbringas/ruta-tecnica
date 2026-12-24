package pe.rutatecnica.app.red

import java.io.IOException
import java.time.Instant
import java.time.OffsetDateTime
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.OkHttpClient
import okhttp3.Request
import pe.rutatecnica.app.datos.EstadoOrden
import pe.rutatecnica.app.datos.OrdenAgenda
import pe.rutatecnica.app.datos.Prioridad
import pe.rutatecnica.app.datos.Sitio

/** Implementación real de [ApiOrdenes] sobre PostgREST (la API de tablas de Supabase). */
class ApiOrdenesHttp(
    url: String,
    private val llave: String,
    private val http: OkHttpClient = OkHttpClient(),
) : ApiOrdenes {
    private val base = url.trim().trimEnd('/')
    private val json = Json { ignoreUnknownKeys = true }

    @Serializable
    private data class FilaCliente(val nombre: String, val telefono: String? = null)

    @Serializable
    private data class FilaSitio(
        val nombre: String,
        val direccion: String? = null,
        val referencia: String? = null,
        val latitud: Double? = null,
        val longitud: Double? = null,
        @SerialName("contacto_nombre") val contactoNombre: String? = null,
        @SerialName("contacto_telefono") val contactoTelefono: String? = null,
    )

    @Serializable
    private data class FilaTipo(val nombre: String)

    @Serializable
    private data class FilaOrden(
        val id: String,
        val numero: Long,
        val estado: String,
        val prioridad: String,
        @SerialName("programada_para") val programadaPara: String,
        val descripcion: String? = null,
        val observaciones: String? = null,
        @SerialName("notas_tecnico") val notasTecnico: String? = null,
        @SerialName("motivo_sin_firma") val motivoSinFirma: String? = null,
        val clientes: FilaCliente? = null,
        val sitios: FilaSitio? = null,
        @SerialName("tipos_servicio") val tipo: FilaTipo? = null,
    )

    override suspend fun agenda(accessToken: String, desde: Instant, hasta: Instant): List<OrdenAgenda> {
        val url = "$base/rest/v1/ordenes".toHttpUrl().newBuilder()
            .addQueryParameter("select", COLUMNAS)
            .addQueryParameter("programada_para", "gte.$desde")
            .addQueryParameter("programada_para", "lt.$hasta")
            .addQueryParameter("order", "programada_para.asc,numero.asc")
            .build()
        val pedido = Request.Builder().url(url)
            .header("apikey", llave)
            .header("Authorization", "Bearer $accessToken")
            .get().build()
        val cuerpo = withContext(Dispatchers.IO) {
            try {
                http.newCall(pedido).execute().use {
                    if (it.code == 401) throw ErrorApi(TipoErrorApi.SESION_CADUCADA)
                    if (!it.isSuccessful) throw ErrorApi(TipoErrorApi.OTRO, "HTTP ${it.code}")
                    it.body?.string().orEmpty()
                }
            } catch (e: IOException) {
                throw ErrorApi(TipoErrorApi.RED, "Sin conexión", e)
            }
        }
        val filas = try {
            json.decodeFromString<List<FilaOrden>>(cuerpo)
        } catch (e: Exception) {
            throw ErrorApi(TipoErrorApi.OTRO, "Respuesta inesperada", e)
        }
        // Una fila que no se entiende (estado nuevo, sin sitio…) se omite en vez de romper toda la agenda.
        return filas.mapNotNull { runCatching { aOrden(it) }.getOrNull() }
    }

    private fun aOrden(f: FilaOrden): OrdenAgenda {
        val s = f.sitios ?: error("orden sin sitio")
        val c = f.clientes ?: error("orden sin cliente")
        return OrdenAgenda(
            id = f.id,
            numero = f.numero,
            estado = EstadoOrden.deClave(f.estado) ?: error("estado desconocido"),
            prioridad = Prioridad.deClave(f.prioridad) ?: error("prioridad desconocida"),
            programadaPara = OffsetDateTime.parse(f.programadaPara).toInstant(),
            descripcion = f.descripcion,
            observaciones = f.observaciones,
            clienteNombre = c.nombre,
            clienteTelefono = c.telefono,
            sitio = Sitio(s.nombre, s.direccion, s.referencia, s.latitud, s.longitud, s.contactoNombre, s.contactoTelefono),
            tipoServicio = f.tipo?.nombre,
            notasTecnico = f.notasTecnico,
            motivoSinFirma = f.motivoSinFirma,
        )
    }

    private companion object {
        const val COLUMNAS =
            "id,numero,estado,prioridad,programada_para,descripcion,observaciones,notas_tecnico,motivo_sin_firma," +
                "clientes(nombre,telefono)," +
                "sitios(nombre,direccion,referencia,latitud,longitud,contacto_nombre,contacto_telefono)," +
                "tipos_servicio(nombre)"
    }
}
