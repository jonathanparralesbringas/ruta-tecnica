# Revisión de seguridad (Sprint 10)

Qué se revisó, qué se encontró y qué quedó.

## Resultado

| Punto                                   | Resultado                                                                                                                                                           |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Llaves y contraseñas en el repositorio  | Ninguna. Solo está la llave _publicable_ de Supabase (pública por diseño) y la clave del **modo de ejemplo**, que funciona sin servidor. La CI lo vuelve a revisar. |
| Permisos de Android                     | Los mínimos: internet, estado de red, ubicación (solo al llegar y terminar) y avisos. **Sin** permiso de cámara (usa la app de cámara).                             |
| Copia de seguridad y tráfico sin cifrar | `allowBackup=false` y `usesCleartextTraffic=false`.                                                                                                                 |
| Datos sensibles en el teléfono          | La sesión se guarda cifrada (`security-crypto`); lo pendiente de enviar vive en la carpeta privada de la app.                                                       |
| Entradas                                | Validadas en la app, en el panel y, lo que importa, en la base de datos (largos, estados, rangos de fecha, rutas de archivo).                                       |
| Dependencias npm                        | 0 vulnerabilidades (`npm audit`).                                                                                                                                   |
| Dependencias Android (130 paquetes)     | 0 avisos conocidos (consulta a OSV de nombre y versión de cada paquete; no se envía nada del proyecto).                                                             |
| Permisos de la base de datos            | Endurecidos (ver abajo) y vigilados por una prueba que recorre todas las tablas y funciones.                                                                        |

## Hallazgos y qué se hizo

1. **El rol `authenticated` tenía permiso de borrar y vaciar todas las tablas.** Nada se podía borrar porque ninguna política lo permitía, pero un error futuro en una política habría abierto el borrado. La migración `…012_endurecer_permisos.sql` deja `DELETE` solo en las seis tablas donde la app borra de verdad (clientes, sitios, tipos de servicio y su checklist, pasos y materiales de la orden) y quita `TRUNCATE`, `REFERENCES` y `TRIGGER` de todas.
2. **Las funciones eran ejecutables por `anon` (visitantes sin sesión)** por el comportamiento normal de Postgres. La misma migración las cierra y cambia el valor por defecto para las funciones futuras.
3. **`exceljs` arrastraba dos dependencias con avisos** (`unzipper`, `uuid`) y no tenía arreglo sin retroceder de versión. Se reemplazó por `write-excel-file`, que solo escribe archivos (es lo único que hace el panel) y no trae esas dependencias.
4. **Herramientas de prueba con avisos** (`vitest`, `jsdom`, críticos solo al correr pruebas): se actualizaron y las 330 pruebas siguen pasando.

## Qué vigila de aquí en adelante

- `tests/db/permisos_matriz.test.ts`: toda tabla debe tener seguridad por fila; `anon` no puede nada; las funciones con permisos elevados fijan su `search_path`; solo ciertas tablas permiten borrar; otra empresa no ve ni escribe nada ajeno; un técnico no toca el trabajo de otro; bitácora, evidencias y comentarios no se editan ni se borran.
- La integración continua corre `npm audit` y busca llaves secretas en cada cambio.

## Lo que NO cubre esta revisión

- No es una auditoría externa ni una prueba de intrusión.
- Los avisos de dependencias de Android son los conocidos hoy; conviene repetir la consulta antes de cada entrega.
- Las cuentas demo del Supabase real deben tener una clave distinta de la del modo de ejemplo, que es pública y está en el historial de git. `scripts/seed-demo-users.mjs` rechaza la pública; en las cuentas creadas antes de esa regla hay que cambiarla a mano. En un uso real, estas cuentas se desactivan.
- El APK de depuración no está ofuscado; el de entrega (Sprint 11) se firma y se compila en modo _release_.
