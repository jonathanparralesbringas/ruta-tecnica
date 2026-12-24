import { describe, expect, it } from 'vitest';
import { transicionPermitida } from './estados';
import type { EstadoOrden } from './tipos';

const ESTADOS: EstadoOrden[] = [
  'pendiente',
  'asignada',
  'en_camino',
  'en_ejecucion',
  'completada',
  'cancelada',
];

describe('transicionPermitida', () => {
  it('el avance en campo lo hace cualquiera con sesión, en orden y sin saltos', () => {
    for (const rol of ['tecnico', 'supervisor', 'admin'] as const) {
      expect(transicionPermitida('asignada', 'en_camino', rol)).toBe(true);
      expect(transicionPermitida('en_camino', 'en_ejecucion', rol)).toBe(true);
      expect(transicionPermitida('en_ejecucion', 'completada', rol)).toBe(true);
      expect(transicionPermitida('asignada', 'en_ejecucion', rol)).toBe(false);
      expect(transicionPermitida('asignada', 'completada', rol)).toBe(false);
    }
  });

  it('cancelar, retroceder y reasignar son solo de coordinación', () => {
    expect(transicionPermitida('asignada', 'cancelada', 'tecnico')).toBe(false);
    expect(transicionPermitida('en_camino', 'asignada', 'tecnico')).toBe(false);
    expect(transicionPermitida('asignada', 'pendiente', 'tecnico')).toBe(false);
    expect(transicionPermitida('en_ejecucion', 'cancelada', 'supervisor')).toBe(true);
    expect(transicionPermitida('en_camino', 'asignada', 'admin')).toBe(true);
    expect(transicionPermitida('pendiente', 'asignada', 'supervisor')).toBe(true);
  });

  it('completada y cancelada son finales para todos', () => {
    for (const rol of ['tecnico', 'supervisor', 'admin'] as const) {
      for (const final of ['completada', 'cancelada'] as const) {
        for (const a of ESTADOS) expect(transicionPermitida(final, a, rol)).toBe(false);
      }
    }
  });

  it('nadie pasa a un estado igual al actual', () => {
    for (const e of ESTADOS) expect(transicionPermitida(e, e, 'admin')).toBe(false);
  });
});
