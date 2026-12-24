import { useId, useState, type InputHTMLAttributes } from 'react';

export interface FieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> {
  etiqueta: string;
  error?: string | undefined;
  ayuda?: string | undefined;
}

export function Field({ etiqueta, error, ayuda, type = 'text', className, ...resto }: FieldProps) {
  const id = useId();
  const idError = `${id}-error`;
  const idAyuda = `${id}-ayuda`;
  const [visible, setVisible] = useState(false);
  const esClave = type === 'password';
  const describe = [error ? idError : '', ayuda ? idAyuda : ''].filter(Boolean).join(' ');

  return (
    <div className="rt-campo">
      <label className="rt-campo__etiqueta" htmlFor={id}>
        {etiqueta}
      </label>
      <div className="rt-campo__caja">
        <input
          {...resto}
          id={id}
          type={esClave && visible ? 'text' : type}
          className={[
            'rt-campo__entrada',
            esClave ? 'rt-campo__entrada--con-accion' : '',
            className ?? '',
          ]
            .filter(Boolean)
            .join(' ')}
          aria-invalid={error ? true : undefined}
          aria-describedby={describe || undefined}
        />
        {esClave ? (
          <button
            type="button"
            className="rt-campo__accion"
            onClick={() => setVisible((v) => !v)}
            aria-pressed={visible}
            aria-label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
          >
            {visible ? 'Ocultar' : 'Ver'}
          </button>
        ) : null}
      </div>
      {error ? (
        <p id={idError} className="rt-campo__error" role="alert">
          {error}
        </p>
      ) : null}
      {ayuda ? (
        <p id={idAyuda} className="rt-campo__ayuda">
          {ayuda}
        </p>
      ) : null}
    </div>
  );
}
