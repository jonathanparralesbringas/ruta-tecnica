import {
  NOMBRE_ESTADO,
  NOMBRE_PRIORIDAD,
  type FiltrosOrdenes,
  type Orden,
  type RepositorioDatos,
} from '@ruta/core';

export const MAX_FILAS_EXCEL = 5000;

/** Trae todas las órdenes que cumplen los filtros (por páginas), hasta [MAX_FILAS_EXCEL]. */
export async function traerTodas(
  repo: RepositorioDatos,
  filtros: Omit<FiltrosOrdenes, 'pagina' | 'tamano'>,
): Promise<{ ordenes: Orden[]; total: number }> {
  const ordenes: Orden[] = [];
  let total = 0;
  for (let pagina = 1; ordenes.length < MAX_FILAS_EXCEL; pagina++) {
    const r = await repo.buscarOrdenes({ ...filtros, pagina, tamano: 100 });
    total = r.total;
    ordenes.push(...r.ordenes);
    if (r.ordenes.length === 0 || ordenes.length >= r.total) break;
  }
  return { ordenes: ordenes.slice(0, MAX_FILAS_EXCEL), total };
}

export const COLUMNAS = [
  'N.º',
  'Estado',
  'Prioridad',
  'Cliente',
  'Sitio',
  'Tipo de servicio',
  'Técnico',
  'Programada para',
  'Descripción',
] as const;

/** Las filas tal como se escriben en la hoja: fechas como fecha real (no texto) y vacíos como celdas vacías. */
export function filasDeExcel(ordenes: Orden[]): (string | number | Date | null)[][] {
  return ordenes.map((o) => [
    o.numero,
    NOMBRE_ESTADO[o.estado],
    NOMBRE_PRIORIDAD[o.prioridad],
    o.clienteNombre,
    o.sitioNombre,
    o.tipoServicioNombre,
    o.tecnicoNombre,
    new Date(o.programadaPara),
    o.descripcion,
  ]);
}

const ANCHOS = [8, 14, 12, 28, 24, 22, 24, 18, 44];

/** El archivo .xlsx con las órdenes (cabecera en negrita, fechas con formato de fecha, columnas con ancho útil). */
export async function generarExcel(ordenes: Orden[]): Promise<Blob> {
  // La biblioteca se carga solo al exportar; la variante de un solo hilo no necesita archivos aparte.
  const { default: escribir } = await import('write-excel-file/universal-single-thread');
  const cabecera = COLUMNAS.map((c) => ({ value: c, fontWeight: 'bold' as const }));
  const filas = filasDeExcel(ordenes).map((fila) =>
    fila.map((v) => {
      if (v === null) return null;
      if (v instanceof Date) return { type: Date, value: v, format: 'dd/mm/yyyy hh:mm' };
      if (typeof v === 'number') return { type: Number, value: v };
      return { type: String, value: v };
    }),
  );
  return escribir([cabecera, ...filas], {
    columns: ANCHOS.map((width) => ({ width })),
    stickyRowsCount: 1,
  }).toBlob();
}

export const nombreArchivoExcel = (hoy: Date = new Date()) =>
  `ordenes-${hoy.toISOString().slice(0, 10)}.xlsx`;

/** Descarga un archivo generado en el navegador. */
export function descargar(blob: Blob, nombre: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
