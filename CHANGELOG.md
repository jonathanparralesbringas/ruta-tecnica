# Cambios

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
