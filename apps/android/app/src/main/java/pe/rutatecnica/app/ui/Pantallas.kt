package pe.rutatecnica.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import pe.rutatecnica.app.auth.Campo as CampoForm
import pe.rutatecnica.app.datos.Sesion

@Composable
private fun Fondo(contenido: @Composable () -> Unit) {
    Box(Modifier.fillMaxSize().background(Color(Paleta.FONDO)).safeDrawingPadding()) { contenido() }
}

@Composable
fun PantallaCarga() {
    Fondo {
        Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { Logo() }
    }
}

@Composable
fun PantallaLogin(
    estado: EstadoLogin,
    alEntrar: (String, String) -> Unit,
    alEscribir: () -> Unit,
    alOlvide: () -> Unit = {},
) {
    var correo by rememberSaveable { mutableStateOf("") }
    var clave by remember { mutableStateOf("") }
    var verClave by remember { mutableStateOf(false) }
    val error = estado.error
    val errorCorreo = error?.takeIf { it.campo == CampoForm.CORREO }?.mensaje
    val errorClave = error?.takeIf { it.campo == CampoForm.CLAVE }?.mensaje
    val errorGeneral = error?.takeIf { it.campo == null }?.mensaje

    Fondo {
        Column(
            Modifier.fillMaxSize().imePadding().verticalScroll(rememberScrollState()).padding(horizontal = Espacio.e5, vertical = Espacio.e6),
            verticalArrangement = Arrangement.Center,
            horizontalAlignment = Alignment.Start,
        ) {
            Logo()
            Spacer(Modifier.height(Espacio.e6))
            Text("Inicia sesión", style = MaterialTheme.typography.headlineMedium, color = MaterialTheme.colorScheme.onBackground)
            Spacer(Modifier.height(Espacio.e1))
            Text(
                "Tus órdenes de trabajo, también sin internet.",
                style = MaterialTheme.typography.bodyLarge,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            Spacer(Modifier.height(Espacio.e5))
            Campo(
                valor = correo,
                alCambiar = { correo = it; alEscribir() },
                etiqueta = "Correo",
                error = errorCorreo,
                teclado = KeyboardType.Email,
            )
            Spacer(Modifier.height(Espacio.e3))
            Campo(
                valor = clave,
                alCambiar = { clave = it; alEscribir() },
                etiqueta = "Contraseña",
                error = errorClave,
                teclado = KeyboardType.Password,
                accion = ImeAction.Done,
                alAccion = { alEntrar(correo, clave) },
                transformacion = if (verClave) VisualTransformation.None else PasswordVisualTransformation(),
                final = {
                    BotonSuave(
                        texto = if (verClave) "Ocultar" else "Mostrar",
                        onClick = { verClave = !verClave },
                        descripcion = if (verClave) "Ocultar contraseña" else "Mostrar contraseña",
                    )
                },
            )
            if (errorGeneral != null) {
                Spacer(Modifier.height(Espacio.e3))
                Text(
                    errorGeneral,
                    color = Color(Paleta.PELIGRO_TINTA),
                    style = MaterialTheme.typography.bodyMedium,
                    modifier = Modifier
                        .background(Color(Paleta.PELIGRO_SUAVE), MaterialTheme.shapes.small)
                        .padding(Espacio.e3),
                )
            }
            Spacer(Modifier.height(Espacio.e5))
            BotonPrimario("Entrar", onClick = { alEntrar(correo, clave) }, cargando = estado.enviando)
            Spacer(Modifier.height(Espacio.e2))
            BotonSuave(texto = "¿Olvidaste tu contraseña?", onClick = alOlvide)
        }
    }
}

@Composable
fun PantallaRecuperar(estado: EstadoRecuperar, alPedir: (String) -> Unit, alVolver: () -> Unit) {
    var correo by rememberSaveable { mutableStateOf("") }
    Fondo {
        Column(
            Modifier.fillMaxSize().imePadding().verticalScroll(rememberScrollState()).padding(horizontal = Espacio.e5, vertical = Espacio.e6),
            verticalArrangement = Arrangement.Center,
            horizontalAlignment = Alignment.Start,
        ) {
            Logo()
            Spacer(Modifier.height(Espacio.e6))
            if (estado.enviado) {
                Text("Revisa tu correo", style = MaterialTheme.typography.headlineMedium, color = MaterialTheme.colorScheme.onBackground)
                Spacer(Modifier.height(Espacio.e2))
                Text(
                    "Si hay una cuenta con ese correo, te enviamos un enlace para crear una contraseña nueva. " +
                        "Puede tardar unos minutos; revisa también la carpeta de spam.",
                    style = MaterialTheme.typography.bodyLarge,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            } else {
                Text("Recuperar contraseña", style = MaterialTheme.typography.headlineMedium, color = MaterialTheme.colorScheme.onBackground)
                Spacer(Modifier.height(Espacio.e1))
                Text(
                    "Escribe tu correo y te enviaremos un enlace.",
                    style = MaterialTheme.typography.bodyLarge,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                Spacer(Modifier.height(Espacio.e5))
                Campo(
                    valor = correo,
                    alCambiar = { correo = it },
                    etiqueta = "Correo",
                    error = estado.error,
                    teclado = KeyboardType.Email,
                    accion = ImeAction.Done,
                    alAccion = { alPedir(correo) },
                )
                Spacer(Modifier.height(Espacio.e5))
                BotonPrimario("Enviar enlace", onClick = { alPedir(correo) }, cargando = estado.enviando)
            }
            Spacer(Modifier.height(Espacio.e2))
            BotonSuave(texto = "Volver a iniciar sesión", onClick = alVolver)
        }
    }
}

@Composable
fun PantallaInicio(sesion: Sesion, alSalir: () -> Unit) {
    val nombre = sesion.perfil.nombreCompleto.trim().substringBefore(' ')
    Fondo {
        Column(
            Modifier.fillMaxSize().padding(horizontal = Espacio.e5, vertical = Espacio.e6),
            verticalArrangement = Arrangement.spacedBy(Espacio.e4),
        ) {
            Logo()
            Spacer(Modifier.height(Espacio.e2))
            Tarjeta {
                Text("Hola, $nombre", style = MaterialTheme.typography.headlineMedium, color = MaterialTheme.colorScheme.onSurface)
                Spacer(Modifier.height(Espacio.e2))
                Etiqueta(sesion.perfil.rol.nombre)
                Spacer(Modifier.height(Espacio.e3))
                Text(
                    "Tu agenda del día llega en el Sprint 4.",
                    style = MaterialTheme.typography.bodyLarge,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
            BotonSecundario("Cerrar sesión", onClick = alSalir)
        }
    }
}
