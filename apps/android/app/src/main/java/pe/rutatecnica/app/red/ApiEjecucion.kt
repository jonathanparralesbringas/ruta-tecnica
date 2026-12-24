package pe.rutatecnica.app.red

import pe.rutatecnica.app.datos.EstadoOrden
import pe.rutatecnica.app.datos.EtiquetaFoto
import pe.rutatecnica.app.datos.Foto
import pe.rutatecnica.app.datos.Material
import pe.rutatecnica.app.datos.PasoOrden
import pe.rutatecnica.app.datos.ResultadoPaso

/** Lo que el técnico hace en campo: avanzar la orden, marcar pasos, anotar y subir fotos. Lanza [ErrorApi]. */
interface ApiEjecucion {
    suspend fun cambiarEstado(accessToken: String, ordenId: String, nuevo: EstadoOrden)
    suspend fun pasos(accessToken: String, ordenId: String): List<PasoOrden>
    suspend fun marcarPaso(accessToken: String, pasoId: String, resultado: ResultadoPaso, observacion: String?)
    suspend fun guardarNotas(accessToken: String, ordenId: String, notas: String?)
    suspend fun materiales(accessToken: String, ordenId: String): List<Material>
    suspend fun agregarMaterial(accessToken: String, ordenId: String, nombre: String, cantidad: Double, unidad: String?): Material
    suspend fun quitarMaterial(accessToken: String, materialId: String)
    suspend fun fotos(accessToken: String, ordenId: String): List<Foto>

    /** Sube el archivo y registra la evidencia. [userId] debe ser quien tiene la sesión. */
    suspend fun subirFoto(
        accessToken: String,
        empresaId: String,
        ordenId: String,
        userId: String,
        etiqueta: EtiquetaFoto,
        jpeg: ByteArray,
    ): Foto

    suspend fun descargarFoto(accessToken: String, ruta: String): ByteArray
}
