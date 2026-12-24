# Arquitectura (Sprint 1)

```
apps/mobile ─┐                       ┌─ Supabase Auth
             ├─► @ruta/core ───────► ├─ PostgreSQL (RLS)
apps/panel ──┘      ▲                └─ (Storage, Edge Functions: sprints siguientes)
      │             │
      └─► @ruta/ui ─┘  (sin dependencia de core: recibe funciones por props)
```

## Decisiones

1. **Monorepo con workspaces de npm.** Las dos apps comparten reglas de negocio (`core`) y diseño (`ui`) sin publicar paquetes.
2. **`core` no depende de React.** El estado de sesión se expone con un almacén compatible con `useSyncExternalStore`; así la misma lógica sirve a las dos apps y a las pruebas.
3. **`ui` no conoce a `core`.** `LoginScreen` recibe `onEntrar`; las apps lo conectan. Esto mantiene el diseño reutilizable y fácil de probar.
4. **Servicio de autenticación como interfaz.** Hay dos implementaciones: Supabase y una de ejemplo en memoria (`VITE_MODO_DEMO=1`). Permite desarrollar y mostrar el proyecto sin servidor, y probar sin red.
5. **Seguridad por defecto.** RLS activado en todas las tablas desde la primera migración, sin políticas salvo leer el propio perfil. Una prueba falla si alguna tabla nueva queda sin RLS.
6. **Pruebas de base de datos sin Docker.** PGlite ejecuta las migraciones reales en un PostgreSQL embebido y simula `auth.uid()` y los roles de Supabase.
7. **Mensajes de acceso que no filtran información.** Correo inexistente y contraseña incorrecta devuelven el mismo texto.
8. **Usuario desactivado = sin acceso**, aunque su contraseña sea correcta; su historial se conserva.

## Pendiente por diseñar

- Políticas RLS por rol (Sprint 2).
- Base local y cola de sincronización (Sprints 5 y 6).
