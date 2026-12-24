import { describe, expect, it } from 'vitest';
import {
  aCliente,
  aEvento,
  aOrden,
  aOrdenBusqueda,
  aSitio,
  aTipoServicio,
  aUsuario,
  limitesDelDia,
  traducirError,
} from './supabase';

describe('traducirError', () => {
  it('permisos (RLS o función)', () => {
    expect(
      traducirError({ code: '42501', message: 'new row violates row-level security policy' })
        .codigo,
    ).toBe('permiso');
    expect(
      traducirError({
        code: 'P0001',
        message: 'Solo un administrador puede definir tipos de servicio',
      }).codigo,
    ).toBe('permiso');
  });
  it('duplicados, referencias rotas y datos inválidos', () => {
    expect(traducirError({ code: '23505', message: 'duplicate key' }).codigo).toBe('duplicado');
    expect(traducirError({ code: '23503', message: 'fk' }).codigo).toBe('validacion');
    expect(traducirError({ code: '23514', message: 'check' }).codigo).toBe('validacion');
    expect(traducirError({ code: '22004', message: 'Falta la fecha' }).codigo).toBe('validacion');
  });
  it('sin código es un problema de conexión', () => {
    expect(traducirError({ message: 'TypeError: Failed to fetch' }).codigo).toBe('red');
    expect(traducirError(null).codigo).toBe('red');
  });
  it('no filtra el texto técnico al usuario', () => {
    const e = traducirError({
      code: 'XX000',
      message: 'relation "x" does not exist at character 14',
    });
    expect(e.message).not.toMatch(/relation|character/);
  });
});

describe('conversión de filas', () => {
  it('cliente', () => {
    expect(
      aCliente({ id: '1', nombre: 'A', documento: null, correo: 'a@b.pe', telefono: undefined }),
    ).toEqual({
      id: '1',
      nombre: 'A',
      documento: null,
      correo: 'a@b.pe',
      telefono: null,
    });
  });
  it('sitio: numeric llega como texto y se convierte a número', () => {
    const s = aSitio({
      id: 's',
      cliente_id: 'c',
      nombre: 'N',
      direccion: 'D',
      latitud: '-12.046400',
      longitud: '-77.042800',
    });
    expect(s).toMatchObject({
      clienteId: 'c',
      latitud: -12.0464,
      longitud: -77.0428,
      referencia: null,
    });
    expect(
      aSitio({
        id: 's',
        cliente_id: 'c',
        nombre: 'N',
        direccion: 'D',
        latitud: null,
        longitud: null,
      }).latitud,
    ).toBeNull();
  });
  it('tipo de servicio: ordena los pasos', () => {
    const t = aTipoServicio({
      id: 't',
      nombre: 'T',
      activo: true,
      duracion_estimada_min: 60,
      tipo_servicio_pasos: [
        { orden: 2, descripcion: 'B', obligatorio: false },
        { orden: 1, descripcion: 'A', obligatorio: true },
      ],
    });
    expect(t.pasos.map((p) => p.descripcion)).toEqual(['A', 'B']);
    expect(t.duracionEstimadaMin).toBe(60);
  });
  it('orden: toma los nombres de las relaciones, y sin técnico queda nulo', () => {
    const o = aOrden({
      id: 'o',
      numero: '12',
      cliente_id: 'c',
      sitio_id: 's',
      tipo_servicio_id: null,
      tecnico_id: null,
      prioridad: 'alta',
      estado: 'pendiente',
      descripcion: null,
      programada_para: '2027-01-04T14:00:00+00:00',
      clientes: { nombre: 'Cliente' },
      sitios: { nombre: 'Sitio' },
      tipos_servicio: null,
      tecnico: null,
    });
    expect(o).toMatchObject({
      numero: 12,
      clienteNombre: 'Cliente',
      sitioNombre: 'Sitio',
      tipoServicioNombre: null,
      tecnicoNombre: null,
    });
    expect(
      aOrden({
        id: 'o',
        numero: 1,
        cliente_id: 'c',
        sitio_id: 's',
        tecnico_id: 't',
        clientes: null,
        sitios: null,
        tecnico: { nombre_completo: 'Ana' },
        prioridad: 'normal',
        estado: 'asignada',
        programada_para: 'x',
      }).tecnicoNombre,
    ).toBe('Ana');
  });
  it('usuario: un rol desconocido no se vuelve administrador', () => {
    expect(aUsuario({ id: 'u', nombre_completo: 'X', rol: 'admin', activo: true }).rol).toBe(
      'admin',
    );
    expect(aUsuario({ id: 'u', nombre_completo: 'X', rol: 'jefazo', activo: true }).rol).toBe(
      'tecnico',
    );
  });
});

describe('búsqueda de órdenes y bitácora', () => {
  it('limitesDelDia: el hasta incluye todo ese día', () => {
    const { desde, hasta } = limitesDelDia('2027-01-04', '2027-01-04');
    expect(new Date(hasta!).getTime() - new Date(desde!).getTime()).toBeGreaterThanOrEqual(
      23 * 3600 * 1000,
    );
    expect(limitesDelDia()).toEqual({ desde: null, hasta: null });
    expect(limitesDelDia('no-es-fecha', undefined).desde).toBeNull();
  });

  it('aOrdenBusqueda toma los nombres que ya trae la función', () => {
    const o = aOrdenBusqueda({
      id: 'o',
      numero: 7,
      cliente_id: 'c',
      cliente_nombre: 'Torre',
      sitio_id: 's',
      sitio_nombre: 'Sede',
      tipo_servicio_id: null,
      tipo_servicio_nombre: null,
      tecnico_id: 't',
      tecnico_nombre: 'Ana',
      prioridad: 'alta',
      estado: 'asignada',
      descripcion: null,
      observaciones: 'Llevar escalera',
      programada_para: '2027-01-04T14:00:00+00:00',
      total: 40,
    });
    expect(o).toMatchObject({
      numero: 7,
      clienteNombre: 'Torre',
      tecnicoNombre: 'Ana',
      observaciones: 'Llevar escalera',
    });
  });

  it('aEvento lee origen, motivo y nombres del detalle, y es tolerante con datos raros', () => {
    const e = aEvento({
      id: 'e',
      tipo: 'estado_cambiado',
      estado_anterior: 'asignada',
      estado_nuevo: 'cancelada',
      creado_en: '2027-01-04T10:00:00Z',
      usuario: { nombre_completo: 'Lucía' },
      detalle: { origen: 'panel', motivo: 'Cliente canceló' },
    });
    expect(e).toMatchObject({
      usuarioNombre: 'Lucía',
      origen: 'panel',
      motivo: 'Cliente canceló',
      estadoNuevo: 'cancelada',
    });
    const raro = aEvento({ id: 'e', tipo: 'x', creado_en: 'y', detalle: null, usuario: null });
    expect(raro).toMatchObject({ origen: 'desconocido', motivo: null, usuarioNombre: null });
  });

  it('los errores de reglas de negocio llegan con su mensaje', () => {
    const e = traducirError({ code: 'RT001', message: 'La orden ya tiene ese técnico' });
    expect(e).toMatchObject({ codigo: 'validacion', message: 'La orden ya tiene ese técnico' });
  });
});
