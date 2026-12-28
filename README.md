# Ruta Técnica

Gestión de servicios en campo para empresas de internet, mantenimiento, aire acondicionado o ascensores. El supervisor programa y asigna órdenes desde un **panel web**; el técnico las ejecuta desde una **app Android nativa** con checklist, fotos, ubicación y firma del cliente, **incluso sin internet**. Todo queda en una bitácora que no se puede alterar.

![Detalle de una orden en el panel](docs/capturas/panel-04-detalle-orden.png)

**[🌐 Probar el panel](https://ruta-tecnica.vercel.app)** · datos ficticios; entra con «Probar como supervisor»

**[▶️ Ver el video (2:20)](https://github.com/JonanParrals/JonanParrals/blob/main/videos/Ruta-Tecnica.mp4)** · en español, con voz y subtítulos

> Proyecto de portafolio hecho como si fuera para una empresa. Todos los datos son ficticios.

## Estado: versión 1.0

Los 11 sprints del plan están construidos (`CHANGELOG.md` resume lo que hace la versión). El recorrido principal se probó en un teléfono real: iniciar sesión, ejecutar una orden completa y completar otra en modo avión que se envía al volver la señal. El resto está cubierto por las pruebas automáticas (ver [Calidad](#calidad)).

## Qué hace

| Rol           | Herramienta | Puede                                                                                                                                                          |
| ------------- | ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Técnico       | App Android | Ver su agenda, avanzar la orden, checklist, fotos, materiales, notas, firma, reportar problemas, comentar. Todo sin internet; se envía solo al volver la señal |
| Supervisor    | Panel web   | Clientes y sitios, crear/asignar/cancelar órdenes, ver lo hecho en campo, tablero, mapa del día, PDF por orden, Excel, historial por cliente                   |
| Administrador | Panel web   | Lo anterior + tipos de servicio con su checklist y gestión de usuarios                                                                                         |

## Lo más interesante técnicamente

- **Trabajo sin conexión de verdad:** cola local ordenada, ids generados en el teléfono (reenviar nunca duplica), reintentos con espera creciente y detección de conflictos (si la orden se canceló o cambió de técnico mientras no había señal, se avisa en vez de pisarla). Probado con cortes de internet simulados. → [`docs/documentacion-tecnica.md`](docs/documentacion-tecnica.md#4-estrategia-de-sincronización-trabajo-sin-conexión)
- **Seguridad en la base de datos, no en la pantalla:** RLS en todas las tablas y una prueba que recorre el catálogo entero comprobando que nadie ve ni toca lo que no debe (otra empresa, otro técnico, visitantes). → [`docs/seguridad.md`](docs/seguridad.md)
- **Reglas de negocio donde no se pueden saltar:** transiciones de estado, checklist obligatorio, firma o motivo, distancia al sitio y hora real, en disparadores de PostgreSQL con mensajes en español.
- **Pruebas sobre un PostgreSQL real sin Docker** (PGlite), más una prueba de punta a punta contra el Supabase real.
- **App nativa** con sesión cifrada (Keystore de Android) que abre sin internet.

## Documentación

| Documento                                                        | Para qué                                                  |
| ---------------------------------------------------------------- | --------------------------------------------------------- |
| [`docs/manual-tecnico.md`](docs/manual-tecnico.md)               | Guía del técnico (app), incluido el trabajo sin conexión  |
| [`docs/manual-supervisor.md`](docs/manual-supervisor.md)         | Guía del supervisor y administrador (panel), con capturas |
| [`docs/documentacion-tecnica.md`](docs/documentacion-tecnica.md) | Arquitectura, modelo de datos, sincronización, pruebas    |
| [`docs/arquitectura.md`](docs/arquitectura.md)                   | Las 60 decisiones de diseño y su justificación            |
| [`docs/seguridad.md`](docs/seguridad.md)                         | Revisión de seguridad                                     |
| [`docs/entrega.md`](docs/entrega.md)                             | Firmar y publicar el APK                                  |
| [`docs/demo.md`](docs/demo.md)                                   | Datos de demostración y cómo está hecho el video          |

## Estructura

| Carpeta         | Contenido                                                         |
| --------------- | ----------------------------------------------------------------- |
| `apps/android`  | App del técnico: Kotlin y Jetpack Compose                         |
| `apps/panel`    | Panel web: React, TypeScript, Vite                                |
| `packages/core` | Lógica compartida: sesión, roles, validaciones, acceso a Supabase |
| `packages/ui`   | Sistema de diseño: tokens, componentes y pantalla de acceso       |
| `supabase`      | Migraciones SQL, datos de demostración (`seed.sql`)               |
| `tests/db`      | Pruebas del modelo de datos sobre PostgreSQL real (PGlite)        |
| `tests/e2e`     | Recorrido completo contra un Supabase real (a mano)               |
| `docs`          | Manuales, documentación técnica, decisiones                       |

## Probarlo

**Panel sin instalar nada de servidor** (Node 20 o superior):

```powershell
npm install
copy .env.example apps\panel\.env.local
npm run dev:panel    # http://localhost:5174
```

Con `VITE_MODO_DEMO=1` (por defecto en `.env.example`) funciona con datos ficticios en memoria. Usuarios: `tecnico@`, `supervisor@` y `admin@` `demo.rutatecnica.test`; se entra con los botones «Probar como…» o con la contraseña de `packages/core/src/auth-demo.ts`, que solo sirve en este modo.

**Con Supabase de verdad:** crea un proyecto, aplica `supabase/migrations/*.sql` en orden, crea los usuarios con `node scripts/seed-demo-users.mjs` (te pide una contraseña propia en `DEMO_PASSWORD`), carga `supabase/seed.sql`, deja `VITE_MODO_DEMO` vacío y completa `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`.

**App Android** (JDK 17 o superior y Android SDK):

```powershell
cd apps\android
copy supabase.properties.example supabase.properties   # URL y llave publicable
.\gradlew testDebugUnitTest
.\gradlew apkDePrueba -Psprint=11                      # apk\ruta-tecnica-sprint11-debug.apk
```

El APK firmado de cada versión se publica en la sección _Releases_ (ver [`docs/entrega.md`](docs/entrega.md)).

## Calidad

```powershell
npm run check   # estilo, tipos, pruebas y compilación, igual que la integración continua
```

Más de 330 pruebas web y de base de datos y 220 de la app Android; `npm audit` sin vulnerabilidades; la integración continua también busca llaves filtradas.
