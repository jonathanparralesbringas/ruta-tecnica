import { describe, expect, it } from 'vitest';
import { describirUbicacion } from './eventos';
import type { EventoOrden } from './tipos';

const evento = (e: Partial<EventoOrden>): EventoOrden => ({
  id: 'e',
  tipo: 'estado_cambiado',
  estadoAnterior: 'en_camino',
  estadoNuevo: 'en_ejecucion',
  usuarioNombre: 'Carlos',
  creadoEn: '2027-01-02T10:00:00Z',
  origen: 'app',
  motivo: null,
  tecnicoAnterior: null,
  tecnicoNuevo: null,
  latitud: null,
  longitud: null,
  distanciaM: null,
  fueraDeRango: null,
  sinUbicacion: false,
  ubicacion: null,
  ocurrioEn: null,
  ...e,
});

describe('describirUbicacion', () => {
  it('en rango: informa la distancia sin alerta', () => {
    expect(
      describirUbicacion(evento({ distanciaM: 50, fueraDeRango: false, latitud: -12 })),
    ).toEqual({
      texto: 'Ubicación al llegar: a 50 m del sitio',
      alerta: false,
    });
  });
  it('fuera de rango: alerta, y dice «al terminar» al completar', () => {
    expect(
      describirUbicacion(
        evento({ estadoNuevo: 'completada', distanciaM: 480, fueraDeRango: true }),
      ),
    ).toEqual({ texto: 'Fuera de rango al terminar: a 480 m del sitio', alerta: true });
  });
  it('sin ubicación: distingue permiso denegado de otra causa', () => {
    expect(
      describirUbicacion(evento({ sinUbicacion: true, ubicacion: 'denegada' }))!.texto,
    ).toMatch(/no dio permiso/);
    expect(describirUbicacion(evento({ sinUbicacion: true }))!.texto).toMatch(/no se pudo obtener/);
    expect(describirUbicacion(evento({ sinUbicacion: true }))!.alerta).toBe(true);
  });
  it('ubicación sin coordenadas del sitio: solo la registra', () => {
    expect(describirUbicacion(evento({ latitud: -12, longitud: -77 }))!.alerta).toBe(false);
  });
  it('otros cambios de estado no llevan línea de ubicación', () => {
    expect(describirUbicacion(evento({ estadoNuevo: 'en_camino' }))).toBeNull();
    expect(
      describirUbicacion(evento({ tipo: 'orden_creada', estadoNuevo: 'pendiente' })),
    ).toBeNull();
  });
});
