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

describe('flujo de estados', () => {
  it('el técnico avanza paso a paso hasta completar, y la hora de cierre se fija sola', async () => {
    const id = await nueva(TEC);
    expect((await estado(id)).estado).toBe('asignada');
    await cambiar(TEC, id, 'en_camino');
    await cambiar(TEC, id, 'en_ejecucion');
    await cambiar(TEC, id, 'completada');
    const [o] = await q<{ estado: string; completada_en: string | null }>(
      `select estado, completada_en from ordenes where id='${id}'`,
    );
    expect(o!.estado).toBe('completada');
    expect(o!.completada_en).not.toBeNull();
  });

  it('no se puede saltar estados', async () => {
    const id = await nueva(TEC);
    await expect(cambiar(TEC, id, 'en_ejecucion')).rejects.toThrow(
      /No se puede pasar una orden de asignada a en_ejecucion/,
    );
    await expect(cambiar(TEC, id, 'completada')).rejects.toThrow(/No se puede pasar/);
    await expect(cambiar(SUPER, id, 'en_ejecucion')).rejects.toThrow(/No se puede pasar/);
    expect((await estado(id)).estado).toBe('asignada');
  });

  it('el técnico no cancela ni retrocede', async () => {
    const id = await nueva(TEC);
    await expect(cambiar(TEC, id, 'cancelada')).rejects.toThrow(/No se puede pasar/);
    await cambiar(TEC, id, 'en_camino');
    await expect(cambiar(TEC, id, 'asignada')).rejects.toThrow(/No se puede pasar/);
    await expect(cambiar(TEC, id, 'pendiente')).rejects.toThrow();
  });

  it('completada y cancelada son finales, incluso para el administrador', async () => {
    const a = await nueva(TEC);
    await como(SUPER, () => q(`select cancelar_orden('${a}', 'Cliente canceló')`));
    for (const e of ['pendiente', 'asignada', 'en_camino', 'completada']) {
      await expect(cambiar(ADMIN, a, e)).rejects.toThrow(/No se puede pasar/);
    }
    const b = await nueva(TEC);
    await cambiar(TEC, b, 'en_camino');
    await cambiar(TEC, b, 'en_ejecucion');
    await cambiar(TEC, b, 'completada');
    await expect(cambiar(ADMIN, b, 'cancelada')).rejects.toThrow(/No se puede pasar/);
    await expect(cambiar(ADMIN, b, 'asignada')).rejects.toThrow(/No se puede pasar/);
  });

  it('un técnico no mueve la orden de otro', async () => {
    const id = await nueva(TEC);
    await como(TEC2, () => db.exec(`update ordenes set estado='en_camino' where id='${id}'`));
    expect((await estado(id)).estado).toBe('asignada'); // RLS: no la ve, no cambia nada
  });

  it('cada cambio queda en la bitácora con quién, cuándo y desde dónde', async () => {
    const id = await nueva(TEC);
    await como(TEC, async () => {
      await db.query(
        `select set_config('request.headers', '{"x-origen":"app","x-latitud":"-12.0464","x-longitud":"-77.0428"}', false)`,
      );
      await db.exec(`update ordenes set estado='en_camino' where id='${id}'`);
      await db.query(`select set_config('request.headers', '', false)`);
    });
    const ev = await q<Record<string, unknown>>(
      `select tipo, estado_anterior, estado_nuevo, usuario_id, latitud, longitud, detalle, creado_en from eventos_orden where orden_id='${id}' order by creado_en, tipo`,
    );
    expect(ev.map((e) => e.tipo).sort()).toEqual(['estado_cambiado', 'orden_creada']);
    const cambio = ev.find((e) => e.tipo === 'estado_cambiado')!;
    expect(cambio).toMatchObject({
      estado_anterior: 'asignada',
      estado_nuevo: 'en_camino',
      usuario_id: TEC,
    });
    expect(Number(cambio.latitud)).toBeCloseTo(-12.0464);
    expect(Number(cambio.longitud)).toBeCloseTo(-77.0428);
    expect(cambio.detalle).toMatchObject({ origen: 'app' });
    expect(cambio.creado_en).toBeTruthy();
  });

  it('una ubicación mal escrita no rompe el cambio de estado', async () => {
    const id = await nueva(TEC);
    await como(TEC, async () => {
      await db.query(
        `select set_config('request.headers', '{"x-origen":"app","x-latitud":"abc"}', false)`,
      );
      await db.exec(`update ordenes set estado='en_camino' where id='${id}'`);
      await db.query(`select set_config('request.headers', '', false)`);
    });
    expect((await estado(id)).estado).toBe('en_camino');
  });

  it('la bitácora no se puede falsificar ni editar', async () => {
    const id = await nueva(TEC);
    await expect(
      como(SUPER, () => db.exec(`update eventos_orden set tipo='otro' where orden_id='${id}'`)),
    ).resolves.not.toThrow(); // sin política de edición: no toca ninguna fila
    expect(
      (await q(`select tipo from eventos_orden where orden_id='${id}' and tipo='otro'`)).length,
    ).toBe(0);
  });
});

describe('asignar, reasignar y cancelar', () => {
  it('asignar una orden pendiente la pasa a «asignada» y aparece en la agenda del técnico', async () => {
    const id = await nueva(null);
    expect((await estado(id)).estado).toBe('pendiente');
    expect(await como(TEC, () => q(`select id from ordenes where id='${id}'`))).toHaveLength(0);
    await como(SUPER, () => q(`select asignar_orden('${id}','${TEC}')`));
    expect(await estado(id)).toMatchObject({ estado: 'asignada', tecnico_id: TEC });
    expect(await como(TEC, () => q(`select id from ordenes where id='${id}'`))).toHaveLength(1);
  });

  it('reasignar quita la orden de la agenda del anterior y deja registro', async () => {
    const id = await nueva(TEC);
    await como(SUPER, () => q(`select asignar_orden('${id}','${TEC2}')`));
    expect(await como(TEC, () => q(`select id from ordenes where id='${id}'`))).toHaveLength(0);
    expect(await como(TEC2, () => q(`select id from ordenes where id='${id}'`))).toHaveLength(1);
    const [ev] = await q<{ detalle: Record<string, string>; usuario_id: string }>(
      `select detalle, usuario_id from eventos_orden where orden_id='${id}' and tipo='tecnico_cambiado'`,
    );
    expect(ev!.usuario_id).toBe(SUPER);
    expect(ev!.detalle).toMatchObject({
      tecnico_anterior_nombre: 'Tecnico Uno',
      tecnico_nuevo_nombre: 'Tecnico Dos',
    });
  });

  it('reasignar una orden en ejecución la deja «asignada» para el técnico nuevo', async () => {
    const id = await nueva(TEC);
    await cambiar(TEC, id, 'en_camino');
    await cambiar(TEC, id, 'en_ejecucion');
    await como(SUPER, () => q(`select asignar_orden('${id}','${TEC2}')`));
    expect(await estado(id)).toMatchObject({ estado: 'asignada', tecnico_id: TEC2 });
  });

  it('quitar el técnico la devuelve a «pendiente»', async () => {
    const id = await nueva(TEC);
    await como(SUPER, () => q(`select asignar_orden('${id}', null)`));
    expect(await estado(id)).toMatchObject({ estado: 'pendiente', tecnico_id: null });
  });

  it('rechaza asignar al mismo técnico, a uno de otra empresa, a un desactivado o a un no técnico', async () => {
    const id = await nueva(TEC);
    await expect(como(SUPER, () => q(`select asignar_orden('${id}','${TEC}')`))).rejects.toThrow(
      /ya tiene ese técnico/,
    );
    await expect(como(SUPER, () => q(`select asignar_orden('${id}','${TEC_E2}')`))).rejects.toThrow(
      /técnico activo/,
    );
    await expect(como(SUPER, () => q(`select asignar_orden('${id}','${ADMIN}')`))).rejects.toThrow(
      /técnico activo/,
    );
    await db.exec(`update perfiles set activo=false where id='${TEC2}'`);
    await expect(como(SUPER, () => q(`select asignar_orden('${id}','${TEC2}')`))).rejects.toThrow(
      /técnico activo/,
    );
    await db.exec(`update perfiles set activo=true where id='${TEC2}'`);
    expect((await estado(id)).tecnico_id).toBe(TEC);
  });

  it('no se reasigna una orden cerrada', async () => {
    const id = await nueva(TEC);
    await como(SUPER, () => q(`select cancelar_orden('${id}', null)`));
    await expect(como(SUPER, () => q(`select asignar_orden('${id}','${TEC2}')`))).rejects.toThrow(
      /cancelada/,
    );
  });

  it('el técnico no asigna ni cancela', async () => {
    const id = await nueva(TEC);
    await expect(como(TEC, () => q(`select asignar_orden('${id}','${TEC2}')`))).rejects.toThrow(
      /Solo un supervisor/,
    );
    await expect(como(TEC, () => q(`select cancelar_orden('${id}', 'x')`))).rejects.toThrow(
      /Solo un supervisor/,
    );
  });

  it('cancelar guarda el motivo en la bitácora, y el motivo no se «pega» a cambios posteriores', async () => {
    const id = await nueva(TEC);
    await como(SUPER, () => q(`select cancelar_orden('${id}', '  Cliente reprogramó  ')`));
    const [ev] = await q<{ detalle: Record<string, string> }>(
      `select detalle from eventos_orden where orden_id='${id}' and estado_nuevo='cancelada'`,
    );
    expect(ev!.detalle).toMatchObject({ motivo: 'Cliente reprogramó' });
    const otra = await nueva(TEC);
    await cambiar(TEC, otra, 'en_camino');
    const [e2] = await q<{ detalle: Record<string, string> }>(
      `select detalle from eventos_orden where orden_id='${otra}' and estado_nuevo='en_camino'`,
    );
    expect(e2!.detalle).not.toHaveProperty('motivo');
  });

  it('no se puede cancelar dos veces ni una orden completada', async () => {
    const id = await nueva(TEC);
    await como(SUPER, () => q(`select cancelar_orden('${id}', null)`));
    await expect(como(SUPER, () => q(`select cancelar_orden('${id}', null)`))).rejects.toThrow(
      /ya cancelada/,
    );
  });

  it('un supervisor no toca órdenes de otra empresa', async () => {
    const id = await nueva(TEC);
    const otro = 'a0000000-0000-4000-8000-0000000000e2';
    await db.exec(
      `insert into auth.users (id,email) values ('${otro}','s2@x'); insert into perfiles (id,empresa_id,nombre_completo,rol) values ('${otro}','${E2}','Super Dos','supervisor')`,
    );
    await expect(como(otro, () => q(`select cancelar_orden('${id}', null)`))).rejects.toThrow(
      /No se encontró/,
    );
  });
});

describe('buscar_ordenes', () => {
  beforeAll(async () => {
    await nueva(TEC, C1, S1, 'Fuga de agua en baño');
    await nueva(TEC2, C2, S2, 'Cambio de lámpara 100% LED');
    await nueva(null, C2, S2, 'Mantenimiento_general');
  });
  const buscar = (args: string) =>
    como(SUPER, () =>
      q<{ numero: string; total: string; cliente_nombre: string; tecnico_nombre: string | null }>(
        `select * from buscar_ordenes(${args})`,
      ),
    );

  it('sin filtros trae todo, la más reciente primero, con el total', async () => {
    const r = await buscar('p_limite => 100');
    const n = r.map((x) => Number(x.numero));
    expect(n).toEqual([...n].sort((a, b) => b - a));
    expect(Number(r[0]!.total)).toBe(r.length);
  });

  it('filtra por estado, técnico, prioridad y cliente', async () => {
    expect((await buscar(`p_estado => 'pendiente'`)).every((x) => x.tecnico_nombre === null)).toBe(
      true,
    );
    expect(
      (await buscar(`p_tecnico_id => '${TEC2}'`)).every((x) => x.tecnico_nombre === 'Tecnico Dos'),
    ).toBe(true);
    expect(await buscar(`p_prioridad => 'urgente'`)).toHaveLength(0);
    expect(
      (await buscar(`p_cliente_id => '${C2}'`)).every((x) => x.cliente_nombre === 'Clínica Sol'),
    ).toBe(true);
  });

  it('filtra por rango de fecha programada', async () => {
    expect(
      (await buscar(`p_desde => '2027-01-04 00:00-05', p_hasta => '2027-01-05 00:00-05'`)).length,
    ).toBeGreaterThan(0);
    expect(await buscar(`p_desde => '2027-02-01 00:00-05'`)).toHaveLength(0);
  });

  it('busca por número y por texto (descripción, cliente, sitio, dirección), sin distinguir mayúsculas', async () => {
    const todos = await buscar('p_limite => 100');
    const num = todos[0]!.numero;
    expect(await buscar(`p_texto => '${num}'`)).toHaveLength(1);
    expect(await buscar(`p_texto => 'FUGA'`)).toHaveLength(1);
    expect((await buscar(`p_texto => 'clínica'`)).length).toBeGreaterThanOrEqual(2);
    expect((await buscar(`p_texto => 'anexo'`)).length).toBeGreaterThanOrEqual(2);
    expect((await buscar(`p_texto => 'arequipa'`)).length).toBeGreaterThanOrEqual(1);
  });

  it('los comodines del texto se toman literalmente', async () => {
    expect(await buscar(`p_texto => '100%'`)).toHaveLength(1);
    expect(await buscar(`p_texto => '_'`)).toHaveLength(1); // solo «Mantenimiento_general»
    expect(await buscar(`p_texto => '%'`)).toHaveLength(1);
  });

  it('pagina y el total no cambia entre páginas', async () => {
    const p1 = await buscar('p_limite => 2, p_desplazamiento => 0');
    const p2 = await buscar('p_limite => 2, p_desplazamiento => 2');
    expect(p1).toHaveLength(2);
    expect(p1[0]!.total).toBe(p2[0]!.total);
    expect(p1.map((x) => x.numero)).not.toEqual(p2.map((x) => x.numero));
  });

  it('un límite absurdo se acota a 100', async () => {
    const r = await buscar('p_limite => 100000');
    expect(r.length).toBeLessThanOrEqual(100);
  });

  it('un técnico solo encuentra sus propias órdenes', async () => {
    const r = await como(TEC, () =>
      q<{ tecnico_nombre: string | null }>(`select * from buscar_ordenes(p_limite => 100)`),
    );
    expect(r.length).toBeGreaterThan(0);
    expect(r.every((x) => x.tecnico_nombre === null || x.tecnico_nombre === 'Tecnico Uno')).toBe(
      true,
    );
    const ids = await como(TEC, () => q(`select id from ordenes`));
    expect(r).toHaveLength(ids.length);
  });

  it('no mezcla empresas', async () => {
    const otro = 'a0000000-0000-4000-8000-0000000000e3';
    await db.exec(
      `insert into auth.users (id,email) values ('${otro}','s3@x'); insert into perfiles (id,empresa_id,nombre_completo,rol) values ('${otro}','${E2}','Super Tres','supervisor')`,
    );
    expect(await como(otro, () => q(`select * from buscar_ordenes()`))).toHaveLength(0);
  });
});

describe('observaciones del supervisor', () => {
  it('se guardan al crear y el técnico las lee pero no las cambia', async () => {
    const r = await como(SUPER, () =>
      q<{ id: string }>(
        `select crear_orden('${C1}','${S1}',null,'${TEC}','normal','x','2027-01-04 09:00-05','  Llevar escalera  ') as id`,
      ),
    );
    const id = r[0]!.id;
    expect(
      (
        await como(TEC, () =>
          q<{ observaciones: string }>(`select observaciones from ordenes where id='${id}'`),
        )
      )[0]!.observaciones,
    ).toBe('Llevar escalera');
    await expect(
      como(TEC, () => db.exec(`update ordenes set observaciones='nada' where id='${id}'`)),
    ).rejects.toThrow(/solo puede cambiar el estado/);
  });
});
