import { useMemo, useSyncExternalStore } from 'react';
import { crearAlmacenSesion, NOMBRE_ROL, type Rol, type Servicios } from '@ruta/core';
import { Button, Card, LoginScreen, Logo, StatusTag } from '@ruta/ui';

/** El panel es para quienes coordinan; el técnico trabaja desde la app móvil. */
const ROLES_PERMITIDOS: readonly Rol[] = ['supervisor', 'admin'];

export function App({ servicios }: { servicios: Servicios }) {
  const { auth, modo } = servicios;
  const almacen = useMemo(() => crearAlmacenSesion(auth), [auth]);
  const { cargando, sesion } = useSyncExternalStore(almacen.subscribe, almacen.getSnapshot);

  if (cargando) {
    return (
      <main className="rt-acceso" aria-busy="true">
        <Logo />
      </main>
    );
  }

  if (!sesion) {
    return (
      <LoginScreen
        subtitulo="Panel de coordinación: programa, asigna y controla el trabajo en campo."
        pie={modo === 'demo' ? 'Modo de ejemplo: los datos son ficticios.' : undefined}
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

  return (
    <main className="rt-acceso">
      <Logo />
      <Card>
        <h1 className="rt-acceso__titulo">Hola, {sesion.perfil.nombreCompleto.split(' ')[0]}</h1>
        <p className="rt-acceso__sub">
          <StatusTag tono="primario">{NOMBRE_ROL[sesion.perfil.rol]}</StatusTag>
        </p>
        <p className="rt-acceso__sub" style={{ marginTop: 'var(--rt-3)' }}>
          El catálogo de clientes y las órdenes llegan en el Sprint 2.
        </p>
      </Card>
      <Button variante="secundario" bloque onClick={() => void auth.cerrarSesion()}>
        Cerrar sesión
      </Button>
    </main>
  );
}
