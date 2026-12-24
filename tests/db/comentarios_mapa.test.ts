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

const listo = async (tec = TEC) => {
  const id = await nueva(tec);
  await cambiar(tec, id, 'en_camino');
  await cambiar(tec, id, 'en_ejecucion');
  return id;
};
const avisos = (usuario: string, tipo: string) =>
  q<{ cuerpo: string; orden_id: string }>(
    `select cuerpo, orden_id from notificaciones where usuario_id='${usuario}' and tipo='${tipo}'`,
  );

describe('comentarios', () => {
  const comentar = (quien: string, orden: string, texto: string, id?: string) =>
    como(quien, () =>
      db.exec(
        `insert into comentarios (${id ? 'id,' : ''}orden_id, texto) values (${id ? `'${id}',` : ''}'${orden}','${texto}')`,
      ),
    );

  it('técnico y supervisor se escriben con autor, fecha y empresa puestos por el servidor', async () => {
    const id = await listo();
    await comentar(TEC, id, '  El cliente pidió pasar después  ');
    await comentar(SUPER, id, 'De acuerdo, reprogramo');
    const r = await como(SUPER, () =>
      q<{ texto: string; autor_id: string; empresa_id: string }>(
        `select texto, autor_id, empresa_id from comentarios where orden_id='${id}' order by creado_en, id`,
      ),
    );
    expect(r).toEqual([
      { texto: 'El cliente pidió pasar después', autor_id: TEC, empresa_id: E1 },
      { texto: 'De acuerdo, reprogramo', autor_id: SUPER, empresa_id: E1 },
    ]);
  });

  it('no se puede hacerse pasar por otro, ni comentar órdenes ajenas, ni escribir en blanco', async () => {
    const id = await listo();
    await expect(
      como(TEC, () =>
        db.exec(
          `insert into comentarios (orden_id, texto, autor_id) values ('${id}','x','${SUPER}')`,
        ),
      ),
    ).resolves.not.toThrow();
    expect(
      (await q<{ autor_id: string }>(`select autor_id from comentarios where texto='x'`))[0]!
        .autor_id,
    ).toBe(TEC);
    const ajena = await nueva(TEC2);
    await expect(comentar(TEC, ajena, 'no es mía')).rejects.toThrow();
    await expect(comentar(TEC_E2, id, 'otra empresa')).rejects.toThrow();
    await expect(comentar(TEC, id, '   ')).rejects.toThrow();
    await expect(comentar(TEC, id, 'a'.repeat(1001))).rejects.toThrow();
  });

  it('un técnico solo lee los comentarios de sus órdenes y nadie los edita ni los borra', async () => {
    const id = await listo();
    await comentar(SUPER, id, 'Llama al llegar');
    expect(
      await como(TEC2, () => q(`select 1 from comentarios where orden_id='${id}'`)),
    ).toHaveLength(0);
    expect(
      await como(TEC, () => q(`select 1 from comentarios where orden_id='${id}'`)),
    ).toHaveLength(1);
    await expect(
      como(SUPER, () => db.exec(`update comentarios set texto='otro' where orden_id='${id}'`)),
    ).rejects.toThrow();
    await expect(
      como(SUPER, () => db.exec(`delete from comentarios where orden_id='${id}'`)),
    ).rejects.toThrow();
  });

  it('repetir el mismo id da error de duplicado y no crea otro comentario', async () => {
    const id = await listo();
    const cid = 'e0000000-0000-4000-8000-0000000000aa';
    await comentar(TEC, id, 'Sin señal', cid);
    await expect(comentar(TEC, id, 'Sin señal', cid)).rejects.toThrow(/duplicate|unique|llave/i);
    expect(await q(`select 1 from comentarios where id='${cid}'`)).toHaveLength(1);
  });

  it('avisa a la otra parte y no a quien escribe', async () => {
    const id = await listo();
    await comentar(TEC, id, 'Falta una escalera');
    expect(
      (await avisos(SUPER, 'comentario')).some(
        (a) => a.orden_id === id && /Tecnico Uno: Falta/.test(a.cuerpo),
      ),
    ).toBe(true);
    expect((await avisos(TEC, 'comentario')).some((a) => a.orden_id === id)).toBe(false);
    await comentar(SUPER, id, 'Te la llevan');
    expect(
      (await avisos(TEC, 'comentario')).some(
        (a) => a.orden_id === id && /Super: Te la llevan/.test(a.cuerpo),
      ),
    ).toBe(true);
  });
});

describe('mapa del día', () => {
  const mapa = (quien: string, dia = '2027-01-04') =>
    como(quien, async () => (await q<{ m: Mapa }>(`select mapa_del_dia('${dia}') as m`))[0]!.m);
  interface Mapa {
    ordenes: {
      id: string;
      numero: number;
      estado: string;
      latitud: number;
      sitio: string;
      tecnico: string | null;
    }[];
    sin_coordenadas: number;
    tecnicos: {
      id: string;
      nombre: string;
      latitud: number;
      longitud: number;
      orden_numero: number;
    }[];
  }

  it('lista los sitios con coordenadas, cuenta los que no y trae al técnico con su última ubicación', async () => {
    const a = await nueva(TEC, C1, S1);
    await nueva(TEC, C2, S2); // sin coordenadas
    await cambiar(TEC, a, 'en_camino');
    await como(TEC, async () => {
      await db.exec(
        `select set_config('request.headers', '${JSON.stringify({ 'x-latitud': '-12.0470', 'x-longitud': '-77.0430' })}', false)`,
      );
      try {
        await db.exec(`update ordenes set estado='en_ejecucion' where id='${a}'`);
      } finally {
        await db.exec(`select set_config('request.headers', '', false)`);
      }
    });
    const m = await mapa(
      SUPER,
      new Date().toISOString().slice(0, 10) === '2027-01-04' ? '2027-01-04' : '2027-01-04',
    );
    expect(
      m.ordenes.some((o) => o.id === a && o.estado === 'en_ejecucion' && o.sitio === 'Sede'),
    ).toBe(true);
    expect(m.sin_coordenadas).toBeGreaterThan(0);
    expect(m.ordenes.every((o) => o.latitud !== null)).toBe(true);
    // la ubicación del evento se guarda con la fecha real de hoy, no la programada: se consulta con hoy
    const hoy = (
      await q<{ d: string }>(`select (now() at time zone 'America/Lima')::date::text as d`)
    )[0]!.d;
    const mh = await mapa(SUPER, hoy);
    expect(
      mh.tecnicos.some((t) => t.nombre === 'Tecnico Uno' && Math.abs(t.latitud - -12.047) < 0.0001),
    ).toBe(true);
  });

  it('un técnico solo ve lo suyo y otra empresa no ve nada; un día sin órdenes viene vacío', async () => {
    const t = await mapa(TEC);
    expect(t.ordenes.every((o) => o.tecnico === 'Tecnico Uno')).toBe(true);
    const otra = await mapa(TEC_E2);
    expect(otra.ordenes).toHaveLength(0);
    expect(otra.tecnicos).toHaveLength(0);
    expect((await mapa(SUPER, '2030-05-05')).ordenes).toHaveLength(0);
    await expect(mapa(SUPER, '')).rejects.toThrow();
  });
});
