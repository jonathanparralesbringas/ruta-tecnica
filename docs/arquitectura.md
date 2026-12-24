# Arquitectura (Sprint 6)

```
apps/android (Kotlin + Compose) ──── REST (Auth + PostgREST) ───┐
                                                                 ├─► Supabase: Auth + PostgreSQL (RLS por rol)
apps/panel (React) ─► @ruta/core ─► supabase-js ────────────────┘
      │                  ▲
      └─► @ruta/ui ──────┘  (sin dependencia de core: recibe funciones por props)
```

## Decisiones

1. **Monorepo.** El panel y los paquetes `core` y `ui` van en workspaces de npm; la app Android es un proyecto Gradle independiente en `apps/android`. La app móvil pasó de React + Capacitor a **Kotlin nativo** para tener control real sobre cámara, ubicación y trabajo sin conexión (Room y WorkManager).
2. **`core` no depende de React** (lo usa el panel). El estado de sesión se expone con un almacén compatible con `useSyncExternalStore`; así la misma lógica sirve a las dos apps y a las pruebas.
3. **`ui` no conoce a `core`.** `LoginScreen` recibe `onEntrar`; las apps lo conectan. Esto mantiene el diseño reutilizable y fácil de probar.
4. **Servicio de autenticación como interfaz.** Hay dos implementaciones: Supabase y una de ejemplo en memoria (`VITE_MODO_DEMO=1`). Permite desarrollar y mostrar el proyecto sin servidor, y probar sin red.
5. **Seguridad por defecto, políticas explícitas.** RLS activado en todas las tablas desde la primera migración; las políticas por rol llegan en la migración `…0003`. Una prueba falla si alguna tabla nueva queda sin RLS.
6. **Pruebas de base de datos sin Docker.** PGlite ejecuta las migraciones reales en un PostgreSQL embebido y simula `auth.uid()` y los roles de Supabase.
7. **Mensajes de acceso que no filtran información.** Correo inexistente y contraseña incorrecta devuelven el mismo texto.
8. **Usuario desactivado = sin acceso**, aunque su contraseña sea correcta; su historial se conserva.

9. **Quién puede qué se decide en la base de datos.** `mi_empresa()` y `mi_rol()` (SECURITY DEFINER, devuelven NULL si el usuario está inactivo) alimentan las políticas. Técnico: solo sus órdenes y el cliente/sitio de esas órdenes. Supervisor: todo lo de su empresa. Administrador: además usuarios y tipos de servicio. Nadie ve datos de otra empresa.
10. **Un técnico solo cambia el estado de su orden.** RLS decide qué filas; no puede limitar columnas, así que un disparador rechaza cualquier otro cambio (prioridad, técnico, cliente, fecha…). Lo mismo con los pasos del checklist: solo `resultado` y `observacion`.
11. **Evidencias y bitácora solo se agregan.** No hay política de edición ni de borrado, ni siquiera para el administrador; cada registro debe ir a nombre de quien lo crea.
12. **Permisos de la API.** Los proyectos nuevos de Supabase no dan permisos de tabla por defecto: la migración `…0002` los da a `authenticated` y RLS decide las filas. Las pruebas locales no pueden detectar este tipo de fallo, así que se verifica también contra un proyecto real.
13. **Cliente de Supabase detrás de una interfaz (Android).** `ApiSupabase` se implementa con OkHttp sobre la API REST (`ApiSupabaseHttp`); el resto de la app y las pruebas no dependen de la biblioteca. Si se cambia de cliente, solo cambia esa clase.
14. **La app abre sin internet.** La sesión (tokens y perfil) se guarda cifrada con el Keystore de Android. Al abrir, con red se confirma que la cuenta sigue activa; sin red se usa lo guardado. Un supervisor o administrador no puede usar la app del técnico.
15. **Se prueba en un teléfono real.** `./gradlew apkDePrueba` deja un APK por sprint; el emulador va lento y da falsa confianza.
16. **Operaciones de varios pasos, en una función de base de datos.** `crear_orden` (orden + checklist copiado + bitácora) y `crear_tipo_servicio` (tipo + pasos) se ejecutan como una sola transacción con los permisos de quien llama (`SECURITY INVOKER`): o se guarda todo o nada, y RLS sigue mandando.
17. **El checklist se copia a la orden.** Editar un tipo de servicio no cambia las órdenes ya creadas.
18. **Crear usuarios exige la llave de servicio, que nunca va al navegador.** Lo hace la Edge Function `crear-usuario`: valida el token, comprueba que quien llama es un administrador activo, crea la cuenta con una clave temporal aleatoria y el perfil en la empresa DEL ADMINISTRADOR (nunca la que mande el cliente); si el perfil falla, borra la cuenta. La lógica vive aparte (`logica.ts`) para probarla sin Deno. La clave temporal se muestra una sola vez y no se guarda. La llave `service_role` necesita permisos de tabla (migración `…0005`).
19. **Desactivar no borra.** Un usuario desactivado conserva su historial; las políticas le devuelven vacío en todo, aunque su token siga vivo hasta 1 hora.
20. **Capa de datos intercambiable.** `RepositorioDatos` (en `@ruta/core`) tiene una versión Supabase y otra en memoria para el modo de ejemplo; las validaciones son funciones puras compartidas.
21. **Recuperar contraseña sin revelar cuentas.** Se responde igual exista o no el correo. El enlace del correo necesita que en Supabase (Authentication → URL Configuration) la dirección del panel desplegado esté permitida; mientras el panel no esté publicado, solo se puede probar la parte de «pedir el enlace».

22. **Las transiciones de estado se validan en la base de datos.** `transicion_permitida(de, a, rol)` y un disparador rechazan lo inválido (error `RT001`, que la capa de datos convierte en un mensaje claro). Avanzar en campo (asignada → en camino → en ejecución → completada) puede hacerlo cualquiera con rol; cancelar, retroceder y reasignar, solo supervisor o administrador; completada y cancelada son finales. `@ruta/core` tiene una copia pura de la regla (`estados.ts`) para validar en pantalla, y una prueba por tabla de verdad en cada lado.
23. **La bitácora se escribe sola.** Un disparador registra cada cambio de estado y de técnico con quién, cuándo y desde dónde: el origen viaja en la cabecera `x-origen` (`panel` o `app`), y las coordenadas (Sprint 5) en `x-latitud` / `x-longitud`; el motivo de una cancelación, en una variable de la transacción. Así ningún cliente puede olvidarse de registrar, ni registrar de menos.
24. **Búsqueda en el servidor.** `buscar_ordenes` filtra por estado, técnico, prioridad, cliente, rango de fechas y texto (número, descripción, cliente, sitio, dirección), pagina y devuelve el total en la misma consulta; los comodines `%` y `_` del texto se buscan literales. RLS sigue mandando: un técnico solo busca entre las suyas.
25. **Reasignar = cambiar `tecnico_id`.** La orden desaparece de la agenda del anterior porque RLS solo deja ver las propias; no hay lógica extra en la app. Desasignar vuelve la orden a pendiente.
26. **Agenda por día en la zona del teléfono.** La app pide `[00:00, 00:00 del día siguiente)` calculado en la zona del dispositivo (no «+24 h», por los cambios de hora) y ordena por hora y número. Una orden que la app no entiende (estado nuevo) se omite en vez de romper toda la agenda.
27. **Token siempre vigente.** `ServicioAuth.tokenValido()` renueva el token un minuto antes de que caduque y lo guarda; la agenda lo pide en cada consulta. Sin red no borra la sesión.
28. **Llamar y navegar con Intents, sin permisos.** «Llamar» abre el marcador (`ACTION_DIAL`) con el número limpio; «Cómo llegar» usa `geo:` con coordenadas o, si el sitio no las tiene, con la dirección escrita; si ninguna app de mapas responde, abre el mapa en el navegador. Los textos se arman en `Contacto` (sin Android) y se prueban sin teléfono.

29. **El trabajo en campo solo se registra con la orden «en ejecución».** Pasos, notas, materiales y fotos los acepta la base de datos únicamente en ese estado (un supervisor puede corregir siempre). Así «Llegué e inicio» es un paso real y no un adorno, y nadie llena un checklist antes de llegar.
30. **No se completa con pasos obligatorios pendientes.** Lo exige el disparador de estado (error `RT001`, también para un supervisor); la app lo anticipa para avisar sin viajar al servidor. «No aplica» y «con observación» cuentan como resueltos; «con observación» exige escribir el texto.
31. **Errores de reglas con mensaje propio.** El código `RT001` (que ya usaba el flujo de estados) es la señal de «regla del negocio»: la app muestra tal cual su mensaje, escrito en español en la base de datos. Cualquier otro error del servidor se muestra con un texto neutro, para no filtrar detalles internos.
32. **Fotos en un bucket privado.** Supabase Storage, bucket `evidencias` (solo JPEG/PNG, máx. 5 MB), ruta `empresa/orden/archivo.jpg`. Las políticas de Storage comprueban que la orden sea visible para quien sube o lee; no hay política de editar ni borrar. La tabla `evidencias` limita a 10 fotos por orden, exige etiqueta y que la ruta sea de esa orden. Se sube primero el archivo y luego el registro: si falla lo segundo queda un archivo suelto inofensivo, nunca un registro que apunte a nada.
33. **La app comprime antes de subir.** Lado largo de 1600 px, JPEG al 80 %, respetando la orientación de la cámara (la decodificación reduce primero por potencias de 2 para no agotar la memoria). La cámara se abre con el contrato `TakePicture` y un `FileProvider`, por lo que la app no pide el permiso de cámara.
34. **Todavía requiere internet.** Estas operaciones llaman al servidor y fallan con un mensaje claro sin red; el trabajo sin conexión (base local y cola de sincronización) es el Sprint 7.
35. **La ubicación se compara en el servidor.** La app manda `x-latitud`/`x-longitud` (cabeceras, igual que `x-origen`) al llegar y al terminar; el disparador de bitácora calcula la distancia al sitio con `distancia_metros` (haversine, sin PostGIS) y guarda `distancia_m` y `fuera_de_rango` (> 200 m) en el evento. Así la regla no depende de que la app sea honesta ni de que esté actualizada. La app calcula lo mismo solo para avisar antes de enviar.
36. **Sin ubicación, el trabajo sigue.** Si el técnico niega el permiso o el GPS no responde (15 s), la orden avanza igual y el evento queda con `sin_ubicacion` y el motivo (`denegada` o `no_disponible`): bloquear el trabajo por un permiso castigaría al técnico, mientras que anotarlo le da al supervisor lo que necesita saber. El permiso se pide una sola vez, con una explicación previa.
37. **«Fuera de rango» se pregunta, no se impide.** El GPS falla bajo techo o en sótanos; la app muestra la distancia y deja continuar, y el supervisor ve la marca en el historial del panel.
38. **Completar exige firma o motivo.** El disparador de estado rechaza `completada` sin una evidencia `firma` ni `motivo_sin_firma` (texto no vacío). La firma es una sola por orden, lleva el nombre de quien firma (`firmante`) y es un PNG en el mismo bucket privado.
39. **Las evidencias se ven con direcciones temporales.** El panel pide `createSignedUrls` (1 hora) por cada archivo del bucket privado, una para ver y otra con `download`; la seguridad la sigue imponiendo la política de Storage, no el panel.
40. **Base local: SQLite directo, no Room.** Con AGP 9 (Kotlin integrado) Room/KSP arriesga el build, y lo que se guarda es poco y se consulta por un solo campo (la fecha). `AlmacenLocal` es una interfaz; `AlmacenSqlite` guarda cada orden y detalle como JSON junto a su fecha, y las pruebas usan una versión en memoria.
41. **Qué se guarda sin internet.** Hoy y los dos días siguientes: órdenes, checklist y materiales. Se renueva en segundo plano cada vez que la agenda se lee con internet (máx. una vez por minuto) y todo o nada: si algo falla a medias, la copia anterior no se toca. Sin internet, la agenda dice «Sin conexión · guardado a las HH:MM», y un día fuera de la copia avisa en vez de mostrarse vacío.
42. **La copia es del técnico que inició sesión.** Al cerrar sesión (o vencerse) se borra toda; así en un teléfono compartido no se ve la agenda ajena. Guardar cambios (pasos, notas, fotos) todavía exige internet: la cola de sincronización es el Sprint 7.

## Pendiente por diseñar

- Cola de sincronización y subida de fotos en segundo plano (Sprint 7).
