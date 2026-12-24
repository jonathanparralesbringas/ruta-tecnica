import type { Rol } from '../tipos';
import type { EstadoOrden } from './tipos';

const AVANCE: ReadonlyArray<readonly [EstadoOrden, EstadoOrden]> = [
  ['asignada', 'en_camino'],
  ['en_camino', 'en_ejecucion'],
  ['en_ejecucion', 'completada'],
];
const SOLO_COORDINACION: ReadonlyArray<readonly [EstadoOrden, EstadoOrden]> = [
  ['pendiente', 'asignada'],
  ['pendiente', 'cancelada'],
  ['asignada', 'pendiente'],
  ['asignada', 'cancelada'],
  ['en_camino', 'asignada'],
  ['en_camino', 'cancelada'],
  ['en_ejecucion', 'asignada'],
  ['en_ejecucion', 'cancelada'],
];

const esta = (
  lista: ReadonlyArray<readonly [EstadoOrden, EstadoOrden]>,
  de: EstadoOrden,
  a: EstadoOrden,
) => lista.some(([x, y]) => x === de && y === a);

/**
 * Misma regla que la función `transicion_permitida` de la base de datos (que es la que manda).
 * Avanzar en campo: técnico o coordinación. Retroceder, reasignar y cancelar: solo coordinación.
 * «Completada» y «Cancelada» son finales.
 */
export function transicionPermitida(de: EstadoOrden, a: EstadoOrden, rol: Rol): boolean {
  if (esta(AVANCE, de, a)) return true;
  return (rol === 'supervisor' || rol === 'admin') && esta(SOLO_COORDINACION, de, a);
}
