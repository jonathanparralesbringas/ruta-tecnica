import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const CARPETA = join(import.meta.dirname, '..', '..', 'supabase', 'migrations');

/** Lo mínimo que Supabase ya trae y que las migraciones dan por hecho. */
const ENTORNO_SUPABASE = `
  create schema if not exists auth;
  create table auth.users (id uuid primary key default gen_random_uuid(), email text);
  create or replace function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  do $$ begin
    if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if;
    if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if;
  end $$;
  grant usage on schema public, auth to authenticated, anon;
  alter default privileges in schema public grant all on tables to authenticated;
  alter default privileges in schema public grant all on sequences to authenticated;
`;

let db: PGlite;

async function comoUsuario<T>(userId: string | null, consulta: () => Promise<T>): Promise<T> {
  await db.exec(
    `set role authenticated; select set_config('request.jwt.claim.sub', '${userId ?? ''}', false);`,
  );
  try {
    return await consulta();
  } finally {
    await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`);
  }
}

const EMPRESA = '11111111-1111-4111-8111-111111111111';
const OTRA_EMPRESA = '22222222-2222-4222-8222-222222222222';
const ANA = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const BETO = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

beforeAll(async () => {
  db = new PGlite();
  await db.exec(ENTORNO_SUPABASE);
  const archivos = readdirSync(CARPETA)
    .filter((f) => f.endsWith('.sql'))
    .sort();
  for (const a of archivos) await db.exec(readFileSync(join(CARPETA, a), 'utf8'));

  await db.exec(`
    insert into auth.users (id, email) values ('${ANA}', 'ana@empresa.pe'), ('${BETO}', 'beto@empresa.pe');
    insert into empresas (id, nombre) values ('${EMPRESA}', 'Servicios Lima'), ('${OTRA_EMPRESA}', 'Otra SAC');
    insert into perfiles (id, empresa_id, nombre_completo, rol) values
      ('${ANA}', '${EMPRESA}', 'Ana Ríos', 'tecnico'),
      ('${BETO}', '${EMPRESA}', 'Beto Salas', 'supervisor');
    insert into clientes (id, empresa_id, nombre) values ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', '${EMPRESA}', 'Edificio Torre Centro');
    insert into sitios (id, empresa_id, cliente_id, nombre, direccion, latitud, longitud) values
      ('dddddddd-dddd-4ddd-8ddd-dddddddddddd', '${EMPRESA}', 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'Sede principal', 'Av. Arequipa 123', -12.0464, -77.0428);
  `);
});

afterAll(async () => {
  await db.close();
});

describe('modelo de datos', () => {
  it('las migraciones se aplican en una base limpia y crean todas las tablas', async () => {
    const { rows } = await db.query<{ tablename: string }>(
      `select tablename from pg_tables where schemaname = 'public' order by 1`,
    );
    expect(rows.map((r) => r.tablename).sort()).toEqual(
      [
        'clientes',
        'empresas',
        'evidencias',
        'eventos_orden',
        'orden_pasos',
        'ordenes',
        'perfiles',
        'sitios',
        'tipo_servicio_pasos',
        'tipos_servicio',
      ].sort(),
    );
  });

  it('todas las tablas tienen seguridad por filas (RLS) activada', async () => {
    const { rows } = await db.query<{ tablename: string }>(
      `select c.relname as tablename from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity`,
    );
    expect(rows).toEqual([]);
  });

  it('los estados de la orden son los acordados', async () => {
    const { rows } = await db.query<{ e: string }>(
      `select unnest(enum_range(null::estado_orden))::text as e`,
    );
    expect(rows.map((r) => r.e)).toEqual([
      'pendiente',
      'asignada',
      'en_camino',
      'en_ejecucion',
      'completada',
      'cancelada',
    ]);
  });
});

describe('reglas de integridad', () => {
  const orden = (extra: string) => `
    insert into ordenes (empresa_id, cliente_id, sitio_id, programada_para ${extra.split('|')[0] ?? ''})
    values ('${EMPRESA}', 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', now() ${extra.split('|')[1] ?? ''})`;

  it('asigna un número correlativo único a cada orden', async () => {
    await db.exec(orden(''));
    await db.exec(orden(''));
    const { rows } = await db.query<{ numero: string }>(
      `select numero from ordenes order by numero`,
    );
    const n = rows.map((r) => Number(r.numero));
    expect(new Set(n).size).toBe(n.length);
    expect(n[1]! - n[0]!).toBe(1);
  });

  it('no permite una orden asignada sin técnico', async () => {
    await expect(db.exec(orden(", estado|, 'asignada'"))).rejects.toThrow(/check/i);
  });

  it('no permite marcar completada sin fecha de cierre', async () => {
    await expect(
      db.exec(orden(", estado, tecnico_id|, 'completada', '" + ANA + "'")),
    ).rejects.toThrow(/check/i);
  });

  it('una orden asignada con técnico sí se guarda y actualiza su fecha de cambio', async () => {
    await db.exec(orden(", estado, tecnico_id|, 'asignada', '" + ANA + "'"));
    const antes = await db.query<{ t: string }>(
      `select actualizado_en::text as t from ordenes where estado = 'asignada' limit 1`,
    );
    await new Promise((r) => setTimeout(r, 10));
    await db.exec(`update ordenes set prioridad = 'alta' where estado = 'asignada'`);
    const despues = await db.query<{ t: string }>(
      `select actualizado_en::text as t from ordenes where estado = 'asignada' limit 1`,
    );
    expect(despues.rows[0]!.t > antes.rows[0]!.t).toBe(true);
  });

  it('rechaza coordenadas fuera de rango o incompletas', async () => {
    const sitio = (lat: string, lon: string) =>
      `insert into sitios (empresa_id, cliente_id, nombre, direccion, latitud, longitud)
       values ('${EMPRESA}', 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'X', 'Y', ${lat}, ${lon})`;
    await expect(db.exec(sitio('95', '-77'))).rejects.toThrow(/check/i);
    await expect(db.exec(sitio('-12', 'null'))).rejects.toThrow(/check/i);
  });

  it('una firma no lleva etiqueta de foto', async () => {
    const { rows } = await db.query<{ id: string }>(`select id from ordenes limit 1`);
    await expect(
      db.exec(`insert into evidencias (empresa_id, orden_id, tipo, etiqueta, ruta_archivo)
               values ('${EMPRESA}', '${rows[0]!.id}', 'firma', 'antes', 'x.png')`),
    ).rejects.toThrow(/check/i);
  });
});

describe('seguridad por defecto (antes de las políticas del Sprint 2)', () => {
  it('un usuario autenticado solo puede leer su propio perfil', async () => {
    const filas = await comoUsuario(
      ANA,
      async () => (await db.query<{ id: string }>(`select id from perfiles`)).rows,
    );
    expect(filas.map((f) => f.id)).toEqual([ANA]);
  });

  it('sin sesión no se lee ningún perfil', async () => {
    const filas = await comoUsuario(
      null,
      async () => (await db.query(`select id from perfiles`)).rows,
    );
    expect(filas).toEqual([]);
  });

  it.each([
    'ordenes',
    'clientes',
    'sitios',
    'empresas',
    'evidencias',
    'eventos_orden',
    'tipos_servicio',
  ])('un técnico no puede leer la tabla %s', async (tabla) => {
    const filas = await comoUsuario(
      ANA,
      async () => (await db.query(`select * from ${tabla}`)).rows,
    );
    expect(filas).toEqual([]);
  });

  it('un técnico no puede crear ni modificar órdenes', async () => {
    await expect(
      comoUsuario(ANA, () =>
        db.exec(`insert into ordenes (empresa_id, cliente_id, sitio_id, programada_para)
                 values ('${EMPRESA}', 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', now())`),
      ),
    ).rejects.toThrow(/row-level security/i);
    const cambiadas = await comoUsuario(
      ANA,
      async () => (await db.query(`update ordenes set prioridad = 'urgente' returning id`)).rows,
    );
    expect(cambiadas).toEqual([]);
  });

  it('un técnico no puede cambiar su propio rol', async () => {
    const cambiadas = await comoUsuario(
      ANA,
      async () => (await db.query(`update perfiles set rol = 'admin' returning id`)).rows,
    );
    expect(cambiadas).toEqual([]);
  });
});
