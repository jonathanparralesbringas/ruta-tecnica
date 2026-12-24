# Ruta Técnica

App Android nativa (Kotlin) y panel web para empresas de servicios en campo (internet, mantenimiento, aire acondicionado, ascensores): el supervisor programa y asigna órdenes, el técnico las ejecuta con checklist, fotos y firma del cliente, **incluso sin internet**.

> Proyecto de portafolio con datos ficticios. Plan completo (épicas, sprints e historias): `../Sprints y Epicas - App de Tecnicos v2 (Kotlin).xlsx`.

## Estado

Sprint 10 de 11 · Calidad y seguridad: una prueba recorre todas las tablas y funciones para comprobar que nadie ve ni toca lo que no debe (otra empresa, otro técnico, visitantes sin sesión); un recorrido completo de punta a punta (crear, asignar, ejecutar con fotos y firma, completar, PDF) en la base de datos y contra el Supabase real; pruebas de cortes de internet en la app (envío cortado a mitad, respuesta perdida, reinicio, reenvíos) sin pérdida ni duplicados; y una revisión de seguridad con permisos de base de datos endurecidos (ver `docs/seguridad.md`). Antes, Sprint 9 · Reportes y mapa: el supervisor descarga el PDF de una orden (datos, checklist, materiales, fotos, firma e historial), exporta a Excel las órdenes con los filtros activos, ve el mapa del día (sitios coloreados por estado y última ubicación de cada técnico), consulta el historial de servicios de cada cliente y se escribe con el técnico en comentarios dentro de la orden (el técnico también desde la app, con o sin conexión). Antes, Sprint 8 · Avisos y tablero: el técnico recibe una notificación cuando le asignan, reasignan o cancelan una orden (y se abre esa orden al tocarla); si una orden cambió mientras no tenía conexión, la app no envía su trabajo sino que lo deja guardado con un aviso claro; puede reportar un problema (también sin conexión); el supervisor ve una campana de avisos (orden completada, incidente), los incidentes en la orden, la hora real de lo hecho sin conexión y un tablero de indicadores por rango de fechas. Antes, Sprint 7 · Trabajo sin conexión: lo que el técnico hace sin internet (estado, checklist, notas, materiales, fotos y firma) se guarda en el teléfono en una cola ordenada y se envía solo al volver la señal, sin duplicar y con reintentos; un indicador muestra «En línea / Sin conexión / Sincronizando» y cuántos cambios faltan (APK de prueba). Antes, Sprint 6 · Evidencias y base local: al llegar y al terminar la app registra la ubicación y la compara con el sitio (a más de 200 m queda «fuera de rango»); el cliente firma en la pantalla (o se anota por qué no); el panel muestra fotos por etiqueta, firma, hora y ubicación; y la agenda de hoy y los dos días siguientes queda guardada en el teléfono para verla sin internet (APK de prueba).

Cada sprint termina con un APK instalable que se prueba en un teléfono real (no en el emulador).

## Estructura

| Carpeta         | Contenido                                                                 |
| --------------- | ------------------------------------------------------------------------- |
| `apps/android`  | App del técnico: Android nativo con Kotlin y Jetpack Compose              |
| `apps/panel`    | Panel web del supervisor y el administrador                               |
| `packages/core` | Lógica compartida: sesión, roles, validaciones, conexión con Supabase     |
| `packages/ui`   | Sistema de diseño: tokens, componentes y pantalla de acceso               |
| `supabase`      | Migraciones SQL del modelo de datos                                       |
| `tests/db`      | Pruebas del modelo de datos sobre un PostgreSQL real (PGlite), sin Docker |
| `docs`          | Decisiones de diseño y arquitectura                                       |

## Cómo ejecutarlo

### Panel web (Node 20 o superior)

```powershell
npm install
copy .env.example apps\panel\.env.local
npm run dev:panel    # http://localhost:5174
```

Con `VITE_MODO_DEMO=1` (por defecto en `.env.example`) el panel funciona sin servidor, con usuarios ficticios en memoria. Para usar Supabase de verdad: aplica `supabase/migrations/*.sql` en orden, deja `VITE_MODO_DEMO` vacío y completa `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` (la llave pública).

### App Android (JDK 17 o superior y Android SDK)

```powershell
cd apps\android
copy supabase.properties.example supabase.properties   # y completa la URL y la llave pública
.\gradlew testDebugUnitTest                            # pruebas de unidad
.\gradlew apkDePrueba -Psprint=2                       # deja el APK en apk\ruta-tecnica-sprint2-debug.apk
```

Instala el APK en un teléfono real (por cable con `adb install -r`, o copiándolo al teléfono). La app es solo para el rol técnico.

Usuarios de ejemplo: `tecnico@`, `supervisor@` y `admin@` `demo.rutatecnica.test`; la contraseña de ejemplo está en `packages/core/src/auth-demo.ts`.

## Calidad

```powershell
npm run check   # estilo, tipos, pruebas y compilación, igual que la integración continua
```

## Decisiones principales

- **Seguridad en la base de datos, no en la interfaz:** RLS activado en todas las tablas y 27 políticas por rol (técnico, supervisor, administrador) probadas con 45 pruebas que intentan lo que cada rol _no_ debe poder. Un técnico solo ve y avanza sus órdenes; las evidencias y la bitácora no se editan ni se borran.
- **App nativa con sesión cifrada** (Keystore de Android) que abre sin internet; con internet confirma que la cuenta sigue activa.
- **Un solo mensaje de error de acceso** para correo o contraseña incorrectos, para no revelar qué cuentas existen.
- **Contraste AA verificado por pruebas** sobre los colores del sistema de diseño.
- Más en [`docs/`](docs/).
