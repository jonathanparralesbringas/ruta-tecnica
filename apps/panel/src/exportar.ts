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

/** El archivo .xlsx con las órdenes. ExcelJS pesa, así que solo se carga al exportar. */
export async function generarExcel(ordenes: Orden[]): Promise<Blob> {
  const { Workbook } = await import('exceljs');
  const libro = new Workbook();
  libro.creator = 'Ruta Técnica';
  const hoja = libro.addWorksheet('Órdenes', { views: [{ state: 'frozen', ySplit: 1 }] });
  hoja.columns = COLUMNAS.map((c, i) => ({
    header: c,
    key: String(i),
    width: [8, 14, 12, 28, 24, 22, 24, 18, 44][i]!,
  }));
  hoja.getRow(1).font = { bold: true };
  hoja.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: COLUMNAS.length } };
  for (const fila of filasDeExcel(ordenes)) hoja.addRow(fila);
  hoja.getColumn(8).numFmt = 'dd/mm/yyyy hh:mm';
  const datos = await libro.xlsx.writeBuffer();
  return new Blob([datos], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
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
