import type { ButtonHTMLAttributes } from 'react';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variante?: 'primario' | 'secundario' | 'suave';
  bloque?: boolean;
  /** Muestra un indicador y bloquea el botón mientras se procesa. */
  cargando?: boolean;
}

export function Button({
  variante = 'primario',
  bloque = false,
  cargando = false,
  disabled,
  className,
  children,
  type = 'button',
  ...resto
}: ButtonProps) {
  const clases = ['rt-btn', `rt-btn--${variante}`, bloque ? 'rt-btn--bloque' : '', className ?? '']
    .filter(Boolean)
    .join(' ');
  return (
    <button
      {...resto}
      type={type}
      className={clases}
      disabled={disabled || cargando}
      aria-busy={cargando || undefined}
    >
      {cargando ? <span className="rt-spinner" aria-hidden="true" /> : null}
      {children}
    </button>
  );
}
