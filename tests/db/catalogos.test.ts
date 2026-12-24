import type { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { comoUsuario, crearBase } from './ayuda';

let db: PGlite;
const como = <T>(id: string, f: () => Promise<T>) => comoUsuario(db, id, f);
const q = async <T extends Record<string, unknown>>(sql: string) => (await db.query<T>(sql)).rows;

const E1 = '10000000-0000-4000-8000-000000000001';
const E2 = '20000000-0000-4000-8000-000000000002';
const ADMIN = 'a0000000-0000-4000-8000-000000000001';
const SUPER = 'a0000000-0000-4000-8000-000000000002';
const TEC = 'a0000000-0000-4000-8000-000000000003';
const TEC_E2 = 'b0000000-0000-4000-8000-000000000002';
const C1 = 'c0000000-0000-4000-8000-000000000001';
const C3 = 'c0000000-0000-4000-8000-000000000003';
const S1 = 'd0000000-0000-4000-8000-000000000001';
const S3 = 'd0000000-0000-4000-8000-000000000003';

const crearOrden = (tipo: string | null, tecnico: string | null, cliente = C1, sitio = S1) =>
  `select crear_orden('${cliente}', '${sitio}', ${tipo ? `'${tipo}'` : 'null'}, ${
    tecnico ? `'${tecnico}'` : 'null'
  }, 'alta', '  Cambiar el filtro  ', '2027-01-04 09:00-05') as id`;

beforeAll(async () => {
  db = await crearBase();
  await db.exec(`
    insert into auth.users (id, email) values
      ('${ADMIN}','admin@x'),('${SUPER}','sup@x'),('${TEC}','t@x'),('${TEC_E2}','t2@x');
    insert into empresas (id, nombre) values ('${E1}','Uno'),('${E2}','Dos');
    insert into perfiles (id, empresa_id, nombre_completo, rol) values
      ('${ADMIN}','${E1}','Admin','admin'),('${SUPER}','${E1}','Super','supervisor'),
      ('${TEC}','${E1}','Tecnico','tecnico'),('${TEC_E2}','${E2}','Tecnico Dos','tecnico');
    insert into clientes (id, empresa_id, nombre) values ('${C1}','${E1}','Cliente 1'),('${C3}','${E2}','Cliente 3');
    insert into sitios (id, empresa_id, cliente_id, nombre, direccion) values
      ('${S1}','${E1}','${C1}','Sitio 1','Dir 1'),('${S3}','${E2}','${C3}','Sitio 3','Dir 3');
  `);
});

afterAll(async () => {
  await db.close();
});

describe('crear_tipo_servicio', () => {
  it('un administrador lo crea con sus pasos, en orden y con obligatorio por defecto', async () => {
    const [{ id }] = (await como(ADMIN, () =>
      q<{ id: string }>(`select crear_tipo_servicio('Mantenimiento', ' Revisión general ', 90,
        '[{"descripcion":"Apagar equipo"},{"descripcion":"Limpiar filtro","obligatorio":false},{"descripcion":"Probar","obligatorio":true}]'::jsonb) as id`),
    )) as [{ id: string }];
    const t = await q<{
      nombre: string;
      descripcion: string;
      duracion_estimada_min: number;
      empresa_id: string;
    }>(`select * from tipos_servicio where id = '${id}'`);
    expect(t[0]).toMatchObject({
      nombre: 'Mantenimiento',
      descripcion: 'Revisión general',
      duracion_estimada_min: 90,
      empresa_id: E1,
    });
    const pasos = await q<{ orden: number; descripcion: string; obligatorio: boolean }>(
      `select orden, descripcion, obligatorio from tipo_servicio_pasos where tipo_servicio_id = '${id}' order by orden`,
    );
    expect(pasos).toEqual([
      { orden: 1, descripcion: 'Apagar equipo', obligatorio: true },
      { orden: 2, descripcion: 'Limpiar filtro', obligatorio: false },
      { orden: 3, descripcion: 'Probar', obligatorio: true },
    ]);
  });

  it('un supervisor o un técnico no pueden definir tipos de servicio', async () => {
    for (const quien of [SUPER, TEC]) {
      await expect(
        como(quien, () => q(`select crear_tipo_servicio('X', null, null, '[]'::jsonb)`)),
      ).rejects.toThrow(/solo un administrador/i);
    }
  });

  it('es atómica: si un paso es inválido no queda ni el tipo', async () => {
    const antes = await q(`select id from tipos_servicio`);
    await expect(
      como(ADMIN, () =>
        q(
          `select crear_tipo_servicio('Roto', null, null, '[{"descripcion":"ok"},{"descripcion":"   "}]'::jsonb)`,
        ),
      ),
    ).rejects.toThrow(/check/i);
    expect(await q(`select id from tipos_servicio`)).toHaveLength(antes.length);
  });

  it('rechaza un nombre vacío', async () => {
    await expect(
      como(ADMIN, () => q(`select crear_tipo_servicio('  ', null, null, '[]'::jsonb)`)),
    ).rejects.toThrow(/check/i);
  });
});

describe('crear_orden', () => {
  let tipo: string;
  beforeAll(async () => {
    const r = await como(ADMIN, () =>
      q<{ id: string }>(`select crear_tipo_servicio('Instalación', null, 60,
        '[{"descripcion":"Paso A"},{"descripcion":"Paso B","obligatorio":false}]'::jsonb) as id`),
    );
    tipo = r[0]!.id;
  });

  it('con técnico queda asignada, copia el checklist y registra el evento', async () => {
    const [{ id }] = (await como(SUPER, () => q<{ id: string }>(crearOrden(tipo, TEC)))) as [
      { id: string },
    ];
    const o = await q<{
      estado: string;
      prioridad: string;
      descripcion: string;
      empresa_id: string;
      creada_por: string;
      tecnico_id: string;
    }>(`select * from ordenes where id = '${id}'`);
    expect(o[0]).toMatchObject({
      estado: 'asignada',
      prioridad: 'alta',
      descripcion: 'Cambiar el filtro',
      empresa_id: E1,
      creada_por: SUPER,
      tecnico_id: TEC,
    });
    const pasos = await q<{
      orden: number;
      descripcion: string;
      obligatorio: boolean;
      resultado: string;
    }>(
      `select orden, descripcion, obligatorio, resultado from orden_pasos where orden_id = '${id}' order by orden`,
    );
    expect(pasos).toEqual([
      { orden: 1, descripcion: 'Paso A', obligatorio: true, resultado: 'pendiente' },
      { orden: 2, descripcion: 'Paso B', obligatorio: false, resultado: 'pendiente' },
    ]);
    const ev = await q<{ tipo: string; usuario_id: string; estado_nuevo: string }>(
      `select * from eventos_orden where orden_id = '${id}'`,
    );
    expect(ev).toHaveLength(1);
    expect(ev[0]).toMatchObject({
      tipo: 'orden_creada',
      usuario_id: SUPER,
      estado_nuevo: 'asignada',
    });
  });

  it('sin técnico queda pendiente y sin tipo no tiene checklist', async () => {
    const [{ id }] = (await como(SUPER, () => q<{ id: string }>(crearOrden(null, null)))) as [
      { id: string },
    ];
    const o = await q<{ estado: string }>(`select estado from ordenes where id = '${id}'`);
    expect(o[0]!.estado).toBe('pendiente');
    expect(await q(`select 1 from orden_pasos where orden_id = '${id}'`)).toEqual([]);
  });

  it('asigna números correlativos distintos', async () => {
    const a = (await como(SUPER, () => q<{ id: string }>(crearOrden(null, null))))[0]!.id;
    const b = (await como(SUPER, () => q<{ id: string }>(crearOrden(null, null))))[0]!.id;
    const n = await q<{ numero: string }>(
      `select numero from ordenes where id in ('${a}','${b}') order by numero`,
    );
    expect(Number(n[1]!.numero) - Number(n[0]!.numero)).toBe(1);
  });

  it('editar el tipo de servicio después no cambia el checklist de órdenes ya creadas', async () => {
    const id = (await como(SUPER, () => q<{ id: string }>(crearOrden(tipo, TEC))))[0]!.id;
    await db.exec(
      `update tipo_servicio_pasos set descripcion = 'CAMBIADO' where tipo_servicio_id = '${tipo}'`,
    );
    const p = await q<{ descripcion: string }>(
      `select descripcion from orden_pasos where orden_id = '${id}' order by orden`,
    );
    expect(p.map((x) => x.descripcion)).toEqual(['Paso A', 'Paso B']);
  });

  it('un técnico no puede crear órdenes', async () => {
    await expect(como(TEC, () => q(crearOrden(null, null)))).rejects.toThrow(/solo un supervisor/i);
  });

  it('exige fecha programada', async () => {
    await expect(
      como(SUPER, () => q(`select crear_orden('${C1}','${S1}',null,null,'normal',null,null)`)),
    ).rejects.toThrow(/fecha/i);
  });

  it('no deja crear órdenes con datos de otra empresa y no deja nada a medias', async () => {
    const antes = (await q(`select id from ordenes`)).length;
    const eventosAntes = (await q(`select id from eventos_orden`)).length;
    // cliente y sitio de otra empresa
    await expect(como(SUPER, () => q(crearOrden(null, null, C3, S3)))).rejects.toThrow(
      /row-level security/i,
    );
    // técnico de otra empresa
    await expect(como(SUPER, () => q(crearOrden(null, TEC_E2)))).rejects.toThrow(
      /row-level security/i,
    );
    // un administrador como técnico asignado
    await expect(como(SUPER, () => q(crearOrden(null, ADMIN)))).rejects.toThrow(
      /row-level security/i,
    );
    expect(await q(`select id from ordenes`)).toHaveLength(antes);
    expect(await q(`select id from eventos_orden`)).toHaveLength(eventosAntes);
  });

  it('un tipo de servicio de otra empresa no se puede usar', async () => {
    await db.exec(
      `insert into tipos_servicio (id, empresa_id, nombre) values ('90000000-0000-4000-8000-0000000000ee','${E2}','Ajeno')`,
    );
    const antes = (await q(`select id from ordenes`)).length;
    await expect(
      como(SUPER, () => q(crearOrden('90000000-0000-4000-8000-0000000000ee', null))),
    ).rejects.toThrow(/row-level security/i);
    expect(await q(`select id from ordenes`)).toHaveLength(antes);
  });

  it('tampoco se puede cambiar una orden existente a un tipo de otra empresa', async () => {
    const id = (await como(SUPER, () => q<{ id: string }>(crearOrden(null, null))))[0]!.id;
    await expect(
      como(SUPER, () =>
        db.exec(
          `update ordenes set tipo_servicio_id = '90000000-0000-4000-8000-0000000000ee' where id = '${id}'`,
        ),
      ),
    ).rejects.toThrow(/row-level security/i);
  });
});

describe('correo del perfil', () => {
  it('el administrador puede guardar el correo de un usuario de su empresa', async () => {
    const r = await como(
      ADMIN,
      async () =>
        (
          await db.query(
            `update perfiles set correo = 'tec@empresa.pe' where id = '${TEC}' returning id`,
          )
        ).rows,
    );
    expect(r).toHaveLength(1);
  });
  it('el técnico no puede cambiar ningún dato de su perfil', async () => {
    const r = await como(
      TEC,
      async () =>
        (
          await db.query(
            `update perfiles set correo = 'otro@x.pe' where id = '${TEC}' returning id`,
          )
        ).rows,
    );
    expect(r).toEqual([]);
  });
});
