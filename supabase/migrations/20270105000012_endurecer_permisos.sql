-- Sprint 10 · Revisión de seguridad: permisos mínimos.
-- Hasta ahora `authenticated` tenía todos los permisos de tabla y solo RLS frenaba lo no permitido.
-- Se deja solo lo que la app usa, así un error futuro en una política no abre un borrado.

revoke delete, truncate, references, trigger on all tables in schema public from authenticated, anon;

-- Los únicos borrados que existen (y que tienen su propia política): catálogos y listas de la orden.
grant delete on public.clientes, public.sitios, public.tipos_servicio, public.tipo_servicio_pasos,
  public.orden_pasos, public.orden_materiales to authenticated;

-- Las funciones nacen ejecutables por cualquiera (PUBLIC) y por `anon`. Se cierra eso:
-- solo personas con sesión (y el servicio) las pueden llamar.
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated, service_role;
alter default privileges in schema public revoke execute on functions from public, anon;
