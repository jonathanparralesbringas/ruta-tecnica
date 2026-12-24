import { useMemo, useSyncExternalStore } from 'react';
import { crearAlmacenSesion, NOMBRE_ROL, type Servicios } from '@ruta/core';
import { Button, Card, LoginScreen, Logo, StatusTag } from '@ruta/ui';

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
        subtitulo="Tus órdenes de trabajo, también sin internet."
        pie={modo === 'demo' ? 'Modo de ejemplo: los datos son ficticios.' : undefined}
        onEntrar={async (email, password) => {
          const r = await auth.iniciarSesion(email, password);
          return r.ok ? { ok: true } : { ok: false, mensaje: r.mensaje, campo: r.campo };
        }}
      />
    );
  }

  const primerNombre = sesion.perfil.nombreCompleto.split(' ')[0];
  return (
    <main className="rt-acceso">
      <Logo />
      <Card>
        <h1 className="rt-acceso__titulo">Hola, {primerNombre}</h1>
        <p className="rt-acceso__sub">
          <StatusTag tono="primario">{NOMBRE_ROL[sesion.perfil.rol]}</StatusTag>
        </p>
        <p className="rt-acceso__sub" style={{ marginTop: 'var(--rt-3)' }}>
          Tu agenda del día llega en el Sprint 3.
        </p>
      </Card>
      <Button variante="secundario" bloque onClick={() => void auth.cerrarSesion()}>
        Cerrar sesión
      </Button>
    </main>
  );
}
