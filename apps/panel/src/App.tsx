import { useMemo, useState, useSyncExternalStore } from 'react';
import {
  crearAlmacenSesion,
  NOMBRE_ROL,
  USUARIOS_DEMO,
  type Rol,
  type Servicios,
} from '@ruta/core';
import { Button, Card, LoginScreen, Logo } from '@ruta/ui';
import { Panel } from './Panel';
import { NuevaClave, PedirEnlace } from './Recuperacion';

/** El panel es para quienes coordinan; el técnico trabaja desde la app móvil. */
const ROLES_PERMITIDOS: readonly Rol[] = ['supervisor', 'admin'];

export type Enlace = 'recuperacion' | 'vencido' | null;

export function App({ servicios, enlace = null }: { servicios: Servicios; enlace?: Enlace }) {
  const { auth, modo } = servicios;
  const almacen = useMemo(() => crearAlmacenSesion(auth), [auth]);
  const { cargando, sesion } = useSyncExternalStore(almacen.subscribe, almacen.getSnapshot);
  const [pantalla, setPantalla] = useState<'entrar' | 'olvide'>(
    enlace === 'vencido' ? 'olvide' : 'entrar',
  );
  const [recuperando, setRecuperando] = useState(enlace === 'recuperacion');
  const repo = useMemo(() => (sesion ? servicios.datos(sesion) : null), [servicios, sesion]);

  if (cargando) {
    return (
      <main className="rt-acceso" aria-busy="true">
        <Logo />
      </main>
    );
  }

  // Se abrió el enlace del correo: primero se fija la contraseña nueva.
  if (recuperando) {
    return (
      <NuevaClave
        auth={auth}
        onListo={() => {
          history.replaceState(null, '', window.location.pathname + window.location.search);
          setRecuperando(false);
        }}
      />
    );
  }

  if (!sesion || !repo) {
    if (pantalla === 'olvide') {
      return (
        <PedirEnlace
          auth={auth}
          aviso={enlace === 'vencido' ? 'El enlace venció o ya se usó. Pide uno nuevo.' : undefined}
          onVolver={() => setPantalla('entrar')}
        />
      );
    }
    return (
      <LoginScreen
        subtitulo="Panel de coordinación: programa, asigna y controla el trabajo en campo."
        pie={modo === 'demo' ? 'Modo de ejemplo: los datos son ficticios.' : undefined}
        extra={
          modo === 'demo' ? (
            <div className="rt-accesos-demo">
              {USUARIOS_DEMO.filter((u) => ROLES_PERMITIDOS.includes(u.perfil.rol)).map((u) => (
                <Button
                  key={u.userId}
                  variante="secundario"
                  bloque
                  onClick={() => void auth.iniciarSesion(u.email, u.password)}
                >
                  Probar como {NOMBRE_ROL[u.perfil.rol].toLowerCase()}
                </Button>
              ))}
            </div>
          ) : undefined
        }
        onOlvide={() => setPantalla('olvide')}
        onEntrar={async (email, password) => {
          const r = await auth.iniciarSesion(email, password);
          return r.ok ? { ok: true } : { ok: false, mensaje: r.mensaje, campo: r.campo };
        }}
      />
    );
  }

  if (!ROLES_PERMITIDOS.includes(sesion.perfil.rol)) {
    return (
      <main className="rt-acceso">
        <Logo />
        <Card>
          <h1 className="rt-acceso__titulo">Este panel es para supervisores</h1>
          <p className="rt-acceso__sub">
            Tu cuenta es de {NOMBRE_ROL[sesion.perfil.rol].toLowerCase()}. Usa la app móvil para ver
            y ejecutar tus órdenes.
          </p>
        </Card>
        <Button variante="secundario" bloque onClick={() => void auth.cerrarSesion()}>
          Cerrar sesión
        </Button>
      </main>
    );
  }

  return <Panel sesion={sesion} repo={repo} onSalir={() => void auth.cerrarSesion()} />;
}
