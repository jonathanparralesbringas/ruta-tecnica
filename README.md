# Ruta Técnica

App móvil y panel web para empresas de servicios en campo (internet, mantenimiento, aire acondicionado, ascensores): el supervisor programa y asigna órdenes, el técnico las ejecuta con checklist, fotos y firma del cliente, **incluso sin internet**.

> Proyecto de portafolio con datos ficticios. Plan completo (épicas, sprints e historias): `../Sprints y Epicas - App de Tecnicos.xlsx`.

## Estado

Sprint 1 de 10 · Cimientos: repositorio, integración continua, modelo de datos, sistema de diseño e inicio de sesión.

## Estructura

| Carpeta         | Contenido                                                                 |
| --------------- | ------------------------------------------------------------------------- |
| `apps/mobile`   | App del técnico (React + TypeScript + Vite, empaquetada con Capacitor)    |
| `apps/panel`    | Panel web del supervisor y el administrador                               |
| `packages/core` | Lógica compartida: sesión, roles, validaciones, conexión con Supabase     |
| `packages/ui`   | Sistema de diseño: tokens, componentes y pantalla de acceso               |
| `supabase`      | Migraciones SQL del modelo de datos                                       |
| `tests/db`      | Pruebas del modelo de datos sobre un PostgreSQL real (PGlite), sin Docker |
| `docs`          | Decisiones de diseño y arquitectura                                       |

## Cómo ejecutarlo

Requisitos: Node 20 o superior.

```powershell
npm install
copy .env.example apps\mobile\.env.local
copy .env.example apps\panel\.env.local
npm run dev:mobile   # http://localhost:5173
npm run dev:panel    # http://localhost:5174
```

Con `VITE_MODO_DEMO=1` (por defecto en `.env.example`) todo funciona sin servidor, con usuarios ficticios en memoria: `tecnico@`, `supervisor@` y `admin@` `demo.rutatecnica.test`. La contraseña de ejemplo está en `packages/core/src/auth-demo.ts`.

Para usar Supabase de verdad: crea un proyecto, aplica `supabase/migrations/*.sql`, completa `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`, y crea los usuarios de ejemplo con `scripts/seed-demo-users.mjs`.

## Calidad

```powershell
npm run check   # estilo, tipos, pruebas y compilación, igual que la integración continua
```

## Decisiones principales

- **Seguridad por defecto:** todas las tablas tienen RLS activado y sin políticas; el acceso se abre de forma explícita por rol (Sprint 2).
- **Un solo mensaje de error de acceso** para correo o contraseña incorrectos, para no revelar qué cuentas existen.
- **Contraste AA verificado por pruebas** sobre los colores del sistema de diseño.
- Más en [`docs/`](docs/).
