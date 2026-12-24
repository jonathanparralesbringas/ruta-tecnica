-- Ruta Técnica · La Edge Function `crear-usuario` usa la llave de servicio (rol service_role).
-- Igual que pasó con `authenticated` (migración 0002), los proyectos nuevos no le dan permisos
-- sobre las tablas por defecto. service_role se salta RLS, pero igual necesita los privilegios.
grant usage on schema public to service_role;
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
