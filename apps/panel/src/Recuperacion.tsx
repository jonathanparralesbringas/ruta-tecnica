import { useState, type FormEvent } from 'react';
import type { ServicioAuth } from '@ruta/core';
import { Button, Card, Field, Logo } from '@ruta/ui';
import { Aviso } from './componentes';

/** Pantalla para pedir el enlace de recuperación. Responde igual exista o no la cuenta. */
export function PedirEnlace({
  auth,
  onVolver,
  aviso,
}: {
  auth: ServicioAuth;
  onVolver(): void;
  /** Mensaje previo, por ejemplo «el enlace venció». */
  aviso?: string | undefined;
}) {
  const [correo, setCorreo] = useState('');
  const [error, setError] = useState<string | null>(aviso ?? null);
  const [enviado, setEnviado] = useState(false);
  const [cargando, setCargando] = useState(false);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (cargando) return;
    setError(null);
    setCargando(true);
    const r = await auth.recuperarClave(correo);
    setCargando(false);
    if (r.ok) setEnviado(true);
    else setError(r.mensaje);
  }

  return (
    <main className="rt-acceso">
      <header className="rt-acceso__cabecera">
        <Logo />
      </header>
      <Card>
        {enviado ? (
          <div className="rt-form">
            <h1 className="rt-acceso__titulo">Revisa tu correo</h1>
            <p className="rt-acceso__sub">
              Si hay una cuenta con ese correo, te enviamos un enlace para crear una contraseña
              nueva. Puede tardar unos minutos; revisa también la carpeta de spam.
            </p>
          </div>
        ) : (
          <form className="rt-acceso__form" onSubmit={enviar} noValidate>
            <h1 className="rt-acceso__titulo">Recuperar contraseña</h1>
            <p className="rt-acceso__sub">Escribe tu correo y te enviaremos un enlace.</p>
            {error ? <Aviso>{error}</Aviso> : null}
            <Field
              etiqueta="Correo"
              type="email"
              autoComplete="username"
              inputMode="email"
              value={correo}
              onChange={(e) => setCorreo(e.target.value)}
              autoFocus
            />
            <Button type="submit" bloque cargando={cargando}>
              Enviar enlace
            </Button>
          </form>
        )}
      </Card>
      <Button variante="suave" onClick={onVolver}>
        Volver a iniciar sesión
      </Button>
    </main>
  );
}

/** Pantalla que se abre desde el enlace del correo para fijar la contraseña nueva. */
export function NuevaClave({ auth, onListo }: { auth: ServicioAuth; onListo(): void }) {
  const [clave, setClave] = useState('');
  const [repetida, setRepetida] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (cargando) return;
    setError(null);
    if (clave !== repetida) {
      setError('Las contraseñas no coinciden.');
      return;
    }
    setCargando(true);
    const r = await auth.actualizarClave(clave);
    setCargando(false);
    if (r.ok) onListo();
    else setError(r.mensaje);
  }

  return (
    <main className="rt-acceso">
      <header className="rt-acceso__cabecera">
        <Logo />
      </header>
      <Card>
        <form className="rt-acceso__form" onSubmit={enviar} noValidate>
          <h1 className="rt-acceso__titulo">Crea tu contraseña nueva</h1>
          {error ? <Aviso>{error}</Aviso> : null}
          <Field
            etiqueta="Contraseña nueva"
            type="password"
            autoComplete="new-password"
            value={clave}
            onChange={(e) => setClave(e.target.value)}
            ayuda="Al menos 8 caracteres, con letras y números."
            autoFocus
          />
          <Field
            etiqueta="Repite la contraseña"
            type="password"
            autoComplete="new-password"
            value={repetida}
            onChange={(e) => setRepetida(e.target.value)}
          />
          <Button type="submit" bloque cargando={cargando}>
            Guardar contraseña
          </Button>
        </form>
      </Card>
    </main>
  );
}

/** ¿El enlace de recuperación vino con error (vencido o ya usado)? */
export function errorDeEnlace(hash: string): string | null {
  if (!/error/i.test(hash)) return null;
  return 'El enlace venció o ya se usó. Pide uno nuevo.';
}
