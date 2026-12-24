# Documentación técnica

Para quien quiera entender cómo está hecho Ruta Técnica y por qué. El registro detallado de decisiones (una por una, con su justificación) está en [`arquitectura.md`](arquitectura.md); la revisión de seguridad, en [`seguridad.md`](seguridad.md).

## 1. Visión general

```mermaid
flowchart LR
  subgraph Teléfono
    A[App Android<br/>Kotlin + Compose]
    Q[(Cola local SQLite<br/>+ archivos)]
    A <--> Q
  end
  subgraph Navegador
    P[Panel web<br/>React + TypeScript]
  end
  subgraph Supabase
    API[API REST / Auth]
    DB[(PostgreSQL<br/>RLS + disparadores)]
    ST[(Storage<br/>evidencias)]
    EF[Función<br/>crear-usuario]
  end
  A -- HTTPS --> API
  P -- HTTPS --> API
  API --> DB
  A -- fotos y firma --> ST
  P -- enlaces firmados --> ST
  P -. solo admin .-> EF
```

| Pieza           | Tecnología                                                                | Responsabilidad                                                                 |
| --------------- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| App del técnico | Kotlin 2.2, Jetpack Compose, OkHttp, WorkManager, SQLite, security-crypto | Agenda, ejecución en campo, trabajo sin conexión                                |
| Panel           | React 19, TypeScript estricto, Vite, Leaflet, jsPDF, write-excel-file     | Programación, revisión, tablero, mapa, reportes                                 |
| `packages/core` | TypeScript                                                                | Sesión, validaciones, repositorio de datos (Supabase y modo demostración)       |
| `packages/ui`   | React                                                                     | Sistema de diseño (tokens, componentes, pantalla de acceso)                     |
| Base de datos   | PostgreSQL de Supabase                                                    | **Todas las reglas de negocio y de permisos**: RLS, disparadores, funciones RPC |

**Principio rector:** la interfaz ayuda, la base de datos decide. Cualquier cliente (la app, el panel, un script) pasa por las mismas reglas, así que un error en una pantalla no abre un hueco.

## 2. Modelo de datos

```mermaid
erDiagram
  empresas ||--o{ perfiles : tiene
  empresas ||--o{ clientes : tiene
  clientes ||--o{ sitios : tiene
  tipos_servicio ||--o{ tipo_servicio_pasos : define
  clientes ||--o{ ordenes : solicita
  sitios ||--o{ ordenes : "se hace en"
  tipos_servicio ||--o{ ordenes : "es de tipo"
  perfiles ||--o{ ordenes : "técnico asignado"
  ordenes ||--o{ orden_pasos : checklist
  ordenes ||--o{ orden_materiales : usa
  ordenes ||--o{ evidencias : "fotos y firma"
  ordenes ||--o{ eventos_orden : bitacora
  ordenes ||--o{ incidentes : reporta
  ordenes ||--o{ comentarios : conversa
  perfiles ||--o{ notificaciones : recibe
  ordenes ||--o{ notificaciones : origina
```

- **Todo cuelga de `empresas`**: casi cada tabla lleva `empresa_id` y las políticas lo comparan con la empresa de quien pregunta. Una empresa nunca ve a otra.
- **`ordenes`** es el centro. Estados: `pendiente → asignada → en_camino → en_ejecucion → completada`, con `cancelada` posible antes de completar. Los saltos permitidos y quién puede hacerlos los valida un disparador.
- **`eventos_orden`** es la bitácora: solo se agrega. Guarda quién, cuándo, desde dónde (app o panel), ubicación y distancia al sitio, y la hora real si el cambio se hizo sin conexión.
- **`evidencias`** (fotos y firmas) y **`comentarios`** tampoco se editan ni se borran. El archivo vive en Storage, bajo `empresa/orden/archivo`; la política de Storage exige esa ruta.
- **`notificaciones`** es la capa de avisos, independiente de cómo se entreguen (ver §4).

### Permisos por rol

| Rol           | Puede                                                                                              | No puede                                          |
| ------------- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| Técnico       | Ver y avanzar **sus** órdenes; checklist, notas, materiales, fotos, firma, incidentes, comentarios | Crear órdenes, tocar las de otros, cambiar su rol |
| Supervisor    | Todo lo operativo de **su empresa**: clientes, sitios, órdenes, asignar, cancelar, ver evidencias  | Definir tipos de servicio, gestionar usuarios     |
| Administrador | Lo del supervisor + tipos de servicio, usuarios (crear, rol, desactivar)                           | Salir de su empresa                               |
| Sin sesión    | Nada                                                                                               | Ejecutar ninguna función ni leer ninguna tabla    |

## 3. Reglas de negocio en la base de datos

| Regla                                                                             | Dónde vive                                    |
| --------------------------------------------------------------------------------- | --------------------------------------------- |
| Transiciones de estado válidas y quién las hace                                   | Disparador sobre `ordenes`                    |
| Checklist, notas, materiales y fotos solo con la orden «en ejecución»             | Políticas y disparadores                      |
| Completar exige pasos obligatorios hechos y firma **o** motivo de por qué no hay  | Disparador                                    |
| Máximo 10 fotos por orden; la ruta del archivo debe pertenecer a esa orden        | Restricciones y disparador                    |
| Ubicación al llegar/terminar, distancia al sitio, «fuera de rango» a más de 200 m | Disparador (lee cabeceras que manda la app)   |
| Hora real de lo hecho sin conexión (no futura, máximo 7 días atrás)               | Disparador (cabecera `x-ocurrio-en`)          |
| Avisos: asignar, reasignar, cancelar, completar, incidente, comentario            | Disparadores que escriben en `notificaciones` |
| Tablero: cumplimiento, tiempo promedio, por técnico (hora de Lima, máximo un año) | Función `tablero`                             |
| Mapa del día: sitios y última ubicación por técnico                               | Función `mapa_del_dia`                        |

Los errores de regla de negocio salen con código `RT001` y un mensaje en español que la app y el panel muestran tal cual.

## 4. Estrategia de sincronización (trabajo sin conexión)

```mermaid
sequenceDiagram
  participant T as Técnico
  participant A as App
  participant C as Cola local
  participant S as Supabase
  T->>A: marca un paso / toma una foto
  alt hay internet y nada pendiente de esa orden
    A->>S: envía directo
  else sin internet (o hay pendientes antes)
    A->>C: guarda la operación con su id y la hora real
    A-->>T: "por enviar"
  end
  Note over A,S: vuelve la señal / abre la app / cada ~15 min (WorkManager)
  A->>S: ¿sigue la orden asignada a mí y sin cancelar?
  alt sí
    loop en orden
      C->>S: envía la operación (mismo id)
      S-->>C: ok o "ya existía"
    end
  else cancelada o pasó a otro
    C-->>A: marca TODAS esas operaciones como rechazadas<br/>(el trabajo y los archivos se conservan)
  end
```

Garantías y cómo se logran:

- **No se pierde nada:** cada operación se guarda en SQLite antes de intentar enviarla; las fotos y firmas, como archivos en la carpeta privada de la app, que no se borran hasta que el servidor confirma.
- **No se duplica nada:** el **id lo elige el teléfono** (UUID). Si el envío se repite (se cortó la respuesta, se reinició la app), el servidor responde «ya existe» y se trata como éxito.
- **Se respeta el orden** dentro de cada orden: nada se adelanta a lo anterior. Un fallo de red detiene el envío sin gastar intentos; un rechazo de regla marca esa operación (y las que dependen de ella) como fallida sin bloquear otras órdenes.
- **Reintentos con espera creciente:** 30 s, 1 min, 2 min… hasta 15 min, máximo 6 intentos antes de pedir intervención del técnico.
- **Conflictos:** antes de enviar lo de una orden se consulta su estado. Si fue cancelada o reasignada **no se envía nada**, se avisa con un mensaje claro y el técnico decide descartar o reintentar. La regla es «avisar, no pisar».
- **Lectura sin conexión:** al sincronizar se guarda la agenda de hoy y los dos días siguientes con su checklist y materiales; sin red se muestra eso con lo pendiente superpuesto encima.

Pruebas: `ColaTest.kt` incluye un servidor falso que se corta antes o después de guardar para verificar estas garantías.

## 5. Avisos

La tabla `notificaciones` guarda _qué_ hay que avisar y a quién; cómo llega es otra capa:

- **Panel:** consulta cada 30 s y muestra la campana.
- **App:** WorkManager revisa al volver la señal, al abrir y cada ~15 min, y muestra notificaciones del teléfono.
- **Mejora futura:** Firebase Cloud Messaging para entrega instantánea. Solo cambia el reparto, no el modelo; requiere crear un proyecto de Firebase.

## 6. Estrategia de pruebas

| Capa               | Herramienta                                           | Qué cubre                                                                                 |
| ------------------ | ----------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Base de datos      | Vitest + PGlite (Postgres real, sin Docker)           | Migraciones, RLS, disparadores, funciones; **matriz de permisos** que recorre el catálogo |
| Recorrido completo | Vitest (PGlite) y `tests/e2e` (Supabase real, a mano) | Crear, asignar, ejecutar, completar, PDF                                                  |
| Núcleo y panel     | Vitest + Testing Library                              | Validaciones, repositorio demo, pantallas, PDF, Excel, mapa                               |
| App Android        | JUnit + MockWebServer                                 | API HTTP, cola, conflictos, cortes de internet, avisos                                    |
| Contraste          | Prueba sobre los tokens                               | Colores AA del sistema de diseño                                                          |

La integración continua (GitHub Actions) corre estilo, formato, tipos, pruebas, `npm audit`, búsqueda de llaves, compilación del panel y pruebas de Android con un APK de depuración.

## 7. Cómo se entrega

`docs/entrega.md` explica la firma del APK, los secretos de GitHub y cómo publicar una versión con una etiqueta (`git tag v1.0.0`).

## 8. Limitaciones conocidas

- Avisos no instantáneos (sin Firebase).
- Ubicación del técnico: solo al llegar y al terminar, no en vivo (decisión de batería y privacidad).
- Sin sobrescritura de conflictos: si una orden cambió mientras no había señal, el técnico no puede forzar el envío; habla con el supervisor.
- El APK de entrega no usa ofuscación (R8).
- Solo español, solo Android, una zona horaria (Lima) para el tablero.
