import type { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { comoUsuario, crearBase } from './ayuda';

/** El recorrido completo del producto, con cada persona haciendo lo suyo, de punta a punta en la base de datos. */
let db: PGlite;
const como = <T>(id: string, f: () => Promise<T>) => comoUsuario(db, id, f);
const q = async <T extends Record<string, unknown>>(sql: string) => (await db.query<T>(sql)).rows;

const E1 = '10000000-0000-4000-8000-000000000001';
const ADMIN = 'a0000000-0000-4000-8000-000000000001';
const SUPER = 'a0000000-0000-4000-8000-000000000002';
const TEC = 'a0000000-0000-4000-8000-000000000003';
const C1 = 'c0000000-0000-4000-8000-000000000001';
const S1 = 'd0000000-0000-4000-8000-000000000001';

beforeAll(async () => {
  db = await crearBase();
  await db.exec(`
    insert into auth.users (id, email) values ('${ADMIN}','a@x'),('${SUPER}','s@x'),('${TEC}','t@x');
    insert into empresas (id, nombre) values ('${E1}','Uno');
    insert into perfiles (id, empresa_id, nombre_completo, rol) values
      ('${ADMIN}','${E1}','Admin','admin'),('${SUPER}','${E1}','Super','supervisor'),('${TEC}','${E1}','Tecnico Uno','tecnico');
    insert into clientes (id, empresa_id, nombre) values ('${C1}','${E1}','Torre Centro');
    insert into sitios (id, empresa_id, cliente_id, nombre, direccion, latitud, longitud)
      values ('${S1}','${E1}','${C1}','Sede','Av. 100',-12.0464,-77.0428);
  `);
});
afterAll(async () => {
  await db?.close();
});

describe('flujo principal: crear, asignar, ejecutar, completar con evidencias y reportar', () => {
  it('lo recorre completo y todo queda consistente para el PDF, el tablero y el mapa', async () => {
    // 1. El administrador define un servicio con checklist
    const tipo = await como(ADMIN, async () => {
      const t = await q<{ id: string }>(
        `insert into tipos_servicio (empresa_id, nombre) values ('${E1}','Mantenimiento') returning id`,
      );
      await db.exec(
        `insert into tipo_servicio_pasos (tipo_servicio_id, orden, descripcion, obligatorio)
         values ('${t[0]!.id}',1,'Revisar tablero',true),('${t[0]!.id}',2,'Limpiar',false)`,
      );
      return t[0]!.id;
    });

    // 2. El supervisor crea la orden ya asignada
    const orden = (
      await como(SUPER, () =>
        q<{ id: string }>(
          `select crear_orden('${C1}','${S1}','${tipo}','${TEC}','alta','Revisión mensual','2027-01-04 09:00-05') as id`,
        ),
      )
    )[0]!.id;
    expect(
      await como(TEC, () =>
        q(`select 1 from notificaciones where orden_id='${orden}' and tipo='orden_asignada'`),
      ),
    ).toHaveLength(1);
    const pasos = await como(TEC, () =>
      q<{ id: string; obligatorio: boolean }>(
        `select id, obligatorio from orden_pasos where orden_id='${orden}' order by orden`,
      ),
    );
    expect(pasos).toHaveLength(2);

    // 3. El técnico sale, llega (con ubicación) y trabaja
    await como(TEC, () => db.exec(`update ordenes set estado='en_camino' where id='${orden}'`));
    await db.exec(
      `select set_config('request.headers', '{"x-latitud":"-12.0465","x-longitud":"-77.0429","x-origen":"android"}', false)`,
    );
    await como(TEC, () => db.exec(`update ordenes set estado='en_ejecucion' where id='${orden}'`));
    await db.exec(`select set_config('request.headers', '', false)`);
    await como(TEC, async () => {
      await db.exec(`update orden_pasos set resultado='hecho' where orden_id='${orden}'`);
      await db.exec(
        `insert into orden_materiales (orden_id, nombre, cantidad, unidad) values ('${orden}','Cable',3,'m')`,
      );
      await db.exec(`update ordenes set notas_tecnico='Todo en orden' where id='${orden}'`);
      await db.exec(`insert into evidencias (empresa_id, orden_id, tipo, etiqueta, ruta_archivo, creada_por)
        values ('${E1}','${orden}','foto','antes','${E1}/${orden}/a.jpg','${TEC}'),('${E1}','${orden}','foto','despues','${E1}/${orden}/b.jpg','${TEC}')`);
      await db.exec(`insert into evidencias (empresa_id, orden_id, tipo, ruta_archivo, firmante, creada_por)
        values ('${E1}','${orden}','firma','${E1}/${orden}/f.png','Rosa Quispe','${TEC}')`);
      await db.exec(
        `insert into comentarios (orden_id, texto) values ('${orden}','Terminé, falta repuesto menor')`,
      );
    });
    await como(TEC, () =>
      db.exec(
        `insert into incidentes (orden_id, motivo) values ('${orden}','Tablero con humedad')`,
      ),
    );

    // 4. Completa y ya no puede cambiar nada
    await como(TEC, () => db.exec(`update ordenes set estado='completada' where id='${orden}'`));
    await expect(
      como(TEC, () =>
        db.exec(`update orden_pasos set resultado='pendiente' where orden_id='${orden}'`),
      ),
    ).rejects.toThrow();
    await expect(
      como(TEC, () =>
        db.exec(
          `insert into orden_materiales (orden_id, nombre, cantidad, unidad) values ('${orden}','Tarde',1,'u')`,
        ),
      ),
    ).rejects.toThrow();

    // 5. El supervisor ve todo lo necesario para el informe
    const informe = await como(SUPER, async () => ({
      estado: (await q<{ estado: string }>(`select estado from ordenes where id='${orden}'`))[0]!
        .estado,
      evidencias: (await q(`select 1 from evidencias where orden_id='${orden}'`)).length,
      firma: (
        await q<{ firmante: string }>(
          `select firmante from evidencias where orden_id='${orden}' and tipo='firma'`,
        )
      )[0]?.firmante,
      materiales: (await q(`select 1 from orden_materiales where orden_id='${orden}'`)).length,
      comentarios: (await q(`select 1 from comentarios where orden_id='${orden}'`)).length,
      eventos: (
        await q<{ estado_nuevo: string | null }>(
          `select estado_nuevo from eventos_orden where orden_id='${orden}' and tipo='estado_cambiado' order by creado_en, id`,
        )
      ).map((e) => e.estado_nuevo),
    }));
    expect(informe).toEqual({
      estado: 'completada',
      evidencias: 3,
      firma: 'Rosa Quispe',
      materiales: 1,
      comentarios: 1,
      eventos: ['en_camino', 'en_ejecucion', 'completada'],
    });
    const llegada = await q<{ detalle: { distancia_m?: number } }>(
      `select detalle from eventos_orden where orden_id='${orden}' and estado_nuevo='en_ejecucion'`,
    );
    expect(JSON.stringify(llegada[0]!.detalle)).toMatch(/distancia/);

    // 6. Avisos a coordinación y cifras del tablero y del mapa
    const avisos = await como(SUPER, () =>
      q<{ tipo: string }>(
        `select tipo from notificaciones where orden_id='${orden}' order by tipo`,
      ),
    );
    expect(avisos.map((a) => a.tipo)).toEqual(
      expect.arrayContaining(['comentario', 'incidente', 'orden_completada']),
    );
    const tab = await como(SUPER, () =>
      q<{ t: { total: number; completadas: number; a_tiempo: number } }>(
        `select tablero('2027-01-01','2027-01-31') as t`,
      ),
    );
    expect(tab[0]!.t).toMatchObject({ total: 1, completadas: 1 });
    const hoy = (
      await q<{ d: string }>(`select (now() at time zone 'America/Lima')::date::text as d`)
    )[0]!.d;
    const mapa = await como(SUPER, () =>
      q<{ m: { ordenes: { numero: number }[]; tecnicos: { nombre: string }[] } }>(
        `select mapa_del_dia('2027-01-04') as m`,
      ),
    );
    expect(mapa[0]!.m.ordenes).toHaveLength(1);
    const mapaHoy = await como(SUPER, () =>
      q<{ m: { tecnicos: { nombre: string }[] } }>(`select mapa_del_dia('${hoy}') as m`),
    );
    expect(mapaHoy[0]!.m.tecnicos.map((t) => t.nombre)).toContain('Tecnico Uno');
  });
});
