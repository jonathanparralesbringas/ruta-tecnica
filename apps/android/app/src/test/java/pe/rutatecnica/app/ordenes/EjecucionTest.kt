package pe.rutatecnica.app.ordenes

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import pe.rutatecnica.app.datos.EstadoOrden
import pe.rutatecnica.app.datos.PasoOrden
import pe.rutatecnica.app.datos.ResultadoPaso

class EjecucionTest {
    private fun paso(obligatorio: Boolean, r: ResultadoPaso) = PasoOrden("p", 1, "Paso", obligatorio, r, null)

    @Test fun `el tecnico avanza de uno en uno sin saltarse estados`() {
        assertEquals(EstadoOrden.EN_CAMINO, Ejecucion.siguienteAccion(EstadoOrden.ASIGNADA)!!.destino)
        assertEquals(EstadoOrden.EN_EJECUCION, Ejecucion.siguienteAccion(EstadoOrden.EN_CAMINO)!!.destino)
        assertEquals(EstadoOrden.COMPLETADA, Ejecucion.siguienteAccion(EstadoOrden.EN_EJECUCION)!!.destino)
    }

    @Test fun `no hay siguiente accion en pendiente ni en estados finales`() {
        listOf(EstadoOrden.PENDIENTE, EstadoOrden.COMPLETADA, EstadoOrden.CANCELADA).forEach { assertNull(it.name, Ejecucion.siguienteAccion(it)) }
    }

    @Test fun `solo se registra con el trabajo en ejecucion`() {
        assertTrue(Ejecucion.puedeRegistrar(EstadoOrden.EN_EJECUCION))
        EstadoOrden.entries.filter { it != EstadoOrden.EN_EJECUCION }.forEach { assertFalse(it.name, Ejecucion.puedeRegistrar(it)) }
    }

    @Test fun `solo cuentan los pasos obligatorios sin resolver`() {
        val pasos = listOf(
            paso(true, ResultadoPaso.PENDIENTE),
            paso(false, ResultadoPaso.PENDIENTE),
            paso(true, ResultadoPaso.HECHO),
            paso(true, ResultadoPaso.NO_APLICA),
            paso(true, ResultadoPaso.CON_OBSERVACION),
        )
        assertEquals(1, Ejecucion.pendientesObligatorios(pasos).size)
    }

    @Test fun `la cantidad acepta coma o punto y rechaza lo invalido`() {
        assertEquals(2.0, Ejecucion.leerCantidad("2")!!, 0.0)
        assertEquals(2.5, Ejecucion.leerCantidad(" 2,5 ")!!, 0.0)
        assertEquals(0.25, Ejecucion.leerCantidad("0.25")!!, 0.0)
        listOf("", "0", "-1", "abc", "1e400", "NaN", "100000").forEach { assertNull(it, Ejecucion.leerCantidad(it)) }
    }
}
