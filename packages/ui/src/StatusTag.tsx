import type { ReactNode } from 'react';

export type TonoTag = 'neutro' | 'primario' | 'exito' | 'peligro';

export function StatusTag({ tono = 'neutro', children }: { tono?: TonoTag; children: ReactNode }) {
  return <span className={`rt-tag rt-tag--${tono}`}>{children}</span>;
}
