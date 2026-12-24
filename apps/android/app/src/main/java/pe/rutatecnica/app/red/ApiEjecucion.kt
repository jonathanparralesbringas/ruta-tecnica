package pe.rutatecnica.app.red

import pe.rutatecnica.app.datos.EstadoOrden
import pe.rutatecnica.app.datos.EtiquetaFoto
import pe.rutatecnica.app.datos.Firma
import pe.rutatecnica.app.datos.Foto
import pe.rutatecnica.app.datos.Material
import pe.rutatecnica.app.datos.PasoOrden
import pe.rutatecnica.app.datos.ResultadoPaso
import pe.rutatecnica.app.ordenes.MotivoSinUbicacion
import pe.rutatecnica.app.ordenes.Ubicacion

/** Lo que el técnico hace en campo: avanzar la orden, marcar pasos, anotar y subir fotos. Lanza [ErrorApi]. */
interface ApiEjecucion {
    /**
     * [ubicacion] (o el [motivo] de no tenerla) viaja en cabeceras y la base de datos lo guarda en la bitácora,
     * junto con la distancia al sitio. Solo importa al llegar y al terminar.
     */
    suspend fun cambiarEstado(
        accessToken: String,
        ordenId: String,
        nuevo: EstadoOrden,
        ubicacion: Ubicacion? = null,
        motivo: MotivoSinUbicacion? = null,
    )
    suspend fun pasos(accessToken: String, ordenId: String): List<PasoOrden>
    suspend fun marcarPaso(accessToken: String, pasoId: String, resultado: ResultadoPaso, observacion: String?)
    suspend fun guardarNotas(accessToken: String, ordenId: String, notas: String?)
    suspend fun materiales(accessToken: String, ordenId: String): List<Material>
    /** [id] lo elige quien llama: si el envío se repite, el servidor lo reconoce y no duplica el material. */
    suspend fun agregarMaterial(accessToken: String, ordenId: String, nombre: String, cantidad: Double, unidad: String?, id: String? = null): Material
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
        /** Si se da, el archivo y el registro se llaman así y repetir el envío no duplica nada. */
        evidenciaId: String? = null,
    ): Foto

    suspend fun descargarFoto(accessToken: String, ruta: String): ByteArray

    /** La firma de la orden, o `null` si todavía no hay. */
    suspend fun firma(accessToken: String, ordenId: String): Firma?

    suspend fun subirFirma(accessToken: String, empresaId: String, ordenId: String, userId: String, firmante: String, png: ByteArray, evidenciaId: String? = null): Firma

    /** Por qué se completa sin firma; `null` lo borra. */
    /** El estado de la orden en el servidor, o `null` si no se ve. */
    suspend fun estado(accessToken: String, ordenId: String): EstadoOrden?

    suspend fun guardarMotivoSinFirma(accessToken: String, ordenId: String, motivo: String?)
}
