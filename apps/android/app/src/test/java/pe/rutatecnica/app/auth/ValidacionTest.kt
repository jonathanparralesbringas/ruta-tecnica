package pe.rutatecnica.app.auth

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class ValidacionTest {
    @Test fun `acepta un correo y una clave normales`() {
        assertNull(validarCredenciales("ana@empresa.pe", "secreta"))
    }

    @Test fun `ignora espacios alrededor del correo`() {
        assertNull(validarCredenciales("  ana@empresa.pe  ", "x"))
    }

    @Test fun `pide el correo si esta vacio`() {
        assertEquals(ErrorValidacion(Campo.CORREO, Mensajes.CORREO_VACIO), validarCredenciales("   ", "x"))
    }

    @Test fun `rechaza correos mal formados`() {
        for (malo in listOf("ana", "ana@", "ana@empresa", "@empresa.pe", "a na@empresa.pe", "ana@empresa.p")) {
            assertEquals("debía rechazar $malo", Campo.CORREO, validarCredenciales(malo, "x")?.campo)
        }
    }

    @Test fun `pide la clave si esta vacia`() {
        assertEquals(ErrorValidacion(Campo.CLAVE, Mensajes.CLAVE_VACIA), validarCredenciales("ana@empresa.pe", ""))
    }

    @Test fun `no recorta la clave y un espacio es un caracter valido`() {
        assertNull(validarCredenciales("ana@empresa.pe", " "))
    }

    @Test fun `revisa el correo antes que la clave`() {
        assertEquals(Campo.CORREO, validarCredenciales("", "")?.campo)
    }
}
