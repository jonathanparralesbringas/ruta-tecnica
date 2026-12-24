import { describe, expect, it } from 'vitest';
import { type Orden } from '@ruta/core';
import { COLUMNAS, MAX_FILAS_EXCEL, filasDeExcel, generarExcel, traerTodas } from './exportar';

const orden = (n: number, extra: Partial<Orden> = {}): Orden => ({
  id: `o${n}`,
  numero: n,
  clienteId: 'c1',
  clienteNombre: 'Clínica Sol',
  sitioId: 's1',
  sitioNombre: 'Sede',
  tipoServicioId: null,
  tipoServicioNombre: null,
  tecnicoId: null,
  tecnicoNombre: null,
  prioridad: 'normal',
  estado: 'pendiente',
  descripcion: null,
  observaciones: null,
  programadaPara: '2027-01-05T15:00:00.000Z',
  ...extra,
});

describe('exportar a Excel', () => {
  it('las columnas y las filas coinciden, con la fecha como fecha real y vacíos sin texto', () => {
    const filas = filasDeExcel([orden(7, { tecnicoNombre: 'Ana', estado: 'completada' })]);
    expect(filas[0]).toHaveLength(COLUMNAS.length);
    expect(filas[0]![0]).toBe(7);
    expect(filas[0]![1]).toBe('Completada');
    expect(filas[0]![5]).toBeNull();
    expect(filas[0]![6]).toBe('Ana');
    expect(filas[0]![7]).toBeInstanceOf(Date);
    expect((filas[0]![7] as Date).toISOString()).toBe('2027-01-05T15:00:00.000Z');
  });

  it('trae todas las páginas y respeta el máximo', async () => {
    const todas = Array.from({ length: 230 }, (_, i) => orden(i + 1));
    const paginas: number[] = [];
    const repo = {
      buscarOrdenes: async (f: { pagina: number; tamano?: number }) => {
        paginas.push(f.pagina);
        const t = f.tamano ?? 25;
        return { ordenes: todas.slice((f.pagina - 1) * t, f.pagina * t), total: todas.length };
      },
    } as never;
    const r = await traerTodas(repo, {});
    expect(r.ordenes).toHaveLength(230);
    expect(r.total).toBe(230);
    expect(paginas).toEqual([1, 2, 3]);
    expect(MAX_FILAS_EXCEL).toBeGreaterThan(230);
  });

  it('genera un .xlsx de verdad (un zip) con la cabecera, las filas y la fecha como fecha', async () => {
    const blob = await generarExcel([orden(1), orden(2, { tecnicoNombre: 'Ana' })]);
    expect(blob.type).toContain('spreadsheetml');
    const bytes = new Uint8Array(await blob.arrayBuffer());
    expect(String.fromCharCode(bytes[0]!, bytes[1]!)).toBe('PK');
    const { unzipSync, strFromU8 } = await import('fflate');
    const archivos = unzipSync(bytes);
    const texto = Object.entries(archivos)
      .filter(([n]) => n.endsWith('.xml'))
      .map(([, d]) => strFromU8(d))
      .join('\n');
    for (const esperado of ['N.º', 'Clínica Sol', 'Ana', 'Programada para'])
      expect(texto).toContain(esperado);
    // la fecha se guarda como número de fecha de Excel con su formato, no como texto
    expect(texto).toContain('dd/mm/yyyy hh:mm');
    expect(texto).toMatch(/<c [^>]*><v>\d{5}\.\d+<\/v>/);
  });
});
