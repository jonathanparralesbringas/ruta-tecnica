# Manual del técnico (app Android)

La app te muestra tu trabajo del día, te guía paso a paso y **sigue funcionando sin internet**: lo que hagas se guarda en el teléfono y se envía solo cuando vuelva la señal.

> Las capturas de pantalla del teléfono se agregan en `docs/capturas/movil-*.png` (ver la lista al final). Todo lo demás del manual ya está.

## 1. Instalar

1. Copia `ruta-tecnica-1.0.0.apk` al teléfono (por cable, correo o nube) o descárgalo de la sección «Releases» de GitHub.
2. Ábrelo. Android pedirá permiso para instalar apps de esta fuente: acéptalo solo para este archivo.
3. Abre **Ruta Técnica**. Necesita Android 8 o superior.

## 2. Entrar

Escribe el correo y la contraseña que te dio tu supervisor. La sesión queda guardada de forma cifrada: la próxima vez la app abre aunque no haya internet. «Cerrar sesión» está en la pantalla principal.

La primera vez te pregunta si puede **avisarte de órdenes nuevas**. Te conviene decir «Sí, avisarme».

## 3. Tu agenda

Verás las órdenes de **hoy y de los dos días siguientes**, por hora. Cada una muestra cliente, sitio, tipo de servicio, prioridad y estado. Toca una para abrirla. La agenda se guarda en el teléfono: puedes verla sin internet.

Arriba hay un indicador: **En línea**, **Sin conexión** o **Sincronizando**, y cuántos cambios están «por enviar». Tócalo para ver la lista, con **Enviar ahora**.

## 4. Hacer una orden

1. Abre la orden: ahí están la dirección, el contacto (puedes **llamar** al cliente y ver **cómo llegar** en el mapa) y las indicaciones del supervisor.
2. **Salí hacia el sitio** cuando salgas.
3. **Llegué e inicio el trabajo** cuando estés en el sitio. La app pide tu ubicación **solo en ese momento** y la compara con el sitio. Si estás a más de 200 m te pregunta si de verdad estás ahí; si continúas, queda marcado «fuera de rango». Si dices «Ahora no» al permiso, la orden sigue y queda anotado que no hubo ubicación.
4. Trabaja con estas tarjetas (se habilitan al llegar):
   - **Checklist**: marca cada paso como hecho, no aplica o con observación. Los obligatorios deben completarse.
   - **Fotos**: hasta 10 por orden, etiquetadas como antes, durante o después. Se comprimen solas.
   - **Materiales**: nombre, cantidad y unidad de lo que usaste.
   - **Notas del trabajo**: qué hiciste y qué encontraste. Toca «Guardar notas».
   - **Firma del cliente**: la hace con el dedo en el recuadro. Si no puede o no quiere, escribe el motivo.
5. **Terminé el trabajo**: la orden se completa. Si falta un paso obligatorio o la firma (o su motivo), la app te dice qué falta.

## 5. Sin internet

No tienes que hacer nada especial. Trabaja igual: cada cambio se guarda en una cola ordenada en el teléfono, las fotos y la firma también. Verás «Sin conexión» y «N por enviar». Al volver la señal se envían solos, en orden y **sin duplicarse**, aunque la señal vaya y venga.

- Lo que escribiste sin internet aparece marcado «por enviar» (por ejemplo, tus comentarios).
- Si se queda algo sin enviar mucho tiempo, abre el indicador y toca **Enviar ahora**.
- Al cerrar sesión con cosas pendientes, la app te avisa para que no las pierdas.

### Si la orden cambió mientras no había señal

Si el supervisor **canceló** la orden o se la **pasó a otro técnico**, tu app no envía lo que hiciste en ella. El indicador suma «1 con problema» y, al abrirlo, el detalle dice, por ejemplo, «La orden #12 fue cancelada…». **Lo que hiciste sigue guardado** (fotos y firma incluidas). Tú decides: **Descartar** lo borra del teléfono; **Reintentar** lo vuelve a probar. Habla con tu supervisor antes de descartar.

## 6. Reportar un problema

Si no puedes entrar, falta algo o hay un riesgo: en la orden, **«Reportar un problema»**, cuenta qué pasó (mínimo 3 letras) y **Enviar aviso**. Funciona sin internet. El supervisor recibe un aviso y lo ve en la orden.

## 7. Comentarios

Al final de la orden puedes escribir al supervisor y leer sus respuestas. Lo que escribas sin internet sale como «Tú · por enviar».

## 8. Notificaciones

Te avisan cuando te **asignan**, **reasignan** o **cancelan** una orden, o cuando hay un comentario. Al tocar la notificación se abre esa orden. Llegan cuando abres la app, cuando vuelve la señal y como máximo cada unos 15 minutos; **no son instantáneas**.

## Problemas frecuentes

| Qué pasa                                        | Qué hacer                                                                                                                     |
| ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| «Tu sesión caducó»                              | Cierra sesión y entra otra vez; lo pendiente se conserva y se envía.                                                          |
| No me pide la ubicación                         | Ajustes de Android → Apps → Ruta Técnica → Permisos → Ubicación.                                                              |
| No llegan notificaciones                        | Ajustes de Android → Apps → Ruta Técnica → Notificaciones. En algunos teléfonos hay que quitar el ahorro de batería a la app. |
| No me deja pasar a «Llegué e inicio el trabajo» | Debe estar asignada a ti y no cancelada. Recarga la agenda.                                                                   |
| Dice «Con problema» en el indicador             | Mira la sección 5, «Si la orden cambió».                                                                                      |

## Capturas del teléfono por agregar

Toma estas capturas (botones de volumen + encendido) y guárdalas en `docs/capturas/` con estos nombres; después se enlazan en este manual:

| Archivo                  | Pantalla                                                   |
| ------------------------ | ---------------------------------------------------------- |
| `movil-01-acceso.png`    | Pantalla de acceso                                         |
| `movil-02-agenda.png`    | Agenda con el indicador «En línea»                         |
| `movil-03-orden.png`     | Detalle de una orden en ejecución con checklist            |
| `movil-04-firma.png`     | Firma del cliente                                          |
| `movil-05-sin-senal.png` | Indicador «Sin conexión» con cambios por enviar            |
| `movil-06-problema.png`  | Orden con «Con problema» (cancelada mientras no había red) |
