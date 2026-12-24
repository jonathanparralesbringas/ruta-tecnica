# Manual del supervisor y del administrador

El panel web es donde se programa el trabajo y se revisa lo que hicieron los técnicos. Se abre en cualquier navegador.

> En modo de ejemplo (`VITE_MODO_DEMO=1`) el panel usa datos ficticios en memoria: sirve para practicar sin riesgo. Las capturas de este manual son de ese modo.

## 1. Entrar

Escribe tu correo y contraseña. Si te equivocas, el mensaje es el mismo para correo o contraseña incorrectos (así nadie puede averiguar qué cuentas existen). «¿Olvidaste tu contraseña?» te manda un enlace por correo.

![Pantalla de acceso](capturas/panel-01-acceso.png)

Los **técnicos no usan el panel**: si entran aquí, se les indica que usen la app del teléfono.

## 2. Órdenes de trabajo

En **Órdenes** ves todas las de tu empresa. Puedes buscar por número, cliente o sitio, y filtrar por estado, técnico, prioridad, cliente y fechas. «Limpiar filtros» vuelve a la lista completa.

![Lista de órdenes](capturas/panel-02-ordenes.png)

**Exportar a Excel** baja las órdenes que cumplen los filtros activos (no solo la página que ves), hasta 5000.

### Crear una orden

1. Pulsa **Nueva orden**.
2. Elige el **cliente** y luego el **sitio** (solo salen los de ese cliente).
3. Elige el tipo de servicio: de él sale el checklist que verá el técnico.
4. Elige prioridad, fecha y hora, y (opcional) un técnico. Si lo eliges, la orden nace «Asignada» y el técnico recibe una notificación; si no, queda «Pendiente».
5. Las observaciones son indicaciones para el técnico.

![Nueva orden](capturas/panel-03-nueva-orden.png)

### Asignar, reasignar y cancelar

Dentro de la orden puedes **asignar** o **reasignar** a otro técnico mientras no haya salido en camino, y **cancelar** con un motivo (obligatorio). Una orden cancelada o completada ya no se modifica. Si la reasignas o cancelas mientras el técnico estaba sin señal, su app no enviará lo que haya hecho: se lo avisa y lo conserva hasta que él decida.

## 3. Revisar una orden

![Detalle de una orden](capturas/panel-04-detalle-orden.png)

- **Datos y observaciones** de la orden.
- **Incidentes**: problemas que reportó el técnico (sin acceso, falta repuesto…). Pulsa **Marcar atendido** cuando los resuelvas.
- **Comentarios**: conversación con el técnico. Quien comenta avisa a la otra parte.
- **Trabajo en campo**: checklist con su resultado, notas, materiales, **fotos por etiqueta** (antes, durante, después) que se amplían al tocarlas, y la **firma** del cliente (o el motivo por el que no firmó).
- **Historial**: cada cambio con fecha, hora y quién lo hizo. Muestra la **distancia al sitio** al llegar y al terminar; si fue a más de 200 m aparece en rojo («fuera de rango»). Si el técnico estaba sin conexión, ves «Hecho sin conexión el … ; llegó al servidor después» con la hora real.
- **Descargar PDF**: el informe para entregar al cliente, con todo lo anterior.

## 4. Avisos

La campana (arriba a la derecha) cuenta lo nuevo: órdenes completadas, incidentes y comentarios. Al tocar un aviso se abre esa orden. «Marcar todos como leídos» la vacía.

![Avisos](capturas/panel-09-avisos.png)

## 5. Tablero

Elige un rango de fechas (máximo un año). Muestra órdenes por estado, **cumplimiento** (completadas el día previsto o antes), **tiempo promedio de atención** (desde que el técnico empieza hasta que termina) y órdenes por técnico. Las cifras salen de la base de datos: coinciden con las órdenes.

![Tablero](capturas/panel-05-tablero.png)

## 6. Mapa del día

Elige un día. Cada sitio con órdenes sale con el color de su estado; la «T» es la **última ubicación** que mandó cada técnico (al llegar o terminar una orden: la app no lo sigue todo el día, por batería y privacidad). Si algún sitio no tiene coordenadas, el mapa te lo dice; agrégalas en Clientes y sitios.

![Mapa del día](capturas/panel-06-mapa.png)

## 7. Clientes y sitios

Crea clientes y, dentro de cada uno, sus sitios (dirección, referencia, contacto y ubicación opcional). Cada cliente muestra su **historial de servicios**, que puedes acotar por sitio.

![Cliente](capturas/panel-08-cliente.png)

## 8. Solo para administradores

- **Tipos de servicio** con su checklist (qué pasos son obligatorios). El supervisor puede verlos pero no cambiarlos.
  ![Tipos de servicio](capturas/panel-11-servicios.png)
- **Usuarios**: crear técnicos y supervisores (la contraseña temporal se muestra **una sola vez**), cambiar roles y desactivar cuentas.
  ![Usuarios](capturas/panel-10-usuarios.png)

## Preguntas frecuentes

**¿Puedo borrar una orden?** No, a propósito: queda el historial. Se cancela con un motivo.
**¿Por qué no veo las fotos de otra empresa?** Cada empresa ve solo lo suyo; lo garantiza la base de datos, no solo la pantalla.
**El técnico dice que no le llegó la notificación.** Llega al abrir la app, al volver la señal y cada unos 15 minutos como máximo; no es instantánea.
