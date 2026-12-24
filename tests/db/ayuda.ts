import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';

const CARPETA = join(import.meta.dirname, '..', '..', 'supabase', 'migrations');

/** Lo mínimo que Supabase ya trae y que las migraciones dan por hecho. */
export const ENTORNO_SUPABASE = `
  create schema if not exists auth;
  create table auth.users (id uuid primary key default gen_random_uuid(), email text);
  create or replace function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  do $$ begin
    if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if;
    if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if;
    if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role; end if;
  end $$;
  grant usage on schema public, auth to authenticated, anon;
  alter default privileges in schema public grant all on tables to authenticated;
  alter default privileges in schema public grant all on sequences to authenticated;
`;

/** Base limpia con todas las migraciones aplicadas, en orden. */
export async function crearBase(): Promise<PGlite> {
  const db = new PGlite();
  await db.exec(ENTORNO_SUPABASE);
  const archivos = readdirSync(CARPETA)
    .filter((f) => f.endsWith('.sql'))
    .sort();
  for (const a of archivos) await db.exec(readFileSync(join(CARPETA, a), 'utf8'));
  return db;
}

/** Ejecuta `consulta` como un usuario autenticado (o sin sesión si `userId` es null). */
export async function comoUsuario<T>(
  db: PGlite,
  userId: string | null,
  consulta: () => Promise<T>,
): Promise<T> {
  await db.exec(
    `set role authenticated; select set_config('request.jwt.claim.sub', '${userId ?? ''}', false);`,
  );
  try {
    return await consulta();
  } finally {
    await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`);
  }
}
