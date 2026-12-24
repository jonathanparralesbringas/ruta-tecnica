# Arquitectura (Sprint 2)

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

## Pendiente por diseñar

- Base local (Room) y cola de sincronización (Sprints 6 y 7).
- Almacenamiento de fotos y firmas (Supabase Storage) y sus políticas.
