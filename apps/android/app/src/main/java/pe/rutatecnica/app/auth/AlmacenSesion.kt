package pe.rutatecnica.app.auth

import android.content.Context
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import pe.rutatecnica.app.datos.Perfil
import pe.rutatecnica.app.datos.Rol
import pe.rutatecnica.app.datos.SesionGuardada

/** Dónde se guarda la sesión en el teléfono. Es una interfaz para poder probar sin Android. */
interface AlmacenSesion {
    fun leer(): SesionGuardada?
    fun guardar(sesion: SesionGuardada)
    fun borrar()
}

/** Guarda la sesión cifrada (AES-256, con la llave en el Keystore de Android). */
class AlmacenSesionCifrado(contexto: Context) : AlmacenSesion {
    private val prefs by lazy {
        val llave = MasterKey.Builder(contexto).setKeyScheme(MasterKey.KeyScheme.AES256_GCM).build()
        EncryptedSharedPreferences.create(
            contexto,
            "sesion",
            llave,
            EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
            EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM,
        )
    }

    override fun leer(): SesionGuardada? = runCatching {
        val p = prefs
        val rol = Rol.deClave(p.getString("rol", null) ?: return null) ?: return null
        val userId = p.getString("user_id", null) ?: return null
        SesionGuardada(
            accessToken = p.getString("access", null) ?: return null,
            refreshToken = p.getString("refresh", null) ?: return null,
            caducaEn = p.getLong("caduca", 0),
            userId = userId,
            email = p.getString("email", "").orEmpty(),
            perfil = Perfil(
                id = userId,
                empresaId = p.getString("empresa", null) ?: return null,
                nombreCompleto = p.getString("nombre", "").orEmpty(),
                rol = rol,
                activo = p.getBoolean("activo", true),
            ),
        )
    }.getOrNull() // si el almacén cifrado se corrompió, se trata como "sin sesión"

    override fun guardar(sesion: SesionGuardada) {
        prefs.edit()
            .putString("access", sesion.accessToken)
            .putString("refresh", sesion.refreshToken)
            .putLong("caduca", sesion.caducaEn)
            .putString("user_id", sesion.userId)
            .putString("email", sesion.email)
            .putString("empresa", sesion.perfil.empresaId)
            .putString("nombre", sesion.perfil.nombreCompleto)
            .putString("rol", sesion.perfil.rol.clave)
            .putBoolean("activo", sesion.perfil.activo)
            .apply()
    }

    override fun borrar() {
        runCatching { prefs.edit().clear().apply() }
    }
}

/** Al borrarse la sesión (salir, o sesión vencida) avisa para que se borre también lo guardado de ese técnico. */
class AlmacenSesionConLimpieza(private val base: AlmacenSesion, private val alBorrar: () -> Unit) : AlmacenSesion {
    override fun leer() = base.leer()
    override fun guardar(sesion: SesionGuardada) = base.guardar(sesion)
    override fun borrar() {
        base.borrar()
        alBorrar()
    }
}
