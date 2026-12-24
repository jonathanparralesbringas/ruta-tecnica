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
    expect((await r.buscarOrdenes({ pagina: 1 })).ordenes.length).toBeGreaterThan(0);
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
    expect((await r.buscarOrdenes({ pagina: 1 })).ordenes[0]!.id).toBe(b.id); // la más reciente primero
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

describe('repositorio de demostración · flujo de órdenes', () => {
  it('busca por texto, número, estado, técnico y fecha, y pagina', async () => {
    const r = crearRepositorioDemo(SUPERVISOR);
    for (let i = 0; i < 30; i++) await r.crearOrden(orden({ descripcion: `Trabajo ${i}` }));
    const p1 = await r.buscarOrdenes({ pagina: 1 });
    const p2 = await r.buscarOrdenes({ pagina: 2 });
    expect(p1.total).toBe(33);
    expect(p1.ordenes).toHaveLength(25);
    expect(p2.ordenes).toHaveLength(8);
    expect(p1.ordenes[0]!.numero).toBeGreaterThan(p2.ordenes[0]!.numero);

    expect((await r.buscarOrdenes({ pagina: 1, texto: 'trabajo 7' })).total).toBe(1);
    expect(
      (await r.buscarOrdenes({ pagina: 1, texto: '1', tamano: 100 })).ordenes.some(
        (o) => o.numero === 1,
      ),
    ).toBe(true);
    expect((await r.buscarOrdenes({ pagina: 1, texto: 'AREQUIPA' })).total).toBeGreaterThan(0); // dirección
    expect((await r.buscarOrdenes({ pagina: 1, estado: 'asignada' })).total).toBe(1);
    expect((await r.buscarOrdenes({ pagina: 1, tecnicoId: TECNICO.userId })).total).toBe(2);
    expect((await r.buscarOrdenes({ pagina: 1, clienteId: 'c2' })).total).toBe(1);
    expect(
      (await r.buscarOrdenes({ pagina: 1, desde: '2000-01-01', hasta: '2000-01-02' })).total,
    ).toBe(0);
  });

  it('asignar y reasignar cambian el estado y dejan bitácora', async () => {
    const r = crearRepositorioDemo(SUPERVISOR);
    await r.asignarOrden('o2', TECNICO.userId);
    let d = await r.obtenerOrden('o2');
    expect(d).toMatchObject({ estado: 'asignada', tecnicoNombre: 'Carlos Mendoza' });
    expect(d.eventos.map((e) => e.tipo)).toEqual([
      'orden_creada',
      'tecnico_cambiado',
      'estado_cambiado',
    ]);
    await r.asignarOrden('o2', null);
    d = await r.obtenerOrden('o2');
    expect(d).toMatchObject({ estado: 'pendiente', tecnicoId: null });
    await expect(r.asignarOrden('o2', null)).rejects.toMatchObject({ codigo: 'validacion' });
    await expect(r.asignarOrden('o2', SUPERVISOR.userId)).rejects.toMatchObject({
      codigo: 'validacion',
    });
  });

  it('cancelar guarda el motivo, y una orden cerrada ya no se toca', async () => {
    const r = crearRepositorioDemo(SUPERVISOR);
    await r.cancelarOrden('o1', '  Cliente reprogramó ');
    const d = await r.obtenerOrden('o1');
    expect(d.estado).toBe('cancelada');
    expect(d.eventos.at(-1)).toMatchObject({
      estadoNuevo: 'cancelada',
      motivo: 'Cliente reprogramó',
    });
    await expect(r.cancelarOrden('o1', '')).rejects.toMatchObject({ codigo: 'validacion' });
    await expect(r.asignarOrden('o1', TECNICO.userId)).rejects.toMatchObject({
      codigo: 'validacion',
    });
  });

  it('un técnico no asigna ni cancela', async () => {
    const r = crearRepositorioDemo(TECNICO);
    await expect(r.asignarOrden('o2', TECNICO.userId)).rejects.toMatchObject({ codigo: 'permiso' });
    await expect(r.cancelarOrden('o1', 'x')).rejects.toMatchObject({ codigo: 'permiso' });
  });

  it('las observaciones se guardan al crear', async () => {
    const r = crearRepositorioDemo(SUPERVISOR);
    const o = await r.crearOrden(orden({ observaciones: '  Llevar escalera ' }));
    expect(o.observaciones).toBe('Llevar escalera');
  });
});

describe('avisos, incidentes y tablero de demostración', () => {
  it('el supervisor ve avisos y los marca como leídos; el técnico no recibe los suyos aquí', async () => {
    const r = crearRepositorioDemo(SUPERVISOR);
    const antes = await r.listarAvisos();
    expect(antes.some((a) => !a.leida)).toBe(true);
    await r.marcarAvisosLeidos([antes.find((a) => !a.leida)!.id]);
    expect((await r.listarAvisos()).filter((a) => !a.leida).length).toBe(
      antes.filter((a) => !a.leida).length - 1,
    );
    await r.marcarAvisosLeidos();
    expect((await r.listarAvisos()).every((a) => a.leida)).toBe(true);
    expect(await crearRepositorioDemo(TECNICO).listarAvisos()).toEqual([]);
  });

  it('la orden completada trae su incidente, que el supervisor marca como atendido', async () => {
    const r = crearRepositorioDemo(SUPERVISOR);
    const d = await r.obtenerOrden('o3');
    expect(d.incidentes).toHaveLength(1);
    await expect(crearRepositorioDemo(TECNICO).resolverIncidente('i1')).rejects.toMatchObject({
      codigo: 'permiso',
    });
    await r.resolverIncidente('i1');
    expect((await r.obtenerOrden('o3')).incidentes[0]!.resueltoEn).not.toBeNull();
    await expect(r.resolverIncidente('nada')).rejects.toBeInstanceOf(ErrorDatos);
  });

  it('el tablero cuenta lo mismo que la lista de órdenes y respeta el rango', async () => {
    const r = crearRepositorioDemo(SUPERVISOR);
    const todas = await r.buscarOrdenes({ pagina: 1, tamano: 100 });
    const t = await r.tablero({ desde: '2000-01-01', hasta: '2100-01-01' });
    expect(t.total).toBe(todas.total);
    for (const o of todas.ordenes) expect(t.porEstado[o.estado]).toBeGreaterThan(0);
    expect(Object.values(t.porEstado).reduce((a, b) => a + (b ?? 0), 0)).toBe(t.total);
    expect(t.completadas).toBe(todas.ordenes.filter((o) => o.estado === 'completada').length);
    expect(t.aTiempo).toBeLessThanOrEqual(t.completadas);
    expect(t.minutosPromedio).toBeGreaterThan(0);
    expect((await r.tablero({ desde: '2000-01-01', hasta: '2000-01-02' })).total).toBe(0);
    await expect(r.tablero({ desde: '2027-02-01', hasta: '2027-01-01' })).rejects.toMatchObject({
      codigo: 'validacion',
    });
  });
});

describe('repositorio de demostración · comentarios y mapa', () => {
  it('un comentario nuevo queda con el autor de la sesión y se valida', async () => {
    const repo = crearRepositorioDemo(SUPERVISOR);
    await repo.agregarComentario('o3', '  Todo conforme  ');
    const d = await repo.obtenerOrden('o3');
    const ultimo = d.comentarios.at(-1)!;
    expect(ultimo.texto).toBe('Todo conforme');
    expect(ultimo.autorNombre).toBe(SUPERVISOR.perfil.nombreCompleto);
    await expect(repo.agregarComentario('o3', '   ')).rejects.toBeInstanceOf(ErrorDatos);
    await expect(repo.agregarComentario('o3', 'x'.repeat(1001))).rejects.toBeInstanceOf(ErrorDatos);
  });

  it('el mapa del día separa los sitios con y sin ubicación', async () => {
    const repo = crearRepositorioDemo(SUPERVISOR);
    const creada = await repo.crearOrden(orden({ programadaPara: '2027-03-10T09:00' }));
    const sin = await repo.crearOrden(
      orden({ clienteId: 'c3', sitioId: 's3', programadaPara: '2027-03-10T10:00' }),
    );
    const m = await repo.mapaDelDia('2027-03-10');
    expect(m.ordenes.some((o) => o.id === creada.id)).toBe(true);
    expect(m.ordenes.every((o) => Number.isFinite(o.latitud))).toBe(true);
    expect(m.sinCoordenadas + m.ordenes.length).toBe(2);
    expect(sin.id).toBeTruthy();
    expect((await repo.mapaDelDia('2030-01-01')).ordenes).toHaveLength(0);
  });
});
