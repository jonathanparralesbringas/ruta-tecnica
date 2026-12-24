// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import type { MapaDia, RepositorioDatos } from '@ruta/core';

const marcas: string[] = [];
vi.mock('leaflet', () => {
  const capa = () => ({ bindPopup: () => ({ addTo: () => undefined }), addTo: () => undefined });
  const mapa = { setView: vi.fn(), fitBounds: vi.fn(), remove: vi.fn() };
  return {
    default: {
      map: () => mapa,
      tileLayer: () => ({ addTo: () => undefined }),
      circleMarker: (_p: unknown, o: { fillColor: string }) => {
        marcas.push(o.fillColor);
        return capa();
      },
      marker: () => capa(),
      divIcon: () => ({}),
    },
  };
});
vi.mock('leaflet/dist/leaflet.css', () => ({}));

const { Mapa, COLOR_ESTADO } = await import('./paginas/Mapa');

const datos: MapaDia = {
  ordenes: [
    {
      id: 'a',
      numero: 1,
      estado: 'completada',
      cliente: 'Sol',
      sitio: 'Sede',
      latitud: -12,
      longitud: -77,
      tecnico: 'Ana',
    },
    {
      id: 'b',
      numero: 2,
      estado: 'en_ejecucion',
      cliente: 'Mar',
      sitio: 'Planta',
      latitud: -12.1,
      longitud: -77.1,
      tecnico: null,
    },
  ],
  sinCoordenadas: 2,
  tecnicos: [
    {
      id: 't',
      nombre: 'Ana',
      latitud: -12,
      longitud: -77,
      cuando: '2027-01-05T15:00:00Z',
      ordenNumero: 1,
    },
  ],
};
const repoCon = (m: MapaDia) => ({ mapaDelDia: async () => m }) as unknown as RepositorioDatos;

describe('Mapa del día', () => {
  it('pinta cada sitio con el color de su estado y avisa de los que no tienen ubicación', async () => {
    marcas.length = 0;
    render(<Mapa repo={repoCon(datos)} />);
    expect(await screen.findByRole('list', { name: 'Colores por estado' })).toBeInTheDocument();
    expect(screen.getByText(/2 órdenes no salen en el mapa/)).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Órdenes del día' })).toBeInTheDocument();
    await vi.waitFor(() =>
      expect(marcas).toEqual([COLOR_ESTADO.completada, COLOR_ESTADO.en_ejecucion]),
    );
  });

  it('sin nada que mostrar explica por qué y cambia al elegir otro día', async () => {
    const llamadas: string[] = [];
    const repo = {
      mapaDelDia: async (d: string) => {
        llamadas.push(d);
        return { ordenes: [], sinCoordenadas: 1, tecnicos: [] };
      },
    } as unknown as RepositorioDatos;
    render(<Mapa repo={repo} />);
    expect(await screen.findByText(/sus sitios no tienen ubicación/)).toBeInTheDocument();
    const campo = screen.getByLabelText('Día');
    fireEvent.change(campo, { target: { value: '2027-02-01' } });
    await vi.waitFor(() => expect(llamadas.at(-1)).toBe('2027-02-01'));
  });
});
