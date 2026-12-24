import { useMemo } from 'react';
import { NOMBRE_ROL, type RepositorioDatos, type Sesion } from '@ruta/core';
import { Button, Logo, StatusTag } from '@ruta/ui';
import { useRuta, type Ruta } from './ruta';
import { Clientes } from './paginas/Clientes';
import { ClienteDetalle } from './paginas/ClienteDetalle';
import { NuevaOrden } from './paginas/NuevaOrden';
import { OrdenDetalle } from './paginas/OrdenDetalle';
import { Ordenes } from './paginas/Ordenes';
import { Servicios } from './paginas/Servicios';
import { Mapa } from './paginas/Mapa';
import { Tablero } from './paginas/Tablero';
import { Avisos } from './Avisos';
import { Usuarios } from './paginas/Usuarios';

interface Enlace {
  href: string;
  texto: string;
  activa(r: Ruta): boolean;
  soloAdmin?: boolean;
}
const ENLACES: Enlace[] = [
  {
    href: '#/ordenes',
    texto: 'Órdenes',
    activa: (r) => r.pagina === 'ordenes' || r.pagina === 'ordenes-nueva' || r.pagina === 'orden',
  },
  {
    href: '#/clientes',
    texto: 'Clientes y sitios',
    activa: (r) => r.pagina === 'clientes' || r.pagina === 'cliente',
  },
  { href: '#/tablero', texto: 'Tablero', activa: (r) => r.pagina === 'tablero' },
  { href: '#/mapa', texto: 'Mapa', activa: (r) => r.pagina === 'mapa' },
  { href: '#/servicios', texto: 'Tipos de servicio', activa: (r) => r.pagina === 'servicios' },
  {
    href: '#/usuarios',
    texto: 'Usuarios',
    activa: (r) => r.pagina === 'usuarios',
    soloAdmin: true,
  },
];

export function Panel({
  sesion,
  repo,
  onSalir,
}: {
  sesion: Sesion;
  repo: RepositorioDatos;
  onSalir(): void;
}) {
  const ruta = useRuta();
  const esAdmin = sesion.perfil.rol === 'admin';
  const enlaces = useMemo(() => ENLACES.filter((e) => !e.soloAdmin || esAdmin), [esAdmin]);

  // Un supervisor que escriba #/usuarios a mano no ve la página (la base de datos tampoco se lo permitiría).
  const pagina = (() => {
    switch (ruta.pagina) {
      case 'ordenes-nueva':
        return <NuevaOrden repo={repo} />;
      case 'orden':
        return <OrdenDetalle repo={repo} id={ruta.id ?? ''} />;
      case 'clientes':
        return <Clientes repo={repo} />;
      case 'cliente':
        return <ClienteDetalle repo={repo} id={ruta.id ?? ''} />;
      case 'tablero':
        return <Tablero repo={repo} />;
      case 'mapa':
        return <Mapa repo={repo} />;
      case 'servicios':
        return <Servicios repo={repo} rol={sesion.perfil.rol} />;
      case 'usuarios':
        return esAdmin ? <Usuarios repo={repo} miId={sesion.userId} /> : <Ordenes repo={repo} />;
      default:
        return <Ordenes repo={repo} />;
    }
  })();

  return (
    <div className="rt-panel">
      <header className="rt-panel__barra">
        <Logo />
        <nav className="rt-nav" aria-label="Secciones">
          {enlaces.map((e) => (
            <a key={e.href} href={e.href} aria-current={e.activa(ruta) ? 'page' : undefined}>
              {e.texto}
            </a>
          ))}
        </nav>
        <div className="rt-panel__persona">
          <Avisos repo={repo} />
          <span>{sesion.perfil.nombreCompleto}</span>
          <StatusTag tono="primario">{NOMBRE_ROL[sesion.perfil.rol]}</StatusTag>
          <Button variante="secundario" onClick={onSalir}>
            Cerrar sesión
          </Button>
        </div>
      </header>
      <main>{pagina}</main>
    </div>
  );
}
