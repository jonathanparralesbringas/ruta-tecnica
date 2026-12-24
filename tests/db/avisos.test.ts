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
      ('${S2}','${E1}','${C2}','Anexo','Jr. Lima 200');
    insert into sitios (id, empresa_id, cliente_id, nombre, direccion, latitud, longitud) values
      ('${S1}','${E1}','${C1}','Sede','Av. Arequipa 100',-12.0464,-77.0428);
  `);
});

afterAll(async () => {
  await db?.close();
});

const avisos = (usuario: string, tipo?: string) =>
  q<{ tipo: string; titulo: string; cuerpo: string; orden_id: string; leida_en: string | null }>(
    `select tipo, titulo, cuerpo, orden_id, leida_en from notificaciones where usuario_id='${usuario}' ${tipo ? `and tipo='${tipo}'` : ''} order by creada_en, id`,
  );
const listo = async () => {
  const id = await nueva(TEC);
  await cambiar(TEC, id, 'en_camino');
  await cambiar(TEC, id, 'en_ejecucion');
  return id;
};

describe('avisos al técnico', () => {
  it('al asignar una orden el técnico recibe el aviso y el supervisor no', async () => {
    const id = await nueva(TEC);
    const [a] = await avisos(TEC, 'orden_asignada');
    expect(a!.orden_id).toBe(id);
    expect(a!.titulo).toMatch(/^Nueva orden #\d+$/);
    expect(await avisos(SUPER, 'orden_asignada')).toHaveLength(0);
  });

  it('una orden sin técnico no avisa a nadie; al asignarla avisa al elegido', async () => {
    const antes = (await q(`select 1 from notificaciones`)).length;
    const id = await nueva(null);
    expect((await q(`select 1 from notificaciones`)).length).toBe(antes);
    await como(SUPER, () => db.exec(`select asignar_orden('${id}','${TEC2}')`));
    expect((await avisos(TEC2, 'orden_asignada')).some((x) => x.orden_id === id)).toBe(true);
  });

  it('al reasignar, el nuevo técnico recibe la orden y el anterior el aviso de que ya no es suya', async () => {
    const id = await nueva(TEC);
    await como(SUPER, () => db.exec(`select asignar_orden('${id}','${TEC2}')`));
    expect((await avisos(TEC, 'orden_reasignada')).some((x) => x.orden_id === id)).toBe(true);
    expect((await avisos(TEC2, 'orden_asignada')).some((x) => x.orden_id === id)).toBe(true);
  });

  it('al cancelar, el técnico asignado recibe el aviso', async () => {
    const id = await nueva(TEC);
    await como(SUPER, () => db.exec(`select cancelar_orden('${id}','Ya no hace falta')`));
    const r = await avisos(TEC, 'orden_cancelada');
    expect(r.some((x) => x.orden_id === id && /Cancelaron la orden/.test(x.cuerpo))).toBe(true);
  });

  it('cada quien ve solo sus avisos y solo puede marcarlos como leídos', async () => {
    await nueva(TEC);
    const mios = await como(TEC, () => q(`select id from notificaciones`));
    expect(mios.length).toBeGreaterThan(0);
    const delOtro = await como(TEC2, () =>
      q(`select id from notificaciones where usuario_id='${TEC}'`),
    );
    expect(delOtro).toHaveLength(0);
    await como(TEC, () => db.exec(`update notificaciones set leida_en = now()`));
    expect((await avisos(TEC)).every((x) => x.leida_en !== null)).toBe(true);
    await expect(
      como(TEC, () => db.exec(`update notificaciones set titulo = 'otro'`)),
    ).rejects.toThrow();
    await expect(
      como(TEC, () =>
        db.exec(
          `insert into notificaciones (empresa_id, usuario_id, tipo, titulo, cuerpo) values ('${E1}','${TEC}','incidente','x','y')`,
        ),
      ),
    ).rejects.toThrow();
  });
});

describe('avisos al supervisor', () => {
  it('al completarse una orden avisan los supervisores y admins de la empresa, no el técnico ni otra empresa', async () => {
    const id = await listo();
    await cambiar(TEC, id, 'completada');
    const s = await avisos(SUPER, 'orden_completada');
    expect(s.some((x) => x.orden_id === id && /Tecnico Uno completó/.test(x.cuerpo))).toBe(true);
    expect((await avisos(ADMIN, 'orden_completada')).some((x) => x.orden_id === id)).toBe(true);
    expect((await avisos(TEC, 'orden_completada')).some((x) => x.orden_id === id)).toBe(false);
    expect(await avisos(TEC_E2, 'orden_completada')).toHaveLength(0);
  });

  it('quien completa no recibe su propio aviso', async () => {
    const id = await nueva(TEC);
    await db.exec(`update ordenes set estado='en_camino' where id='${id}'`);
    await db.exec(`update ordenes set estado='en_ejecucion' where id='${id}'`);
    await db.exec(`update ordenes set motivo_sin_firma='x' where id='${id}'`);
    await como(SUPER, () => db.exec(`update ordenes set estado='completada' where id='${id}'`));
    expect((await avisos(SUPER, 'orden_completada')).some((x) => x.orden_id === id)).toBe(false);
    expect((await avisos(ADMIN, 'orden_completada')).some((x) => x.orden_id === id)).toBe(true);
  });
});

describe('incidentes', () => {
  const reportar = (quien: string, orden: string, motivo: string) =>
    como(quien, () =>
      db.exec(`insert into incidentes (orden_id, motivo) values ('${orden}','${motivo}')`),
    );

  it('el técnico reporta un incidente de su orden y el supervisor lo ve y recibe el aviso', async () => {
    const id = await listo();
    await reportar(TEC, id, 'No hay acceso al tablero eléctrico');
    const [i] = await como(SUPER, () =>
      q<{ motivo: string; creado_por: string; empresa_id: string }>(
        `select motivo, creado_por, empresa_id from incidentes where orden_id='${id}'`,
      ),
    );
    expect(i).toMatchObject({
      motivo: 'No hay acceso al tablero eléctrico',
      creado_por: TEC,
      empresa_id: E1,
    });
    const a = await avisos(SUPER, 'incidente');
    expect(a.some((x) => x.orden_id === id && /Tecnico Uno: No hay acceso/.test(x.cuerpo))).toBe(
      true,
    );
    expect((await avisos(TEC, 'incidente')).length).toBe(0);
  });

  it('se rechaza un motivo vacío o muy corto, y las órdenes ajenas o cerradas', async () => {
    const id = await listo();
    await expect(reportar(TEC, id, '  ')).rejects.toThrow();
    await expect(reportar(TEC, id, 'ab')).rejects.toThrow();
    const ajena = await nueva(TEC2);
    await expect(reportar(TEC, ajena, 'No es mi orden')).rejects.toThrow();
    await cambiar(TEC, id, 'completada');
    await expect(reportar(TEC, id, 'Ya terminé')).rejects.toThrow(/completada/);
  });

  it('un técnico no ve incidentes de otros ni los modifica; el supervisor sí los resuelve', async () => {
    const id = await listo();
    await reportar(TEC, id, 'Falta repuesto');
    expect(
      await como(TEC2, () => q(`select 1 from incidentes where orden_id='${id}'`)),
    ).toHaveLength(0);
    await como(TEC, () =>
      db.exec(`update incidentes set resuelto_en = now() where orden_id='${id}'`),
    );
    expect(
      await q(`select 1 from incidentes where orden_id='${id}' and resuelto_en is not null`),
    ).toHaveLength(0);
    await como(SUPER, () =>
      db.exec(`update incidentes set resuelto_en = now() where orden_id='${id}'`),
    );
    const [r] = await q<{ resuelto_por: string }>(
      `select resuelto_por from incidentes where orden_id='${id}'`,
    );
    expect(r!.resuelto_por).toBe(SUPER);
    await expect(
      como(SUPER, () => db.exec(`update incidentes set motivo = 'otro' where orden_id='${id}'`)),
    ).rejects.toThrow();
  });
});

describe('hora real de un cambio hecho sin conexión', () => {
  const conHora = (hora: string, id: string, quien: string, nuevo: string) =>
    como(quien, async () => {
      await db.exec(
        `select set_config('request.headers', '${JSON.stringify({ 'x-ocurrio-en': hora, 'x-origen': 'app' })}', false)`,
      );
      try {
        await db.exec(`update ordenes set estado='${nuevo}' where id='${id}'`);
      } finally {
        await db.exec(`select set_config('request.headers', '', false)`);
      }
    });
  const ocurrio = async (id: string, nuevo: string) =>
    (
      await q<{ detalle: { ocurrio_en?: string } }>(
        `select detalle from eventos_orden where orden_id='${id}' and estado_nuevo='${nuevo}'`,
      )
    )[0]!.detalle.ocurrio_en;

  it('el evento guarda la hora en que el técnico hizo el cambio', async () => {
    const id = await nueva(TEC);
    const hace2h = new Date(Date.now() - 2 * 3600_000).toISOString();
    await conHora(hace2h, id, TEC, 'en_camino');
    expect(new Date((await ocurrio(id, 'en_camino'))!).getTime()).toBe(new Date(hace2h).getTime());
  });

  it('no se acepta una hora futura, de hace más de 7 días, mal escrita ni de un supervisor', async () => {
    const a = await nueva(TEC);
    await conHora(new Date(Date.now() + 3600_000).toISOString(), a, TEC, 'en_camino');
    expect(await ocurrio(a, 'en_camino')).toBeUndefined();
    const b = await nueva(TEC);
    await conHora(new Date(Date.now() - 8 * 86400_000).toISOString(), b, TEC, 'en_camino');
    expect(await ocurrio(b, 'en_camino')).toBeUndefined();
    const c = await nueva(TEC);
    await conHora('ayer por la tarde', c, TEC, 'en_camino');
    expect(await ocurrio(c, 'en_camino')).toBeUndefined();
    const d = await nueva(TEC);
    await conHora(new Date(Date.now() - 3600_000).toISOString(), d, SUPER, 'cancelada');
    expect(await ocurrio(d, 'cancelada')).toBeUndefined();
  });

  it('un cambio hecho al momento no lleva la marca', async () => {
    const id = await nueva(TEC);
    await conHora(new Date(Date.now() - 5_000).toISOString(), id, TEC, 'en_camino');
    expect(await ocurrio(id, 'en_camino')).toBeUndefined();
  });
});

interface Tab {
  total: number;
  completadas: number;
  a_tiempo: number;
  minutos_promedio: number | null;
  por_estado: Record<string, number>;
  por_tecnico: { tecnico_id: string; nombre: string; total: number; completadas: number }[];
}

describe('tablero', () => {
  const tablero = (quien: string, desde = '2027-01-01', hasta = '2027-01-31') =>
    como(
      quien,
      async () => (await q<{ t: Tab }>(`select tablero('${desde}','${hasta}') as t`))[0]!.t,
    );

  it('cuenta por estado, cumplimiento, tiempo promedio y por técnico, y coincide con los datos', async () => {
    const real = await q<{ estado: string; n: string }>(
      `select estado, count(*) n from ordenes where (programada_para at time zone 'America/Lima')::date between '2027-01-01' and '2027-01-31' group by estado`,
    );
    const t = await tablero(SUPER);
    expect(t.total).toBe(real.reduce((s, r) => s + Number(r.n), 0));
    for (const r of real) expect(t.por_estado[r.estado]).toBe(Number(r.n));
    expect(t.completadas).toBe(Number(real.find((r) => r.estado === 'completada')?.n ?? 0));
    expect(t.a_tiempo).toBeLessThanOrEqual(t.completadas);
    expect(t.completadas).toBeGreaterThan(0);
    const suma = t.por_tecnico.reduce((s: number, x: { total: number }) => s + x.total, 0);
    expect(suma).toBeLessThanOrEqual(t.total);
    expect(t.por_tecnico[0]).toHaveProperty('nombre');
    expect(t.minutos_promedio === null || t.minutos_promedio >= 0).toBe(true);
  });

  it('respeta el rango, la empresa y el rol', async () => {
    expect((await tablero(SUPER, '2030-01-01', '2030-01-31')).total).toBe(0);
    expect((await tablero(TEC_E2)).total).toBe(0);
    const tec = await tablero(TEC);
    const sup = await tablero(SUPER);
    expect(tec.total).toBeLessThan(sup.total);
    expect(tec.por_tecnico.every((x: { tecnico_id: string }) => x.tecnico_id === TEC)).toBe(true);
  });

  it('rechaza rangos al revés o mayores a un año', async () => {
    await expect(tablero(SUPER, '2027-02-01', '2027-01-01')).rejects.toThrow(/rango/);
    await expect(tablero(SUPER, '2020-01-01', '2027-01-01')).rejects.toThrow(/año/);
  });
});
