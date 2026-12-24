package pe.rutatecnica.app.red

import java.io.IOException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.Response
import pe.rutatecnica.app.datos.Perfil
import pe.rutatecnica.app.datos.Rol

/** Implementación real: habla con la API REST de Supabase (Auth y PostgREST) con OkHttp. */
class ApiSupabaseHttp(
    url: String,
    private val llave: String,
    private val http: OkHttpClient = OkHttpClient(),
    private val ahora: () -> Long = { System.currentTimeMillis() / 1000 },
) : ApiSupabase {
    private val base = url.trim().trimEnd('/')
    private val json = Json { ignoreUnknownKeys = true }
    private val tipoJson = "application/json".toMediaType()

    @Serializable
    private data class RespuestaToken(
        @SerialName("access_token") val accessToken: String,
        @SerialName("refresh_token") val refreshToken: String,
        @SerialName("expires_in") val expiraEn: Long = 3600,
        val user: Usuario,
    )

    @Serializable
    private data class Usuario(val id: String, val email: String? = null)

    @Serializable
    private data class FilaPerfil(
        val id: String,
        @SerialName("empresa_id") val empresaId: String,
        @SerialName("nombre_completo") val nombreCompleto: String,
        val rol: String,
        val activo: Boolean,
    )

    override suspend fun iniciarSesion(email: String, clave: String): TokensAuth {
        val cuerpo = """{"email":${json.encodeToString(email)},"password":${json.encodeToString(clave)}}"""
        val r = ejecutar(pedido("/auth/v1/token?grant_type=password").post(cuerpo.toRequestBody(tipoJson)).build())
        r.use {
            return when {
                it.isSuccessful -> aTokens(it.texto())
                // Supabase responde 400 con "invalid_credentials" tanto si falla el correo como la clave.
                it.code == 400 || it.code == 401 || it.code == 422 -> throw ErrorApi(TipoErrorApi.CREDENCIALES)
                else -> throw ErrorApi(TipoErrorApi.OTRO, "HTTP ${it.code}")
            }
        }
    }

    override suspend fun refrescar(refreshToken: String): TokensAuth {
        val cuerpo = """{"refresh_token":${json.encodeToString(refreshToken)}}"""
        val r = ejecutar(pedido("/auth/v1/token?grant_type=refresh_token").post(cuerpo.toRequestBody(tipoJson)).build())
        r.use {
            return when {
                it.isSuccessful -> aTokens(it.texto())
                it.code in 400..403 -> throw ErrorApi(TipoErrorApi.SESION_CADUCADA)
                else -> throw ErrorApi(TipoErrorApi.OTRO, "HTTP ${it.code}")
            }
        }
    }

    override suspend fun leerPerfil(accessToken: String, userId: String): Perfil? {
        val url = "$base/rest/v1/perfiles".toHttpUrl().newBuilder()
            .addQueryParameter("select", "id,empresa_id,nombre_completo,rol,activo")
            .addQueryParameter("id", "eq.$userId")
            .build()
        val pedido = Request.Builder().url(url)
            .header("apikey", llave)
            .header("Authorization", "Bearer $accessToken")
            .get().build()
        ejecutar(pedido).use {
            if (it.code == 401) throw ErrorApi(TipoErrorApi.SESION_CADUCADA)
            if (!it.isSuccessful) throw ErrorApi(TipoErrorApi.OTRO, "HTTP ${it.code}")
            val filas = try {
                json.decodeFromString<List<FilaPerfil>>(it.texto())
            } catch (e: Exception) {
                throw ErrorApi(TipoErrorApi.OTRO, "Respuesta inesperada", e)
            }
            val fila = filas.firstOrNull() ?: return null
            val rol = Rol.deClave(fila.rol) ?: return null
            return Perfil(fila.id, fila.empresaId, fila.nombreCompleto, rol, fila.activo)
        }
    }

    override suspend fun cerrarSesion(accessToken: String) {
        val pedido = pedido("/auth/v1/logout")
            .header("Authorization", "Bearer $accessToken")
            .post("".toRequestBody(tipoJson)).build()
        // Si no hay red, igual se cierra la sesión localmente: aquí no hay nada más que hacer.
        runCatching { ejecutar(pedido).close() }
    }

    override suspend fun recuperarClave(email: String) {
        val cuerpo = """{"email":${json.encodeToString(email)}}"""
        ejecutar(pedido("/auth/v1/recover").post(cuerpo.toRequestBody(tipoJson)).build()).use {
            when {
                it.isSuccessful -> Unit
                it.code == 429 -> throw ErrorApi(TipoErrorApi.LIMITE)
                // El servidor rechaza la dirección en sí (p. ej. un dominio de ejemplo como .test).
                it.code == 400 && it.texto().contains("email_address_invalid") -> throw ErrorApi(TipoErrorApi.CORREO_INVALIDO)
                else -> throw ErrorApi(TipoErrorApi.OTRO, "HTTP ${it.code}")
            }
        }
    }

    private fun Response.texto(): String = body?.string().orEmpty()

    private fun pedido(ruta: String) = Request.Builder().url(base + ruta).header("apikey", llave)

    private fun aTokens(texto: String): TokensAuth {
        val t = try {
            json.decodeFromString<RespuestaToken>(texto)
        } catch (e: Exception) {
            throw ErrorApi(TipoErrorApi.OTRO, "Respuesta inesperada", e)
        }
        return TokensAuth(t.accessToken, t.refreshToken, ahora() + t.expiraEn, t.user.id, t.user.email.orEmpty())
    }

    private suspend fun ejecutar(pedido: Request): Response = withContext(Dispatchers.IO) {
        try {
            http.newCall(pedido).execute()
        } catch (e: IOException) {
            throw ErrorApi(TipoErrorApi.RED, "Sin conexión", e)
        }
    }
}
