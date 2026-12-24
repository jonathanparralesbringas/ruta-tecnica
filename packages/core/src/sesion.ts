import type { ServicioAuth, Sesion } from './tipos';

export interface EstadoSesion {
  /** `true` mientras se comprueba si ya había una sesión guardada. */
  cargando: boolean;
  sesion: Sesion | null;
}

/** Almacén mínimo compatible con `useSyncExternalStore` de React. */
export interface AlmacenSesion {
  getSnapshot(): EstadoSesion;
  subscribe(aviso: () => void): () => void;
}

export function crearAlmacenSesion(auth: ServicioAuth): AlmacenSesion {
  let estado: EstadoSesion = { cargando: true, sesion: null };
  const avisos = new Set<() => void>();
  const poner = (sesion: Sesion | null) => {
    estado = { cargando: false, sesion };
    avisos.forEach((f) => f());
  };

  auth.suscribir(poner);
  void auth.obtenerSesion().then(poner, () => poner(null));

  return {
    getSnapshot: () => estado,
    subscribe(aviso) {
      avisos.add(aviso);
      return () => {
        avisos.delete(aviso);
      };
    },
  };
}
