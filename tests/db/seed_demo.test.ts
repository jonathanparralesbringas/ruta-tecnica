import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { comoUsuario, crearBase } from './ayuda';

let db: PGlite;
const q = async <T extends Record<string, unknown>>(sql: string) => (await db.query<T>(sql)).rows;
const SEMILLA = readFileSync(join(import.meta.dirname, '..', '..', 'supabase', 'seed.sql'), 'utf8');

const E1 = '10000000-0000-4000-8000-000000000001';
const ADMIN = 'a0000000-0000-4000-8000-000000000001';
const SUPER = 'a0000000-0000-4000-8000-000000000002';
const TEC = 'a0000000-0000-4000-8000-000000000003';

beforeAll(async () => {
  db = await crearBase();
  await db.exec(`
    insert into auth.users (id, email) values
      ('${ADMIN}','admin@demo.rutatecnica.test'),('${SUPER}','supervisor@demo.rutatecnica.test'),('${TEC}','tecnico@demo.rutatecnica.test');
    insert into empresas (id, nombre) values ('${E1}','Servicios Técnicos Demo');
    insert into perfiles (id, empresa_id, nombre_completo, rol) values
      ('${ADMIN}','${E1}','Marco Quispe','admin'),('${SUPER}','${E1}','Lucía Paredes','supervisor'),('${TEC}','${E1}','Carlos Mendoza','tecnico');
  `);
  await db.exec(SEMILLA);
});
afterAll(async () => {
  await db?.close();
});

const cuenta = async (t: string) =>
  Number((await q<{ n: number }>(`select count(*)::int as n from ${t}`))[0]!.n);

describe('datos de demostración', () => {
  it('crea el catálogo y las diez órdenes en todos los estados', async () => {
    expect(await cuenta('clientes')).toBe(5);
    expect(await cuenta('sitios')).toBe(7);
    expect(await cuenta('tipos_servicio')).toBe(4);
    expect(await cuenta('ordenes')).toBe(10);
    const estados = await q<{ estado: string; n: number }>(
      `select estado, count(*)::int as n from ordenes group by 1 order by 1`,
    );
    expect(Object.fromEntries(estados.map((e) => [e.estado, e.n]))).toEqual({
      asignada: 3,
      cancelada: 1,
      completada: 3,
      en_ejecucion: 1,
      pendiente: 2,
    });
  });

  it('ejecutarla dos veces no duplica nada', async () => {
    await db.exec(SEMILLA);
    expect(await cuenta('ordenes')).toBe(10);
    expect(await cuenta('clientes')).toBe(5);
  });

  it('deja historia real: bitácora, materiales, incidente atendido y comentarios de las dos partes', async () => {
    expect(await cuenta('eventos_orden')).toBeGreaterThan(20);
    expect(await cuenta('orden_materiales')).toBe(5);
    expect(await q(`select 1 from incidentes where resuelto_en is not null`)).toHaveLength(1);
    expect(await cuenta('comentarios')).toBe(3);
    expect(
      (
        await q(
          `select 1 from notificaciones where usuario_id = '${TEC}' and tipo = 'orden_asignada'`,
        )
      ).length,
    ).toBeGreaterThanOrEqual(7);
  });

  it('el técnico ve su agenda y el tablero tiene cifras creíbles', async () => {
    const suyas = await comoUsuario(db, TEC, () =>
      q<{ n: number }>(`select count(*)::int as n from ordenes`),
    );
    expect(suyas[0]!.n).toBe(7); // las 7 con técnico; quedan fuera las 2 pendientes y la cancelada, que no tenían
    const t = await comoUsuario(db, SUPER, () =>
      q<{ t: { total: number; completadas: number; a_tiempo: number } }>(
        `select tablero((now() at time zone 'America/Lima')::date - 1, (now() at time zone 'America/Lima')::date + 3) as t`,
      ),
    );
    expect(t[0]!.t).toMatchObject({ total: 10, completadas: 3, a_tiempo: 2 });
  });

  it('el mapa avisa del sitio sin coordenadas', async () => {
    const hoy = (
      await q<{ d: string }>(`select (now() at time zone 'America/Lima')::date::text as d`)
    )[0]!.d;
    const m = await comoUsuario(db, SUPER, () =>
      q<{ m: { ordenes: unknown[]; sin_coordenadas: number } }>(
        `select mapa_del_dia('${hoy}') as m`,
      ),
    );
    expect(m[0]!.m.ordenes.length).toBeGreaterThanOrEqual(4);
    expect(m[0]!.m.sin_coordenadas).toBe(1);
  });
});
