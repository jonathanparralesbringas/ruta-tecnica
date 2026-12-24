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
      ('${S2}','${E1}','${C2}','Anexo','Jr. Lima 200');
    insert into sitios (id, empresa_id, cliente_id, nombre, direccion, latitud, longitud) values
      ('${S1}','${E1}','${C1}','Sede','Av. Arequipa 100',-12.0464,-77.0428);
  `);
});

afterAll(async () => {
  await db?.close();
});

// Un punto a ~metros al norte del sitio (1 grado de latitud ≈ 111 195 m).
const lat = (metros: number) => (-12.0464 + metros / 111195).toFixed(6);

const conCabeceras = (cab: Record<string, string>, id: string, quien: string, nuevo: string) =>
  como(quien, async () => {
    await db.exec(`select set_config('request.headers', '${JSON.stringify(cab)}', false)`);
    try {
      await db.exec(`update ordenes set estado='${nuevo}' where id='${id}'`);
    } finally {
      await db.exec(`select set_config('request.headers', '', false)`);
    }
  });
const detalle = async (id: string, nuevo: string) =>
  (
    await q<{ detalle: Record<string, unknown>; latitud: string | null }>(
      `select detalle, latitud from eventos_orden where orden_id='${id}' and estado_nuevo='${nuevo}'`,
    )
  )[0]!;
const listo = async (sitio = S1) => {
  const id = await nueva(TEC, sitio === S1 ? C1 : C2, sitio);
  await cambiar(TEC, id, 'en_camino');
  return id;
};

describe('distancia entre dos puntos', () => {
  it('es 0 en el mismo punto, simétrica y razonable', async () => {
    const [r] = await q<{ a: number; b: number; c: number; d: number }>(`select
      distancia_metros(-12.0464,-77.0428,-12.0464,-77.0428) a,
      distancia_metros(0,0,1,0) b,
      distancia_metros(-12.0464,-77.0428,-12.0500,-77.0400) c,
      distancia_metros(-12.0500,-77.0400,-12.0464,-77.0428) d`);
    expect(r!.a).toBe(0);
    expect(r!.b).toBeGreaterThan(111_000);
    expect(r!.b).toBeLessThan(111_400);
    expect(r!.c).toBe(r!.d);
    expect(r!.c).toBeGreaterThan(400);
    expect(r!.c).toBeLessThan(600);
  });
});

describe('ubicación al llegar y al terminar', () => {
  it('a menos de 200 m queda en rango, con la distancia y las coordenadas guardadas', async () => {
    const id = await listo();
    await conCabeceras(
      { 'x-latitud': lat(50), 'x-longitud': '-77.0428', 'x-origen': 'app' },
      id,
      TEC,
      'en_ejecucion',
    );
    const e = await detalle(id, 'en_ejecucion');
    expect(e.detalle.fuera_de_rango).toBe(false);
    expect(Number(e.detalle.distancia_m)).toBeGreaterThan(40);
    expect(Number(e.detalle.distancia_m)).toBeLessThan(60);
    expect(Number(e.latitud)).toBeCloseTo(Number(lat(50)), 5);
  });

  it('a más de 200 m queda marcada como fuera de rango, pero el trabajo sigue', async () => {
    const id = await listo();
    await conCabeceras(
      { 'x-latitud': lat(450), 'x-longitud': '-77.0428' },
      id,
      TEC,
      'en_ejecucion',
    );
    expect((await estado(id)).estado).toBe('en_ejecucion');
    const e = await detalle(id, 'en_ejecucion');
    expect(e.detalle.fuera_de_rango).toBe(true);
    expect(Number(e.detalle.distancia_m)).toBeGreaterThan(400);
  });

  it('también se comprueba al terminar', async () => {
    const id = await listo();
    await conCabeceras({ 'x-latitud': lat(10), 'x-longitud': '-77.0428' }, id, TEC, 'en_ejecucion');
    await db.exec(`update ordenes set motivo_sin_firma='x' where id='${id}'`);
    await conCabeceras({ 'x-latitud': lat(900), 'x-longitud': '-77.0428' }, id, TEC, 'completada');
    expect((await detalle(id, 'completada')).detalle.fuera_de_rango).toBe(true);
  });

  it('sin ubicación el trabajo sigue y el evento dice por qué', async () => {
    const id = await listo();
    await conCabeceras({ 'x-ubicacion': 'denegada' }, id, TEC, 'en_ejecucion');
    const e = await detalle(id, 'en_ejecucion');
    expect(e.detalle.sin_ubicacion).toBe(true);
    expect(e.detalle.ubicacion).toBe('denegada');
    expect(e.detalle.fuera_de_rango).toBeUndefined();
    expect(e.latitud).toBeNull();
  });

  it('coordenadas imposibles o a medias se ignoran', async () => {
    const id = await listo();
    await conCabeceras({ 'x-latitud': '95', 'x-longitud': '-77' }, id, TEC, 'en_ejecucion');
    const e = await detalle(id, 'en_ejecucion');
    expect(e.latitud).toBeNull();
    expect(e.detalle.sin_ubicacion).toBe(true);
    const b = await listo();
    await conCabeceras({ 'x-latitud': '-12.04' }, b, TEC, 'en_ejecucion');
    expect((await detalle(b, 'en_ejecucion')).latitud).toBeNull();
  });

  it('si el sitio no tiene coordenadas no hay distancia ni «fuera de rango»', async () => {
    const id = await listo(S2);
    await conCabeceras({ 'x-latitud': lat(0), 'x-longitud': '-77.0428' }, id, TEC, 'en_ejecucion');
    const e = await detalle(id, 'en_ejecucion');
    expect(e.detalle.distancia_m).toBeUndefined();
    expect(e.detalle.fuera_de_rango).toBeUndefined();
    expect(e.latitud).not.toBeNull();
  });

  it('salir hacia el sitio y los cambios de un supervisor no se controlan', async () => {
    const id = await nueva(TEC);
    await conCabeceras({ 'x-latitud': lat(5000), 'x-longitud': '-77.0428' }, id, TEC, 'en_camino');
    expect((await detalle(id, 'en_camino')).detalle.fuera_de_rango).toBeUndefined();
    await conCabeceras({}, id, SUPER, 'asignada');
    expect((await detalle(id, 'asignada')).detalle.sin_ubicacion).toBeUndefined();
  });
});

describe('firma del cliente', () => {
  const firmar = (quien: string, id: string, firmante: string | null = "'Rosa Medina'", n = 1) =>
    como(quien, () =>
      db.exec(`insert into evidencias (empresa_id, orden_id, tipo, ruta_archivo, creada_por, firmante)
               values ('${E1}','${id}','firma','${E1}/${id}/firma${n}.png','${quien}',${firmante})`),
    );
  const ejecutando = async () => {
    const id = await listo();
    await cambiar(TEC, id, 'en_ejecucion');
    return id;
  };
  const completar = (id: string) =>
    como(TEC, () => db.exec(`update ordenes set estado='completada' where id='${id}'`));

  it('no se completa sin firma ni motivo', async () => {
    const id = await ejecutando();
    await expect(completar(id)).rejects.toThrow(/firma del cliente/i);
    expect((await estado(id)).estado).toBe('en_ejecucion');
  });

  it('se completa con la firma guardada', async () => {
    const id = await ejecutando();
    await firmar(TEC, id);
    await completar(id);
    expect((await estado(id)).estado).toBe('completada');
  });

  it('se completa con un motivo escrito, pero no con uno en blanco', async () => {
    const id = await ejecutando();
    await como(TEC, () => db.exec(`update ordenes set motivo_sin_firma='   ' where id='${id}'`));
    await expect(completar(id)).rejects.toThrow(/firma del cliente/i);
    await como(TEC, () =>
      db.exec(`update ordenes set motivo_sin_firma='El cliente no estaba' where id='${id}'`),
    );
    await completar(id);
    expect((await estado(id)).estado).toBe('completada');
  });

  it('la firma lleva nombre, es una sola y la agrega solo quien está en ejecución', async () => {
    const id = await ejecutando();
    await expect(firmar(TEC, id, 'null')).rejects.toThrow(/nombre de quien firma/i);
    await expect(firmar(TEC, id, "'   '")).rejects.toThrow(/check/i);
    await firmar(TEC, id);
    await expect(firmar(TEC, id, "'Otro'", 2)).rejects.toThrow(/ya tiene firma/i);
    const antes = await nueva(TEC);
    await expect(firmar(TEC, antes)).rejects.toThrow(/en ejecución/i);
  });

  it('una foto no lleva firmante', async () => {
    const id = await ejecutando();
    await expect(
      como(TEC, () =>
        db.exec(`insert into evidencias (empresa_id, orden_id, tipo, etiqueta, ruta_archivo, creada_por, firmante)
                 values ('${E1}','${id}','foto','antes','${E1}/${id}/f.jpg','${TEC}','Ana')`),
      ),
    ).rejects.toThrow(/solo la firma/i);
  });

  it('el motivo solo se escribe en ejecución y solo en su orden', async () => {
    const antes = await nueva(TEC);
    await expect(
      como(TEC, () => db.exec(`update ordenes set motivo_sin_firma='x' where id='${antes}'`)),
    ).rejects.toThrow(/en ejecución/i);
    const ajena = await ejecutando();
    await como(TEC2, () =>
      db.exec(`update ordenes set motivo_sin_firma='intruso' where id='${ajena}'`),
    );
    expect(
      (
        await q<{ m: string | null }>(`select motivo_sin_firma m from ordenes where id='${ajena}'`)
      )[0]!.m,
    ).toBeNull();
  });

  it('el supervisor ve la firma y su firmante', async () => {
    const id = await ejecutando();
    await firmar(TEC, id);
    const v = await como(SUPER, () =>
      q<{ firmante: string }>(
        `select firmante from evidencias where orden_id='${id}' and tipo='firma'`,
      ),
    );
    expect(v[0]!.firmante).toBe('Rosa Medina');
  });
});
