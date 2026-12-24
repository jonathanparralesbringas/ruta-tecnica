import type { HTMLAttributes } from 'react';

export function Card({ className, ...resto }: HTMLAttributes<HTMLDivElement>) {
  return <div {...resto} className={['rt-tarjeta', className ?? ''].filter(Boolean).join(' ')} />;
}
