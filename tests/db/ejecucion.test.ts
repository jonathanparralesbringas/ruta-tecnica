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
const TEC2 = 'a0000000-0000-4000-8000-000000000004';
const TEC_E2 = 'b0000000-0000-4000-8000-000000000002';
const C1 = 'c0000000-0000-4000-8000-000000000001';
const C2 = 'c0000000-0000-4000-8000-000000000002';
const S1 = 'd0000000-0000-4000-8000-000000000001';
const S2 = 'd0000000-0000-4000-8000-000000000002';

const nueva = async (
  tecnico: string | null = null,
  cliente = C1,
  sitio = S1,
  desc = 'Revisar equipo',
) => {
  const r = await como(SUPER, () =>
    q<{ id: string }>(
      `select crear_orden('${cliente}','${sitio}',null,${tecnico ? `'${tecnico}'` : 'null'},'normal','${desc}','2027-01-04 09:00-05') as id`,
    ),
  );
  return r[0]!.id;
};
const estado = async (id: string) =>
  (
    await q<{ estado: string; tecnico_id: string | null }>(
      `select estado, tecnico_id from ordenes where id='${id}'`,
    )
  )[0]!;
const cambiar = async (quien: string, id: string, nuevo: string) => {
  // Completar exige firma o motivo: estas pruebas no son de la firma, así que ponen un motivo.
  if (nuevo === 'completada')
    await db.exec(`update ordenes set motivo_sin_firma='prueba' where id='${id}'`);
  return como(quien, () => db.exec(`update ordenes set estado='${nuevo}' where id='${id}'`));
};

beforeAll(async () => {
  db = await crearBase();
  await db.exec(`
    insert into auth.users (id, email) values
      ('${ADMIN}','a@x'),('${SUPER}','s@x'),('${TEC}','t@x'),('${TEC2}','t2@x'),('${TEC_E2}','te2@x');
    insert into empresas (id, nombre) values ('${E1}','Uno'),('${E2}','Dos');
    insert into perfiles (id, empresa_id, nombre_completo, rol) values
      ('${ADMIN}','${E1}','Admin','admin'),('${SUPER}','${E1}','Super','supervisor'),
      ('${TEC}','${E1}','Tecnico Uno','tecnico'),('${TEC2}','${E1}','Tecnico Dos','tecnico'),
      ('${TEC_E2}','${E2}','Tecnico Otra Empresa','tecnico');
    insert into clientes (id, empresa_id, nombre) values ('${C1}','${E1}','Torre Centro'),('${C2}','${E1}','Clínica Sol');
    insert into sitios (id, empresa_id, cliente_id, nombre, direccion) values
      ('${S1}','${E1}','${C1}','Sede','Av. Arequipa 100'),('${S2}','${E1}','${C2}','Anexo','Jr. Lima 200');
  `);
});

afterAll(async () => {
  await db?.close();
});

const enEjecucion = async (conPasos = true) => {
  // Un tipo de servicio con un paso obligatorio y otro opcional, para que la orden tenga checklist.
  const id = await nueva(TEC);
  if (conPasos) {
    await db.exec(`insert into orden_pasos (orden_id, orden, descripcion, obligatorio) values
      ('${id}',1,'Revisar presión',true),('${id}',2,'Limpiar filtro',false)`);
  }
  await cambiar(TEC, id, 'en_camino');
  await cambiar(TEC, id, 'en_ejecucion');
  return id;
};
const pasos = async (id: string) =>
  q<{ id: string; orden: number }>(
    `select id, orden from orden_pasos where orden_id='${id}' order by orden`,
  );
const marcar = (quien: string, paso: string, resultado: string, obs = '') =>
  como(quien, () =>
    db.exec(
      `update orden_pasos set resultado='${resultado}', observacion=${obs ? `'${obs}'` : 'null'} where id='${paso}'`,
    ),
  );

describe('pasos del checklist', () => {
  it('se marcan solo con la orden en ejecución', async () => {
    const id = await nueva(TEC);
    await db.exec(
      `insert into orden_pasos (orden_id, orden, descripcion) values ('${id}',1,'Revisar')`,
    );
    const [p] = await pasos(id);
    await expect(marcar(TEC, p!.id, 'hecho')).rejects.toThrow(/en ejecución/i);
    await cambiar(TEC, id, 'en_camino');
    await cambiar(TEC, id, 'en_ejecucion');
    await marcar(TEC, p!.id, 'hecho');
    expect(
      (await q<{ resultado: string }>(`select resultado from orden_pasos where id='${p!.id}'`))[0]!
        .resultado,
    ).toBe('hecho');
  });

  it('«con observación» exige escribir la observación', async () => {
    const id = await enEjecucion();
    const [p] = await pasos(id);
    await expect(marcar(TEC, p!.id, 'con_observacion')).rejects.toThrow(/observación/i);
    await expect(marcar(TEC, p!.id, 'con_observacion', '   ')).rejects.toThrow(/observación/i);
    await marcar(TEC, p!.id, 'con_observacion', 'Presión baja');
  });

  it('otro técnico no puede marcar los pasos de una orden ajena', async () => {
    const id = await enEjecucion();
    const [p] = await pasos(id);
    await como(TEC2, () => db.exec(`update orden_pasos set resultado='hecho' where id='${p!.id}'`));
    expect(
      (await q<{ resultado: string }>(`select resultado from orden_pasos where id='${p!.id}'`))[0]!
        .resultado,
    ).toBe('pendiente');
  });
});

describe('completar la orden', () => {
  it('no se completa con pasos obligatorios pendientes', async () => {
    const id = await enEjecucion();
    await expect(cambiar(TEC, id, 'completada')).rejects.toThrow(/pasos obligatorios/i);
    expect((await estado(id)).estado).toBe('en_ejecucion');
  });

  it('los pasos opcionales pendientes no estorban; «no aplica» y «con observación» cuentan como resueltos', async () => {
    const id = await enEjecucion();
    const [p1] = await pasos(id);
    await marcar(TEC, p1!.id, 'no_aplica');
    await cambiar(TEC, id, 'completada');
    const o = (
      await q<{ estado: string; completada_en: string | null }>(
        `select estado, completada_en from ordenes where id='${id}'`,
      )
    )[0]!;
    expect(o.estado).toBe('completada');
    expect(o.completada_en).not.toBeNull();
  });

  it('una orden sin checklist se completa directamente', async () => {
    const id = await enEjecucion(false);
    await cambiar(TEC, id, 'completada');
    expect((await estado(id)).estado).toBe('completada');
  });

  it('la regla también vale para un supervisor (no solo para el técnico)', async () => {
    const id = await enEjecucion();
    await expect(cambiar(SUPER, id, 'completada')).rejects.toThrow(/pasos obligatorios/i);
  });
});

describe('notas del técnico', () => {
  it('las escribe en su orden en ejecución y el supervisor las ve', async () => {
    const id = await enEjecucion(false);
    await como(TEC, () =>
      db.exec(`update ordenes set notas_tecnico='Cambié la válvula' where id='${id}'`),
    );
    const v = await como(SUPER, () =>
      q<{ notas_tecnico: string }>(`select notas_tecnico from ordenes where id='${id}'`),
    );
    expect(v[0]!.notas_tecnico).toBe('Cambié la válvula');
  });

  it('no las escribe antes de empezar ni en la orden de otro, y no toca otras columnas', async () => {
    const id = await nueva(TEC);
    await expect(
      como(TEC, () => db.exec(`update ordenes set notas_tecnico='x' where id='${id}'`)),
    ).rejects.toThrow(/en ejecución/i);
    const ajena = await enEjecucion(false);
    await como(TEC2, () =>
      db.exec(`update ordenes set notas_tecnico='intruso' where id='${ajena}'`),
    );
    expect(
      (await q<{ n: string | null }>(`select notas_tecnico n from ordenes where id='${ajena}'`))[0]!
        .n,
    ).toBeNull();
    await expect(
      como(TEC, () => db.exec(`update ordenes set descripcion='otra' where id='${ajena}'`)),
    ).rejects.toThrow(/solo puede cambiar/i);
  });
});

describe('materiales', () => {
  const agregar = (quien: string, orden: string, nombre = 'Válvula', cant: number | string = 2) =>
    como(quien, () =>
      db.exec(
        `insert into orden_materiales (orden_id, nombre, cantidad, unidad) values ('${orden}','${nombre}',${cant},'u')`,
      ),
    );

  it('el técnico agrega, corrige y quita materiales con la orden en ejecución', async () => {
    const id = await enEjecucion(false);
    await agregar(TEC, id);
    await como(TEC, () =>
      db.exec(`update orden_materiales set cantidad = 3 where orden_id='${id}'`),
    );
    const v = await como(SUPER, () =>
      q<{ cantidad: string }>(`select cantidad from orden_materiales where orden_id='${id}'`),
    );
    expect(Number(v[0]!.cantidad)).toBe(3);
    await como(TEC, () => db.exec(`delete from orden_materiales where orden_id='${id}'`));
    expect(await q(`select 1 from orden_materiales where orden_id='${id}'`)).toEqual([]);
  });

  it('rechaza cantidades inválidas, nombres vacíos y órdenes que no están en ejecución', async () => {
    const id = await enEjecucion(false);
    await expect(agregar(TEC, id, 'Tubo', 0)).rejects.toThrow(/check/i);
    await expect(agregar(TEC, id, 'Tubo', -1)).rejects.toThrow(/check/i);
    await expect(agregar(TEC, id, '  ')).rejects.toThrow(/check/i);
    const antes = await nueva(TEC);
    await expect(agregar(TEC, antes)).rejects.toThrow(/en ejecución/i);
  });

  it('un técnico no ve ni agrega materiales en la orden de otro', async () => {
    const id = await enEjecucion(false);
    await agregar(TEC, id);
    expect(await como(TEC2, () => q(`select 1 from orden_materiales`))).toEqual([]);
    await expect(agregar(TEC2, id)).rejects.toThrow(/row-level security|en ejecución/i);
  });
});

describe('fotos', () => {
  const foto = (quien: string, orden: string, n: number, etiqueta: string | null = "'antes'") =>
    como(quien, () =>
      db.exec(`insert into evidencias (empresa_id, orden_id, tipo, etiqueta, ruta_archivo, creada_por)
               values ('${E1}','${orden}','foto',${etiqueta},'${E1}/${orden}/${n}.jpg','${quien}')`),
    );

  it('admite hasta 10 fotos por orden y rechaza la 11', async () => {
    const id = await enEjecucion(false);
    for (let n = 1; n <= 10; n++) await foto(TEC, id, n);
    await expect(foto(TEC, id, 11)).rejects.toThrow(/hasta 10 fotos/i);
  });

  it('cada foto lleva etiqueta, la ruta debe ser de su orden y solo se sube en ejecución', async () => {
    const id = await enEjecucion(false);
    await expect(foto(TEC, id, 1, 'null')).rejects.toThrow(/etiqueta/i);
    await expect(
      como(TEC, () =>
        db.exec(`insert into evidencias (empresa_id, orden_id, tipo, etiqueta, ruta_archivo, creada_por)
                 values ('${E1}','${id}','foto','antes','${E1}/otra-orden/1.jpg','${TEC}')`),
      ),
    ).rejects.toThrow(/ruta/i);
    const antes = await nueva(TEC);
    await expect(foto(TEC, antes, 1)).rejects.toThrow(/en ejecución/i);
  });
});

describe('almacén de fotos (Storage)', () => {
  const subir = (quien: string, ruta: string) =>
    como(quien, () =>
      db.exec(`insert into storage.objects (bucket_id, name) values ('evidencias','${ruta}')`),
    );

  it('el bucket es privado y solo admite imágenes de hasta 5 MB', async () => {
    const b = (
      await q<{ public: boolean; file_size_limit: string; allowed_mime_types: string[] }>(
        `select public, file_size_limit, allowed_mime_types from storage.buckets where id='evidencias'`,
      )
    )[0]!;
    expect(b.public).toBe(false);
    expect(Number(b.file_size_limit)).toBe(5 * 1024 * 1024);
    expect(b.allowed_mime_types).toEqual(['image/jpeg', 'image/png']);
  });

  it('se sube y se lee solo en las órdenes que la persona puede ver', async () => {
    const id = await nueva(TEC);
    await subir(TEC, `${E1}/${id}/1.jpg`);
    await expect(subir(TEC2, `${E1}/${id}/2.jpg`)).rejects.toThrow(/row-level security/i);
    await expect(subir(TEC, `${E1}/${await nueva(TEC2)}/3.jpg`)).rejects.toThrow(
      /row-level security/i,
    );
    expect(
      await como(SUPER, () => q(`select 1 from storage.objects where name like '%/${id}/%'`)),
    ).toHaveLength(1);
    expect(await como(TEC2, () => q(`select 1 from storage.objects`))).toEqual([]);
  });
});
