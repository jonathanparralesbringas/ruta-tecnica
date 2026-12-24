# Sistema de diseño

## Principios

- **Cálido y sobrio.** Fondo crema, tarjetas blancas, texto en carbón. Un único color de acento por pantalla.
- **Sin saturar.** Nada de degradados ni sombras fuertes; el naranja se usa en la acción principal y en la selección activa.
- **Hecho para usar con una mano y con guantes.** Áreas táctiles de al menos 44 px (los botones miden 52 px).
- **El color nunca va solo.** Cada estado lleva también texto.

## Colores

| Uso                   | Token                 | Valor     |
| --------------------- | --------------------- | --------- |
| Fondo                 | `--rt-bg`             | `#FDF0E3` |
| Tarjeta               | `--rt-surface`        | `#FFFFFF` |
| Texto                 | `--rt-ink`            | `#24211E` |
| Texto secundario      | `--rt-ink-dim`        | `#6B6258` |
| Acción principal      | `--rt-primary`        | `#B35A12` |
| Adorno (nunca texto)  | `--rt-primary-bright` | `#D2761E` |
| Correcto / completado | `--rt-success`        | `#2E7D46` |
| Problema / urgente    | `--rt-danger`         | `#C93A2E` |

El naranja del botón es más oscuro que el de la referencia visual (`#D2761E`) a propósito: con texto blanco, `#D2761E` da 3.3:1 y no cumple AA; `#B35A12` da 4.8:1.

## Accesibilidad comprobada por pruebas

`packages/ui/src/tokens.test.ts` calcula el contraste de cada par de texto y fondo y falla si alguno baja de 4.5:1. También verifica que todas las variables usadas existan.

## Componentes

`Button`, `Field` (con mostrar/ocultar contraseña y errores vinculados al campo), `Card`, `StatusTag`, `Logo` y `LoginScreen`.
