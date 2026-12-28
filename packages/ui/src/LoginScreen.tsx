import { useState, type FormEvent, type ReactNode } from 'react';
import { Button } from './Button';
import { Card } from './Card';
import { Field } from './Field';
import { Logo } from './Logo';

export type RespuestaAcceso =
  { ok: true } | { ok: false; mensaje: string; campo?: 'email' | 'password' | undefined };

export interface LoginScreenProps {
  subtitulo: string;
  onEntrar(email: string, password: string): Promise<RespuestaAcceso>;
  /** Texto pequeño al pie (por ejemplo, aviso del modo de ejemplo). */
  pie?: string | undefined;
  /** Si se da, muestra el enlace «¿Olvidaste tu contraseña?». */
  onOlvide?: (() => void) | undefined;
  /** Se muestra debajo del formulario (por ejemplo, los accesos del modo de ejemplo). */
  extra?: ReactNode;
}

export function LoginScreen({ subtitulo, onEntrar, pie, onOlvide, extra }: LoginScreenProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<{
    mensaje: string;
    campo?: 'email' | 'password' | undefined;
  } | null>(null);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (cargando) return;
    setError(null);
    setCargando(true);
    try {
      const r = await onEntrar(email, password);
      if (!r.ok) setError({ mensaje: r.mensaje, campo: r.campo });
    } catch {
      setError({ mensaje: 'Algo salió mal. Inténtalo de nuevo.' });
    } finally {
      setCargando(false);
    }
  }

  return (
    <main className="rt-acceso">
      <header className="rt-acceso__cabecera">
        <Logo />
        <p className="rt-acceso__sub">{subtitulo}</p>
      </header>
      <Card>
        <form className="rt-acceso__form" onSubmit={enviar} noValidate>
          <h1 className="rt-acceso__titulo">Iniciar sesión</h1>
          {error && !error.campo ? (
            <p className="rt-alerta" role="alert">
              {error.mensaje}
            </p>
          ) : null}
          <Field
            etiqueta="Correo"
            type="email"
            name="email"
            autoComplete="username"
            inputMode="email"
            placeholder="nombre@empresa.pe"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={error?.campo === 'email' ? error.mensaje : undefined}
          />
          <Field
            etiqueta="Contraseña"
            type="password"
            name="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={error?.campo === 'password' ? error.mensaje : undefined}
          />
          <Button type="submit" bloque cargando={cargando}>
            {cargando ? 'Entrando…' : 'Entrar'}
          </Button>
          {onOlvide ? (
            <Button variante="suave" bloque onClick={onOlvide}>
              ¿Olvidaste tu contraseña?
            </Button>
          ) : null}
        </form>
      </Card>
      {extra}
      {pie ? <p className="rt-pie">{pie}</p> : null}
    </main>
  );
}
