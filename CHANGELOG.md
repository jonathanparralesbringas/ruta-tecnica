# Cambios

## 1.0.1

**App Android**

- Al escribir la contraseña, el teclado ya no tapa el botón «Entrar».
- El aviso «Sin conexión» decía que hacía falta internet para guardar; ahora dice lo que de verdad pasa: se guarda en el teléfono y se envía solo.
- Los cuadros de diálogo usan los colores de la app.

**Panel web**

- PDF de la orden: las líneas del historial con «→» salían ilegibles; también se protege de emojis y otros signos en los comentarios.
- PDF de la orden: el título de las fotos ya no queda solo al pie de la hoja, y el PDF funciona en el modo de ejemplo.
- El tablero tiene los mismos márgenes y campos de fecha que las demás páginas.
- En el modo de ejemplo se entra con un botón, sin escribir la contraseña.

## 1.0.0

Primera versión completa.

**Técnico (app Android)**

- Agenda de hoy y los dos días siguientes, que se puede ver sin internet.
- Avanzar la orden (en camino, en ejecución, completada) con ubicación al llegar y al terminar.
- Checklist, notas, materiales, hasta 10 fotos por orden y firma del cliente en pantalla.
- Todo lo hecho sin internet se guarda y se envía solo al volver la señal, sin duplicar.
- Aviso si una orden fue cancelada o cambió de técnico mientras no había señal.
- Notificaciones de órdenes nuevas, reportar un problema y comentarios con la coordinación.

**Supervisor y administrador (panel web)**

- Clientes, sitios, tipos de servicio con checklist y usuarios.
- Crear, asignar, reasignar y cancelar órdenes; historial completo de cada orden.
- Fotos, firma, ubicación y hora real de lo que hizo el técnico.
- Tablero de indicadores, mapa del día, campana de avisos e incidentes.
- PDF de la orden, exportar a Excel e historial por cliente.

**Calidad y seguridad**

- Permisos por rol verificados en la base de datos, con pruebas automáticas sobre todas las tablas.
- Pruebas de cortes de internet, de punta a punta y revisión de seguridad (`docs/seguridad.md`).
