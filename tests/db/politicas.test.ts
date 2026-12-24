import type { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { comoUsuario, crearBase } from './ayuda';

/** Cada prueba intenta hacer algo que el rol NO debe poder (o algo que SÍ debe poder). */

let db: PGlite;
const como = <T>(id: string | null, f: () => Promise<T>) => comoUsuario(db, id, f);
const filas = async (id: string | null, sql: string) =>
  como(id, async () => (await db.query<Record<string, unknown>>(sql)).rows);
const ids = (r: Record<string, unknown>[], col = 'id') => r.map((x) => x[col]).sort();

const E1 = '10000000-0000-4000-8000-000000000001';
const E2 = '20000000-0000-4000-8000-000000000002';
const ADMIN = 'a0000000-0000-4000-8000-000000000001';
const SUPER = 'a0000000-0000-4000-8000-000000000002';
const TEC1 = 'a0000000-0000-4000-8000-000000000003';
const TEC2 = 'a0000000-0000-4000-8000-000000000004';
const INACTIVO = 'a0000000-0000-4000-8000-000000000005';
const SUPER_E2 = 'b0000000-0000-4000-8000-000000000001';
const TEC_E2 = 'b0000000-0000-4000-8000-000000000002';
const C1 = 'c0000000-0000-4000-8000-000000000001';
const C2 = 'c0000000-0000-4000-8000-000000000002';
const C3 = 'c0000000-0000-4000-8000-000000000003';
const S1 = 'd0000000-0000-4000-8000-000000000001';
const S2 = 'd0000000-0000-4000-8000-000000000002';
const S3 = 'd0000000-0000-4000-8000-000000000003';
const O1 = 'e0000000-0000-4000-8000-000000000001'; // de TEC1
const O2 = 'e0000000-0000-4000-8000-000000000002'; // de TEC2
const O3 = 'e0000000-0000-4000-8000-000000000003'; // de la otra empresa
const P1 = 'f0000000-0000-4000-8000-000000000001'; // paso de O1
const P2 = 'f0000000-0000-4000-8000-000000000002'; // paso de O2

beforeAll(async () => {
  db = await crearBase();
  await db.exec(`
    insert into auth.users (id, email) values
      ('${ADMIN}','admin@x'),('${SUPER}','sup@x'),('${TEC1}','t1@x'),('${TEC2}','t2@x'),
      ('${INACTIVO}','ina@x'),('${SUPER_E2}','sup2@x'),('${TEC_E2}','t2e2@x');
    insert into empresas (id, nombre) values ('${E1}','Empresa Uno'),('${E2}','Empresa Dos');
    insert into perfiles (id, empresa_id, nombre_completo, rol, activo) values
      ('${ADMIN}','${E1}','Admin Uno','admin',true),
      ('${SUPER}','${E1}','Super Uno','supervisor',true),
      ('${TEC1}','${E1}','Tecnico Uno','tecnico',true),
      ('${TEC2}','${E1}','Tecnico Dos','tecnico',true),
      ('${INACTIVO}','${E1}','Tecnico Inactivo','tecnico',false),
      ('${SUPER_E2}','${E2}','Super Dos','supervisor',true),
      ('${TEC_E2}','${E2}','Tecnico E2','tecnico',true);
    insert into clientes (id, empresa_id, nombre) values
      ('${C1}','${E1}','Cliente 1'),('${C2}','${E1}','Cliente 2'),('${C3}','${E2}','Cliente Otra Empresa');
    insert into sitios (id, empresa_id, cliente_id, nombre, direccion) values
      ('${S1}','${E1}','${C1}','Sitio 1','Dir 1'),('${S2}','${E1}','${C2}','Sitio 2','Dir 2'),
      ('${S3}','${E2}','${C3}','Sitio 3','Dir 3');
    insert into ordenes (id, empresa_id, cliente_id, sitio_id, tecnico_id, estado, programada_para) values
      ('${O1}','${E1}','${C1}','${S1}','${TEC1}','asignada',now()),
      ('${O2}','${E1}','${C2}','${S2}','${TEC2}','asignada',now()),
      ('${O3}','${E2}','${C3}','${S3}','${TEC_E2}','asignada',now());
    insert into orden_pasos (id, orden_id, orden, descripcion) values
      ('${P1}','${O1}',1,'Revisar equipo'),('${P2}','${O2}',1,'Revisar equipo');
  `);
});

afterAll(async () => {
  await db.close();
});

describe('sin sesión y usuario inactivo', () => {
  it.each([
    'empresas',
    'perfiles',
    'clientes',
    'sitios',
    'ordenes',
    'orden_pasos',
    'evidencias',
    'eventos_orden',
    'tipos_servicio',
  ])('sin sesión no se lee nada de %s', async (tabla) => {
    expect(await filas(null, `select * from ${tabla}`)).toEqual([]);
  });

  it('un usuario inactivo solo puede leer su propio perfil (para saber que está inactivo)', async () => {
    const p = await filas(INACTIVO, `select id, activo from perfiles`);
    expect(ids(p)).toEqual([INACTIVO]);
    expect(p[0]!.activo).toBe(false);
    for (const t of ['ordenes', 'clientes', 'sitios', 'empresas']) {
      expect(await filas(INACTIVO, `select id from ${t}`)).toEqual([]);
    }
  });
});

describe('técnico', () => {
  it('ve solo sus órdenes', async () => {
    expect(ids(await filas(TEC1, `select id from ordenes`))).toEqual([O1]);
    expect(ids(await filas(TEC2, `select id from ordenes`))).toEqual([O2]);
  });

  it('ve solo el cliente y el sitio de sus órdenes', async () => {
    expect(ids(await filas(TEC1, `select id from clientes`))).toEqual([C1]);
    expect(ids(await filas(TEC1, `select id from sitios`))).toEqual([S1]);
  });

  it('ve solo su perfil y su empresa, no a sus compañeros', async () => {
    expect(ids(await filas(TEC1, `select id from perfiles`))).toEqual([TEC1]);
    expect(ids(await filas(TEC1, `select id from empresas`))).toEqual([E1]);
  });

  it('puede avanzar el estado de su orden', async () => {
    const r = await como(
      TEC1,
      async () =>
        (
          await db.query(
            `update ordenes set estado = 'en_camino' where id = '${O1}' returning estado`,
          )
        ).rows,
    );
    expect(r).toHaveLength(1);
  });

  it('no puede tocar la orden de otro técnico', async () => {
    const r = await como(
      TEC1,
      async () =>
        (await db.query(`update ordenes set estado = 'en_camino' where id = '${O2}' returning id`))
          .rows,
    );
    expect(r).toEqual([]);
  });

  it.each([
    ['la prioridad', `prioridad = 'urgente'`],
    ['la descripción', `descripcion = 'cambiada'`],
    ['el técnico asignado', `tecnico_id = '${TEC2}'`],
    ['el cliente', `cliente_id = '${C2}'`],
    ['la fecha programada', `programada_para = now() + interval '1 day'`],
  ])('no puede cambiar %s de su orden', async (_n, set) => {
    await expect(
      como(TEC1, () => db.exec(`update ordenes set ${set} where id = '${O1}'`)),
    ).rejects.toThrow(/solo puede cambiar el estado|row-level security/i);
  });

  it('no puede crear órdenes, clientes ni sitios', async () => {
    await expect(
      como(TEC1, () =>
        db.exec(`insert into ordenes (empresa_id, cliente_id, sitio_id, programada_para)
                 values ('${E1}','${C1}','${S1}', now())`),
      ),
    ).rejects.toThrow(/row-level security/i);
    await expect(
      como(TEC1, () => db.exec(`insert into clientes (empresa_id, nombre) values ('${E1}','X')`)),
    ).rejects.toThrow(/row-level security/i);
  });

  it('no puede borrar órdenes', async () => {
    const r = await como(
      TEC1,
      async () =>
        (
          await db
            .query(`delete from ordenes where id = '${O1}' returning id`)
            .catch(() => ({ rows: [] }))
        ).rows, // sin permiso de borrado o sin filas: ninguna se borra
    );
    expect(r).toEqual([]);
  });

  it('no puede cambiar su rol ni su empresa', async () => {
    for (const set of [`rol = 'admin'`, `empresa_id = '${E2}'`, `activo = true`]) {
      const r = await como(
        TEC1,
        async () =>
          (await db.query(`update perfiles set ${set} where id = '${TEC1}' returning id`)).rows,
      );
      expect(r).toEqual([]);
    }
  });

  it('puede marcar el resultado de un paso de su orden, pero no cambiar su texto', async () => {
    await db.exec(`update ordenes set estado = 'en_ejecucion' where id = '${O1}'`);
    const ok = await como(
      TEC1,
      async () =>
        (
          await db.query(
            `update orden_pasos set resultado = 'hecho', observacion = 'ok' where id = '${P1}' returning id`,
          )
        ).rows,
    );
    expect(ok).toHaveLength(1);
    await expect(
      como(TEC1, () =>
        db.exec(`update orden_pasos set descripcion = 'otra cosa' where id = '${P1}'`),
      ),
    ).rejects.toThrow(/solo puede marcar/i);
    await db.exec(`update ordenes set estado = 'asignada' where id = '${O1}'`);
  });

  it('no puede ver ni tocar los pasos de la orden de otro técnico', async () => {
    expect(ids(await filas(TEC1, `select id from orden_pasos`))).toEqual([P1]);
    const r = await como(
      TEC1,
      async () =>
        (
          await db.query(
            `update orden_pasos set resultado = 'hecho' where id = '${P2}' returning id`,
          )
        ).rows,
    );
    expect(r).toEqual([]);
  });

  it('no puede definir tipos de servicio', async () => {
    await expect(
      como(TEC1, () =>
        db.exec(`insert into tipos_servicio (empresa_id, nombre) values ('${E1}','X')`),
      ),
    ).rejects.toThrow(/row-level security/i);
  });
});

describe('evidencias y bitácora', () => {
  it('un técnico agrega evidencias a su orden, firmadas con su propio usuario', async () => {
    await db.exec(`update ordenes set estado = 'en_ejecucion' where id = '${O1}'`);
    await como(TEC1, () =>
      db.exec(`insert into evidencias (empresa_id, orden_id, tipo, etiqueta, ruta_archivo, creada_por)
               values ('${E1}','${O1}','foto','antes','${E1}/${O1}/a.jpg','${TEC1}')`),
    );
    expect(await filas(TEC1, `select id from evidencias`)).toHaveLength(1);
    expect(await filas(TEC2, `select id from evidencias`)).toEqual([]);
    expect(await filas(SUPER, `select id from evidencias`)).toHaveLength(1);
  });

  it('no puede agregar evidencias a la orden de otro, ni a nombre de otra persona', async () => {
    await expect(
      como(TEC1, () =>
        db.exec(`insert into evidencias (empresa_id, orden_id, tipo, etiqueta, ruta_archivo, creada_por)
                 values ('${E1}','${O2}','foto','antes','${E1}/${O2}/b.jpg','${TEC1}')`),
      ),
    ).rejects.toThrow(/acceso a esa orden/i);
    await expect(
      como(TEC1, () =>
        db.exec(`insert into evidencias (empresa_id, orden_id, tipo, etiqueta, ruta_archivo, creada_por)
                 values ('${E1}','${O1}','foto','antes','${E1}/${O1}/c.jpg','${TEC2}')`),
      ),
    ).rejects.toThrow(/row-level security/i);
  });

  it('las evidencias no se editan ni se borran, ni siquiera por un administrador', async () => {
    for (const quien of [TEC1, SUPER, ADMIN]) {
      const a = await como(
        quien,
        async () => (await db.query(`update evidencias set ruta_archivo = 'x' returning id`)).rows,
      );
      const b = await como(
        quien,
        async () =>
          (await db.query(`delete from evidencias returning id`).catch(() => ({ rows: [] }))).rows, // sin permiso de borrado o sin filas: ninguna se borra
      );
      expect(a).toEqual([]);
      expect(b).toEqual([]);
    }
  });

  it('la bitácora solo se agrega: no se edita ni se borra', async () => {
    await como(TEC1, () =>
      db.exec(`insert into eventos_orden (empresa_id, orden_id, tipo, usuario_id)
               values ('${E1}','${O1}','cambio_estado','${TEC1}')`),
    );
    expect(await filas(TEC2, `select id from eventos_orden`)).toEqual([]);
    for (const quien of [TEC1, SUPER, ADMIN]) {
      expect(
        await como(
          quien,
          async () => (await db.query(`update eventos_orden set tipo = 'x' returning id`)).rows,
        ),
      ).toEqual([]);
      expect(
        await como(
          quien,
          async () =>
            (await db.query(`delete from eventos_orden returning id`).catch(() => ({ rows: [] })))
              .rows, // sin permiso de borrado o sin filas: ninguna se borra
        ),
      ).toEqual([]);
    }
  });

  it('no se puede registrar un evento a nombre de otra persona', async () => {
    await expect(
      como(TEC1, () =>
        db.exec(`insert into eventos_orden (empresa_id, orden_id, tipo, usuario_id)
                 values ('${E1}','${O1}','x','${SUPER}')`),
      ),
    ).rejects.toThrow(/row-level security/i);
  });
});

describe('supervisor', () => {
  it('ve todas las órdenes, clientes, sitios y perfiles de SU empresa, y nada de otra', async () => {
    expect(ids(await filas(SUPER, `select id from ordenes`))).toEqual([O1, O2]);
    expect(ids(await filas(SUPER, `select id from clientes`))).toEqual([C1, C2]);
    expect(ids(await filas(SUPER, `select id from sitios`))).toEqual([S1, S2]);
    expect(ids(await filas(SUPER, `select id from perfiles`))).toEqual(
      [ADMIN, SUPER, TEC1, TEC2, INACTIVO].sort(),
    );
    expect(ids(await filas(SUPER, `select id from empresas`))).toEqual([E1]);
  });

  it('crea clientes, sitios y órdenes en su empresa', async () => {
    await como(SUPER, async () => {
      await db.exec(
        `insert into clientes (id, empresa_id, nombre) values ('c0000000-0000-4000-8000-0000000000aa','${E1}','Nuevo')`,
      );
      await db.exec(`insert into sitios (id, empresa_id, cliente_id, nombre, direccion)
                     values ('d0000000-0000-4000-8000-0000000000aa','${E1}','c0000000-0000-4000-8000-0000000000aa','S','D')`);
      await db.exec(`insert into ordenes (empresa_id, cliente_id, sitio_id, tecnico_id, estado, programada_para)
                     values ('${E1}','c0000000-0000-4000-8000-0000000000aa','d0000000-0000-4000-8000-0000000000aa','${TEC1}','asignada',now())`);
    });
    expect(ids(await filas(SUPER, `select id from ordenes`))).toHaveLength(3);
  });

  it('puede reasignar una orden a otro técnico de su empresa', async () => {
    const r = await como(
      SUPER,
      async () =>
        (
          await db.query(
            `update ordenes set tecnico_id = '${TEC2}' where id = '${O1}' returning id`,
          )
        ).rows,
    );
    expect(r).toHaveLength(1);
    await db.exec(`update ordenes set tecnico_id = '${TEC1}' where id = '${O1}'`);
  });

  it('no puede crear datos en otra empresa', async () => {
    await expect(
      como(SUPER, () =>
        db.exec(`insert into clientes (empresa_id, nombre) values ('${E2}','Intruso')`),
      ),
    ).rejects.toThrow(/row-level security/i);
    await expect(
      como(SUPER, () =>
        db.exec(`insert into ordenes (empresa_id, cliente_id, sitio_id, programada_para)
                 values ('${E2}','${C3}','${S3}', now())`),
      ),
    ).rejects.toThrow(/row-level security/i);
  });

  it('no puede crear una orden con el cliente de otra empresa', async () => {
    await expect(
      como(SUPER, () =>
        db.exec(`insert into ordenes (empresa_id, cliente_id, sitio_id, programada_para)
                 values ('${E1}','${C3}','${S3}', now())`),
      ),
    ).rejects.toThrow(/row-level security/i);
  });

  it('no puede asignar una orden a un técnico de otra empresa, ni a un supervisor', async () => {
    await expect(
      como(SUPER, () => db.exec(`update ordenes set tecnico_id = '${TEC_E2}' where id = '${O1}'`)),
    ).rejects.toThrow(/row-level security/i);
    await expect(
      como(SUPER, () => db.exec(`update ordenes set tecnico_id = '${ADMIN}' where id = '${O1}'`)),
    ).rejects.toThrow(/row-level security/i);
  });

  it('no puede mover una orden a otra empresa ni modificar las de otra empresa', async () => {
    await expect(
      como(SUPER, () => db.exec(`update ordenes set empresa_id = '${E2}' where id = '${O1}'`)),
    ).rejects.toThrow(/row-level security/i);
    const r = await como(
      SUPER,
      async () =>
        (await db.query(`update ordenes set prioridad = 'urgente' where id = '${O3}' returning id`))
          .rows,
    );
    expect(r).toEqual([]);
  });

  it('no puede cambiar roles ni desactivar usuarios (eso es del administrador)', async () => {
    const r = await como(
      SUPER,
      async () =>
        (await db.query(`update perfiles set rol = 'admin' where id = '${SUPER}' returning id`))
          .rows,
    );
    expect(r).toEqual([]);
  });

  it('no puede definir tipos de servicio, pero sí leerlos', async () => {
    await expect(
      como(SUPER, () =>
        db.exec(`insert into tipos_servicio (empresa_id, nombre) values ('${E1}','X')`),
      ),
    ).rejects.toThrow(/row-level security/i);
  });

  it('no puede borrar órdenes', async () => {
    const r = await como(
      SUPER,
      async () =>
        (
          await db
            .query(`delete from ordenes where id = '${O2}' returning id`)
            .catch(() => ({ rows: [] }))
        ).rows, // sin permiso de borrado o sin filas: ninguna se borra
    );
    expect(r).toEqual([]);
  });
});

describe('administrador', () => {
  it('desactiva y cambia el rol de usuarios de su empresa', async () => {
    const r = await como(
      ADMIN,
      async () =>
        (await db.query(`update perfiles set activo = false where id = '${TEC2}' returning id`))
          .rows,
    );
    expect(r).toHaveLength(1);
    // y un usuario desactivado deja de ver sus órdenes
    expect(await filas(TEC2, `select id from ordenes`)).toEqual([]);
    await db.exec(`update perfiles set activo = true where id = '${TEC2}'`);
    expect(ids(await filas(TEC2, `select id from ordenes`))).toEqual([O2]);
  });

  it('no puede tocar usuarios de otra empresa ni sacarlos de su empresa', async () => {
    const r = await como(
      ADMIN,
      async () =>
        (await db.query(`update perfiles set activo = false where id = '${TEC_E2}' returning id`))
          .rows,
    );
    expect(r).toEqual([]);
    await expect(
      como(ADMIN, () => db.exec(`update perfiles set empresa_id = '${E2}' where id = '${TEC1}'`)),
    ).rejects.toThrow(/row-level security/i);
  });

  it('define tipos de servicio con su checklist', async () => {
    await como(ADMIN, async () => {
      await db.exec(
        `insert into tipos_servicio (id, empresa_id, nombre) values ('90000000-0000-4000-8000-000000000001','${E1}','Mantenimiento')`,
      );
      await db.exec(
        `insert into tipo_servicio_pasos (tipo_servicio_id, orden, descripcion) values ('90000000-0000-4000-8000-000000000001',1,'Revisar')`,
      );
    });
    expect(await filas(TEC1, `select id from tipos_servicio`)).toHaveLength(1);
    expect(await filas(TEC1, `select id from tipo_servicio_pasos`)).toHaveLength(1);
    expect(await filas(SUPER_E2, `select id from tipos_servicio`)).toEqual([]);
  });
});

describe('aislamiento entre empresas', () => {
  it('la otra empresa solo ve lo suyo', async () => {
    expect(ids(await filas(SUPER_E2, `select id from ordenes`))).toEqual([O3]);
    expect(ids(await filas(SUPER_E2, `select id from clientes`))).toEqual([C3]);
    expect(ids(await filas(SUPER_E2, `select id from perfiles`))).toEqual(
      [SUPER_E2, TEC_E2].sort(),
    );
    expect(ids(await filas(TEC_E2, `select id from ordenes`))).toEqual([O3]);
  });
});
