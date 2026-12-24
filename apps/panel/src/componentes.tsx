import {
  useId,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { Button } from '@ruta/ui';
import type { Carga } from './carga';

interface ComunesCampo {
  etiqueta: string;
  error?: string | undefined;
}

export function Selector({
  etiqueta,
  error,
  className,
  children,
  ...resto
}: ComunesCampo & Omit<SelectHTMLAttributes<HTMLSelectElement>, 'id'>) {
  const id = useId();
  return (
    <div className="rt-campo">
      <label className="rt-campo__etiqueta" htmlFor={id}>
        {etiqueta}
      </label>
      <select
        {...resto}
        id={id}
        className={['rt-campo__entrada', 'rt-selector', className ?? ''].join(' ').trim()}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
      >
        {children}
      </select>
      {error ? (
        <p id={`${id}-error`} className="rt-campo__error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function AreaTexto({
  etiqueta,
  error,
  ...resto
}: ComunesCampo & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'id'>) {
  const id = useId();
  return (
    <div className="rt-campo">
      <label className="rt-campo__etiqueta" htmlFor={id}>
        {etiqueta}
      </label>
      <textarea
        {...resto}
        id={id}
        rows={3}
        className="rt-campo__entrada rt-area"
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
      />
      {error ? (
        <p id={`${id}-error`} className="rt-campo__error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function Aviso({
  children,
  tono = 'error',
}: {
  children: ReactNode;
  tono?: 'error' | 'ok';
}) {
  return (
    <p
      className={tono === 'ok' ? 'rt-aviso rt-aviso--ok' : 'rt-alerta'}
      role={tono === 'ok' ? 'status' : 'alert'}
    >
      {children}
    </p>
  );
}

export function Vacio({ titulo, children }: { titulo: string; children?: ReactNode }) {
  return (
    <div className="rt-vacio">
      <p className="rt-vacio__titulo">{titulo}</p>
      {children ? <p className="rt-vacio__texto">{children}</p> : null}
    </div>
  );
}

/** Muestra «cargando», el error con reintento, o el contenido cuando ya hay datos. */
export function Estado<T>({
  carga,
  children,
}: {
  carga: Carga<T>;
  children: (datos: T) => ReactNode;
}) {
  if (carga.error) {
    return (
      <div className="rt-estado">
        <Aviso>{carga.error}</Aviso>
        <Button variante="secundario" onClick={carga.recargar}>
          Reintentar
        </Button>
      </div>
    );
  }
  if (carga.datos === null) {
    return (
      <p className="rt-estado" aria-busy="true" role="status">
        Cargando…
      </p>
    );
  }
  return <>{children(carga.datos)}</>;
}

export function Encabezado({ titulo, children }: { titulo: string; children?: ReactNode }) {
  return (
    <div className="rt-pagina__cabecera">
      <h1 className="rt-pagina__titulo">{titulo}</h1>
      {children ? <div className="rt-pagina__acciones">{children}</div> : null}
    </div>
  );
}

const FORMATO = new Intl.DateTimeFormat('es-PE', { dateStyle: 'medium', timeStyle: 'short' });
export const formatearFecha = (iso: string) => FORMATO.format(new Date(iso));

/** Valor para un <input type="datetime-local"> (hora local, sin zona). */
export function valorLocal(fecha: Date): string {
  const dos = (n: number) => String(n).padStart(2, '0');
  return `${fecha.getFullYear()}-${dos(fecha.getMonth() + 1)}-${dos(fecha.getDate())}T${dos(fecha.getHours())}:${dos(fecha.getMinutes())}`;
}
