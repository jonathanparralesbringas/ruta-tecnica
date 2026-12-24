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

/** Línea extra de la bitácora sobre la ubicación al llegar o terminar; `null` si no aplica. */
export function describirUbicacion(e: EventoOrden): { texto: string; alerta: boolean } | null {
  if (e.estadoNuevo !== 'en_ejecucion' && e.estadoNuevo !== 'completada') return null;
  const donde = e.estadoNuevo === 'en_ejecucion' ? 'al llegar' : 'al terminar';
  if (e.sinUbicacion) {
    const porque =
      e.ubicacion === 'denegada'
        ? 'el técnico no dio permiso de ubicación'
        : 'no se pudo obtener la ubicación';
    return { texto: `Sin ubicación ${donde}: ${porque}`, alerta: true };
  }
  if (e.fueraDeRango) {
    return { texto: `Fuera de rango ${donde}: a ${e.distanciaM} m del sitio`, alerta: true };
  }
  if (e.distanciaM !== null) {
    return { texto: `Ubicación ${donde}: a ${e.distanciaM} m del sitio`, alerta: false };
  }
  return e.latitud !== null ? { texto: `Ubicación registrada ${donde}`, alerta: false } : null;
}

export const NOMBRE_ORIGEN: Record<string, string> = {
  panel: 'desde el panel',
  app: 'desde la app',
};
export const describirOrigen = (o: string) => NOMBRE_ORIGEN[o] ?? '';
