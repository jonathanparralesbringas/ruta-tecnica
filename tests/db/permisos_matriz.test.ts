import type { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { comoUsuario, crearBase } from './ayuda';

/**
 * Red de seguridad de permisos: en vez de probar tabla por tabla a mano, recorre TODAS las tablas y funciones
 * que existan. Si mañana alguien agrega una tabla sin protección, estas pruebas fallan solas.
 */
let db: PGlite;
const como = <T>(id: string, f: () => Promise<T>) => comoUsuario(db, id, f);
const q = async <T extends Record<string, unknown>>(sql: string) => (await db.query<T>(sql)).rows;

const E1 = '10000000-0000-4000-8000-000000000001';
const E2 = '20000000-0000-4000-8000-000000000002';
const ADMIN = 'a0000000-0000-4000-8000-000000000001';
const SUPER = 'a0000000-0000-4000-8000-000000000002';
const TEC = 'a0000000-0000-4000-8000-000000000003';
const TEC2 = 'a0000000-0000-4000-8000-000000000004';
const ADMIN_E2 = 'b0000000-0000-4000-8000-000000000001';
const SUPER_E2 = 'b0000000-0000-4000-8000-000000000003';
const TEC_E2 = 'b0000000-0000-4000-8000-000000000002';
const C1 = 'c0000000-0000-4000-8000-000000000001';
const S1 = 'd0000000-0000-4000-8000-000000000001';
const CE2 = 'c0000000-0000-4000-8000-0000000000e2';
const SE2 = 'd0000000-0000-4000-8000-0000000000e2';

let orden1 = '';

beforeAll(async () => {
  db = await crearBase();
  await db.exec(`
    insert into auth.users (id, email) values
      ('${ADMIN}','a@x'),('${SUPER}','s@x'),('${TEC}','t@x'),('${TEC2}','t2@x'),
      ('${ADMIN_E2}','a2@x'),('${SUPER_E2}','s2@x'),('${TEC_E2}','te2@x');
    insert into empresas (id, nombre) values ('${E1}','Uno'),('${E2}','Dos');
    insert into perfiles (id, empresa_id, nombre_completo, rol) values
      ('${ADMIN}','${E1}','Admin','admin'),('${SUPER}','${E1}','Super','supervisor'),
      ('${TEC}','${E1}','Tecnico Uno','tecnico'),('${TEC2}','${E1}','Tecnico Dos','tecnico'),
      ('${ADMIN_E2}','${E2}','Admin Dos','admin'),('${SUPER_E2}','${E2}','Super Dos','supervisor'),
      ('${TEC_E2}','${E2}','Tecnico Dos E2','tecnico');
    insert into clientes (id, empresa_id, nombre) values ('${C1}','${E1}','Torre Centro'),('${CE2}','${E2}','Otra');
    insert into sitios (id, empresa_id, cliente_id, nombre, direccion, latitud, longitud) values
      ('${S1}','${E1}','${C1}','Sede','Av. 100',-12.04,-77.04),('${SE2}','${E2}','${CE2}','Sede 2','Av. 200',-12.1,-77.1);
  `);
  // Una empresa con actividad en TODAS las tablas de datos de trabajo, y otra con lo mínimo.
  const crear = async (jefe: string, c: string, s: string, tec: string) =>
    (
      await como(jefe, () =>
        q<{ id: string }>(
          `select crear_orden('${c}','${s}',null,'${tec}','normal','Revisar','2027-01-04 09:00-05') as id`,
        ),
      )
    )[0]!.id;
  orden1 = await crear(SUPER, C1, S1, TEC);
  await crear(SUPER_E2, CE2, SE2, TEC_E2); // la otra empresa también tiene su orden
  await como(TEC, () => db.exec(`update ordenes set estado='en_camino' where id='${orden1}'`));
  await como(TEC, () => db.exec(`update ordenes set estado='en_ejecucion' where id='${orden1}'`));
  await como(TEC, async () => {
    await db.exec(
      `insert into orden_materiales (orden_id, nombre, cantidad, unidad) values ('${orden1}','Cable',2,'u')`,
    );
    await db.exec(`insert into evidencias (empresa_id, orden_id, tipo, etiqueta, ruta_archivo, creada_por)
                   values ('${E1}','${orden1}','foto','antes','${E1}/${orden1}/a.jpg','${TEC}')`);
    await db.exec(
      `insert into incidentes (orden_id, motivo) values ('${orden1}','Sin acceso al tablero')`,
    );
    await db.exec(`insert into comentarios (orden_id, texto) values ('${orden1}','Voy en camino')`);
  });
});

afterAll(async () => {
  await db?.close();
});

describe('toda tabla nueva nace protegida', () => {
  it('todas las tablas de public tienen seguridad por fila activada', async () => {
    const sin = await q<{ t: string }>(
      `select c.relname as t from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity`,
    );
    expect(sin).toEqual([]);
  });

  it('un visitante sin sesión (anon) no tiene ningún permiso sobre tablas ni funciones', async () => {
    const tablas = await q<{ t: string }>(
      `select table_name as t from information_schema.role_table_grants
       where grantee = 'anon' and table_schema = 'public'`,
    );
    expect(tablas).toEqual([]);
    const funciones = await q<{ f: string }>(
      `select p.proname as f from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.prokind = 'f' and has_function_privilege('anon', p.oid, 'execute')`,
    );
    // las funciones de ayuda de disparadores no cuentan: no son llamables por la API (devuelven trigger)
    const llamables = [];
    for (const { f } of funciones) {
      const r = await q<{ t: string }>(
        `select pg_get_function_result(p.oid) as t from pg_proc p where p.proname = '${f}'`,
      );
      if (!r.every((x) => x.t === 'trigger')) llamables.push(f);
    }
    expect(llamables).toEqual([]);
  });

  it('las funciones con permisos elevados fijan su search_path (no se les puede colar otro esquema)', async () => {
    const sin = await q<{ f: string }>(
      `select p.proname as f from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.prosecdef
         and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')`,
    );
    expect(sin).toEqual([]);
  });

  it('un usuario autenticado solo puede borrar en las tablas donde la app borra de verdad', async () => {
    const con = await q<{ t: string; p: string }>(
      `select table_name as t, privilege_type as p from information_schema.role_table_grants
       where grantee = 'authenticated' and table_schema = 'public' and privilege_type in ('DELETE','TRUNCATE','REFERENCES','TRIGGER')`,
    );
    const permitidos = new Set([
      'clientes',
      'sitios',
      'tipos_servicio',
      'tipo_servicio_pasos',
      'orden_pasos',
      'orden_materiales',
    ]);
    expect(con.filter((x) => x.p !== 'DELETE' || !permitidos.has(x.t))).toEqual([]);
    // y cada tabla donde sí puede borrar tiene una política de borrado que decide qué filas
    const sinPolitica = await q<{ t: string }>(
      `select t from unnest(array['clientes','sitios','tipos_servicio','tipo_servicio_pasos','orden_pasos','orden_materiales']) t
       where not exists (select 1 from pg_policies where schemaname='public' and tablename = t and cmd in ('DELETE','ALL'))`,
    );
    expect(sinPolitica).toEqual([]);
  });
});

const TABLAS_CON_EMPRESA = [
  'ordenes',
  'clientes',
  'sitios',
  'evidencias',
  'eventos_orden',
  'incidentes',
  'comentarios',
  'notificaciones',
  'perfiles',
];

describe('otra empresa no ve nada de la empresa 1, sea quien sea', () => {
  const ajenos = [
    ['administrador', ADMIN_E2],
    ['supervisor', SUPER_E2],
    ['técnico', TEC_E2],
  ] as const;

  for (const [rol, usuario] of ajenos) {
    it(`el ${rol} de la otra empresa lee 0 filas de la empresa 1 en cada tabla`, async () => {
      for (const t of TABLAS_CON_EMPRESA) {
        const filas = await como(usuario, () =>
          q<{ n: number }>(`select count(*)::int as n from ${t} where empresa_id = '${E1}'`),
        );
        expect(filas[0]!.n, `${rol} ve filas de ${t}`).toBe(0);
      }
      for (const t of ['orden_materiales', 'orden_pasos']) {
        const filas = await como(usuario, () =>
          q<{ n: number }>(`select count(*)::int as n from ${t} where orden_id = '${orden1}'`),
        );
        expect(filas[0]!.n, `${rol} ve filas de ${t}`).toBe(0);
      }
    });

    it(`el ${rol} de la otra empresa no puede escribir en la empresa 1`, async () => {
      const intentos = [
        `update ordenes set descripcion = 'hackeada' where id = '${orden1}'`,
        `update clientes set nombre = 'x' where id = '${C1}'`,
        `update sitios set nombre = 'x' where id = '${S1}'`,
        `update incidentes set resuelto_en = now() where orden_id = '${orden1}'`,
        `update notificaciones set leida_en = now() where empresa_id = '${E1}'`,
        `update perfiles set rol = 'admin' where empresa_id = '${E1}'`,
      ];
      for (const sql of intentos) {
        await como(usuario, () => db.exec(sql).catch(() => undefined));
      }
      const intactos = await q<{ n: number }>(
        `select (select count(*) from ordenes where descripcion = 'hackeada')
              + (select count(*) from clientes where nombre = 'x')
              + (select count(*) from sitios where nombre = 'x')
              + (select count(*) from incidentes where resuelto_en is not null)
              + (select count(*) from notificaciones where leida_en is not null and empresa_id = '${E1}')
              + (select count(*) from perfiles where empresa_id = '${E1}' and rol = 'admin' and id <> '${ADMIN}') as n`,
      );
      expect(Number(intactos[0]!.n)).toBe(0);
      const inserciones = [
        `insert into comentarios (orden_id, texto) values ('${orden1}','intruso')`,
        `insert into incidentes (orden_id, motivo) values ('${orden1}','intruso')`,
        `insert into orden_materiales (orden_id, nombre, cantidad, unidad) values ('${orden1}','intruso',1,'u')`,
        `insert into evidencias (empresa_id, orden_id, tipo, etiqueta, ruta_archivo, creada_por)
           values ('${E1}','${orden1}','foto','antes','${E1}/${orden1}/z.jpg','${usuario}')`,
      ];
      for (const sql of inserciones)
        await expect(
          como(usuario, () => db.exec(sql)),
          sql,
        ).rejects.toThrow();
    });

    it(`el ${rol} de la otra empresa no puede llamar funciones sobre datos de la empresa 1`, async () => {
      const llamadas = [
        `select asignar_orden('${orden1}', '${TEC2}')`,
        `select cancelar_orden('${orden1}', 'Cancelada por intruso')`,
        `select tablero('2027-01-01','2027-01-31')`,
        `select mapa_del_dia('2027-01-04')`,
      ];
      for (const sql of llamadas) await como(usuario, () => db.exec(sql).catch(() => undefined));
      const estado = await q<{ estado: string }>(
        `select estado from ordenes where id = '${orden1}'`,
      );
      expect(estado[0]!.estado).toBe('en_ejecucion');
      const tab = await como(usuario, () =>
        q<{ t: { total: number } }>(`select tablero('2027-01-01','2027-01-31') as t`),
      );
      expect(tab[0]!.t.total).toBeLessThanOrEqual(1); // solo cuenta lo suyo (la orden de su empresa)
      const mapa = await como(usuario, () =>
        q<{ m: { ordenes: { id: string }[] } }>(`select mapa_del_dia('2027-01-04') as m`),
      );
      expect(mapa[0]!.m.ordenes.some((o) => o.id === orden1)).toBe(false);
    });
  }
});

describe('un técnico no ve ni toca el trabajo de otro técnico de su misma empresa', () => {
  it('lee 0 filas de la orden ajena en todas las tablas ligadas a la orden', async () => {
    for (const t of [
      'ordenes',
      'eventos_orden',
      'evidencias',
      'incidentes',
      'comentarios',
      'orden_materiales',
      'orden_pasos',
    ]) {
      const col = t === 'ordenes' ? 'id' : 'orden_id';
      const r = await como(TEC2, () =>
        q<{ n: number }>(`select count(*)::int as n from ${t} where ${col} = '${orden1}'`),
      );
      expect(r[0]!.n, t).toBe(0);
    }
  });

  it('no puede comentar, reportar ni cambiar el estado de la orden ajena', async () => {
    for (const sql of [
      `insert into comentarios (orden_id, texto) values ('${orden1}','metiche')`,
      `insert into incidentes (orden_id, motivo) values ('${orden1}','metiche')`,
      `insert into orden_materiales (orden_id, nombre, cantidad, unidad) values ('${orden1}','metiche',1,'u')`,
    ])
      await expect(
        como(TEC2, () => db.exec(sql)),
        sql,
      ).rejects.toThrow();
    await como(TEC2, () =>
      db.exec(`update ordenes set estado='completada' where id='${orden1}'`).catch(() => undefined),
    );
    expect(
      (await q<{ estado: string }>(`select estado from ordenes where id='${orden1}'`))[0]!.estado,
    ).toBe('en_ejecucion');
  });

  it('no lee los avisos de otra persona', async () => {
    const r = await como(TEC2, () =>
      q<{ n: number }>(
        `select count(*)::int as n from notificaciones where usuario_id <> '${TEC2}'`,
      ),
    );
    expect(r[0]!.n).toBe(0);
  });

  it('no puede marcarse como supervisor ni resolver incidentes', async () => {
    await como(TEC, () =>
      db.exec(`update perfiles set rol='supervisor' where id='${TEC}'`).catch(() => undefined),
    );
    expect((await q<{ rol: string }>(`select rol from perfiles where id='${TEC}'`))[0]!.rol).toBe(
      'tecnico',
    );
    await como(TEC, () =>
      db.exec(`update incidentes set resuelto_en = now()`).catch(() => undefined),
    );
    expect(await q(`select 1 from incidentes where resuelto_en is not null`)).toHaveLength(0);
  });
});

describe('lo que nadie puede cambiar nunca (bitácora, evidencias, comentarios)', () => {
  it.each(['eventos_orden', 'evidencias', 'comentarios'])(
    '%s no se edita ni se borra, ni el administrador',
    async (t) => {
      for (const quien of [ADMIN, SUPER, TEC]) {
        await como(quien, () => db.exec(`delete from ${t}`).catch(() => undefined));
      }
      expect((await q<{ n: number }>(`select count(*)::int as n from ${t}`))[0]!.n).toBeGreaterThan(
        0,
      );
      for (const quien of [ADMIN, SUPER, TEC]) {
        await expect(
          como(quien, () => db.exec(`update ${t} set creado_por_prueba = 1`)),
          t,
        ).rejects.toThrow();
      }
    },
  );
});
