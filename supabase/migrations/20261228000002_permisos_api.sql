-- Ruta Técnica · Permisos de la API de datos (Sprint 1)
-- Los proyectos nuevos de Supabase no otorgan permisos de tabla por defecto.
-- Se dan al rol `authenticated`; quien decide qué filas ve cada persona es RLS
-- (sin política, no se ve nada). El rol `anon` no recibe nada.
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
