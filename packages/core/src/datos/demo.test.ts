import { describe, expect, it } from 'vitest';
import { USUARIOS_DEMO } from '../auth-demo';
import { crearRepositorioDemo } from './demo';
import { ErrorDatos } from './tipos';

const sesionDe = (i: number) => {
  const u = USUARIOS_DEMO[i]!;
  return { userId: u.userId, email: u.email, perfil: u.perfil };
};
const TECNICO = sesionDe(0);
const SUPERVISOR = sesionDe(1);
const ADMIN = sesionDe(2);

const orden = (extra = {}) => ({
  clienteId: 'c1',
  sitioId: 's1',
  prioridad: 'alta' as const,
  programadaPara: '2027-01-04T09:00',
  ...extra,
});

describe('repositorio de demostración', () => {
  it('trae datos de ejemplo listos para usar', async () => {
    const r = crearRepositorioDemo(SUPERVISOR);
    expect((await r.listarClientes()).length).toBeGreaterThan(1);
    expect((await r.listarSitios()).length).toBeGreaterThan(1);
    expect((await r.listarTiposServicio())[0]!.pasos.length).toBeGreaterThan(0);
    expect((await r.listarOrdenes()).length).toBeGreaterThan(0);
  });

  it('clientes: crea, valida y actualiza', async () => {
    const r = crearRepositorioDemo(SUPERVISOR);
    const c = await r.crearCliente({ nombre: '  Hotel Sol  ', correo: 'h@sol.pe' });
    expect(c).toMatchObject({ nombre: 'Hotel Sol', correo: 'h@sol.pe', telefono: null });
    await expect(r.crearCliente({ nombre: '' })).rejects.toMatchObject({ codigo: 'validacion' });
    const e = await r.actualizarCliente(c.id, { nombre: 'Hotel Sol Perú' });
    expect(e.nombre).toBe('Hotel Sol Perú');
    expect((await r.listarClientes()).map((x) => x.nombre)).toContain('Hotel Sol Perú');
  });

  it('sitios: guarda la ubicación como números y rechaza una ubicación a medias', async () => {
    const r = crearRepositorioDemo(SUPERVISOR);
    const s = await r.crearSitio('c1', {
      nombre: 'Anexo',
      direccion: 'Calle 1',
      latitud: '-12,05',
      longitud: '-77.04',
    });
    expect(s).toMatchObject({ clienteId: 'c1', latitud: -12.05, longitud: -77.04 });
    await expect(
      r.crearSitio('c1', { nombre: 'X', direccion: 'Y', latitud: '-12' }),
    ).rejects.toMatchObject({ codigo: 'validacion' });
    await expect(r.crearSitio('no-existe', { nombre: 'X', direccion: 'Y' })).rejects.toBeInstanceOf(
      ErrorDatos,
    );
  });

  it('órdenes: sin técnico queda pendiente, con técnico asignada, y el número crece', async () => {
    const r = crearRepositorioDemo(SUPERVISOR);
    const a = await r.crearOrden(orden());
    const b = await r.crearOrden(orden({ tecnicoId: TECNICO.userId, tipoServicioId: 't1' }));
    expect(a.estado).toBe('pendiente');
    expect(b).toMatchObject({
      estado: 'asignada',
      tecnicoNombre: 'Carlos Mendoza',
      tipoServicioNombre: expect.any(String),
    });
    expect(b.numero).toBe(a.numero + 1);
    expect((await r.listarOrdenes())[0]!.id).toBe(b.id); // la más reciente primero
  });

  it('órdenes: el sitio debe ser del cliente, y el técnico debe ser un técnico', async () => {
    const r = crearRepositorioDemo(SUPERVISOR);
    await expect(r.crearOrden(orden({ sitioId: 's2' }))).rejects.toMatchObject({
      codigo: 'validacion',
    });
    await expect(r.crearOrden(orden({ tecnicoId: ADMIN.userId }))).rejects.toMatchObject({
      codigo: 'validacion',
    });
    await expect(r.crearOrden(orden({ programadaPara: '' }))).rejects.toMatchObject({
      codigo: 'validacion',
    });
  });

  it('un técnico no puede crear órdenes', async () => {
    await expect(crearRepositorioDemo(TECNICO).crearOrden(orden())).rejects.toMatchObject({
      codigo: 'permiso',
    });
  });

  it('tipos de servicio: solo el administrador los crea; los pasos se numeran en orden', async () => {
    const datos = {
      nombre: 'Revisión',
      pasos: [
        { descripcion: 'A', obligatorio: true },
        { descripcion: 'B', obligatorio: false },
      ],
    };
    await expect(crearRepositorioDemo(SUPERVISOR).crearTipoServicio(datos)).rejects.toMatchObject({
      codigo: 'permiso',
    });
    const t = await crearRepositorioDemo(ADMIN).crearTipoServicio({
      ...datos,
      duracionEstimadaMin: '45',
    });
    expect(t.duracionEstimadaMin).toBe(45);
    expect(t.pasos).toEqual([
      { orden: 1, descripcion: 'A', obligatorio: true },
      { orden: 2, descripcion: 'B', obligatorio: false },
    ]);
    await expect(
      crearRepositorioDemo(ADMIN).crearTipoServicio({ nombre: 'X', pasos: [] }),
    ).rejects.toMatchObject({ codigo: 'validacion' });
  });

  it('usuarios: el supervisor los ve, solo el administrador los crea, con clave temporal y sin duplicar correos', async () => {
    await expect(crearRepositorioDemo(TECNICO).listarUsuarios()).rejects.toMatchObject({
      codigo: 'permiso',
    });
    expect(await crearRepositorioDemo(SUPERVISOR).listarUsuarios()).toHaveLength(3);
    await expect(
      crearRepositorioDemo(SUPERVISOR).crearUsuario({
        nombreCompleto: 'X',
        correo: 'x@y.pe',
        rol: 'tecnico',
      }),
    ).rejects.toMatchObject({ codigo: 'permiso' });
    const r = crearRepositorioDemo(ADMIN);
    const nuevo = await r.crearUsuario({
      nombreCompleto: 'Luis Soto',
      correo: ' LUIS@Empresa.pe ',
      rol: 'tecnico',
    });
    expect(nuevo.usuario).toMatchObject({
      correo: 'luis@empresa.pe',
      rol: 'tecnico',
      activo: true,
    });
    expect(nuevo.claveTemporal.length).toBeGreaterThanOrEqual(10);
    await expect(
      r.crearUsuario({ nombreCompleto: 'Otro', correo: 'luis@empresa.pe', rol: 'tecnico' }),
    ).rejects.toMatchObject({ codigo: 'duplicado' });
  });

  it('usuarios: se desactiva a otros pero no a uno mismo, y un desactivado no recibe órdenes', async () => {
    const r = crearRepositorioDemo(ADMIN);
    await expect(r.cambiarActivoUsuario(ADMIN.userId, false)).rejects.toMatchObject({
      codigo: 'validacion',
    });
    const u = await r.cambiarActivoUsuario(TECNICO.userId, false);
    expect(u.activo).toBe(false);
    await expect(r.crearOrden(orden({ tecnicoId: TECNICO.userId }))).rejects.toMatchObject({
      codigo: 'validacion',
    });
    expect((await r.cambiarActivoUsuario(TECNICO.userId, true)).activo).toBe(true);
  });
});
