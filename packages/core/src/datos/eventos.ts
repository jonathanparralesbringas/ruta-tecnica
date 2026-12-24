import { NOMBRE_ESTADO, type EventoOrden } from './tipos';

/** Texto de una línea para la bitácora. */
export function describirEvento(e: EventoOrden): string {
  switch (e.tipo) {
    case 'orden_creada':
      return 'Orden creada';
    case 'estado_cambiado': {
      const nuevo = e.estadoNuevo ? NOMBRE_ESTADO[e.estadoNuevo] : '—';
      const base = e.estadoAnterior
        ? `Estado: ${NOMBRE_ESTADO[e.estadoAnterior]} → ${nuevo}`
        : `Estado: ${nuevo}`;
      return e.motivo ? `${base} (${e.motivo})` : base;
    }
    case 'tecnico_cambiado':
      if (!e.tecnicoNuevo) return `Técnico quitado (era ${e.tecnicoAnterior ?? 'otro'})`;
      return e.tecnicoAnterior
        ? `Técnico: ${e.tecnicoAnterior} → ${e.tecnicoNuevo}`
        : `Asignada a ${e.tecnicoNuevo}`;
    default:
      return e.tipo;
  }
}

export const NOMBRE_ORIGEN: Record<string, string> = {
  panel: 'desde el panel',
  app: 'desde la app',
};
export const describirOrigen = (o: string) => NOMBRE_ORIGEN[o] ?? '';
