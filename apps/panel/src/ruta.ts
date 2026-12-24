import { useSyncExternalStore } from 'react';

export interface Ruta {
  pagina:
    | 'ordenes'
    | 'ordenes-nueva'
    | 'orden'
    | 'clientes'
    | 'cliente'
    | 'servicios'
    | 'usuarios'
    | 'tablero'
    | 'mapa';
  id?: string;
}

/** Convierte `#/clientes/abc` en una ruta. Lo que no se reconoce cae en la lista de órdenes. */
export function leerRuta(hash: string): Ruta {
  const partes = hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  const [a, b] = partes;
  if (a === 'ordenes' && b === 'nueva') return { pagina: 'ordenes-nueva' };
  if (a === 'ordenes' && b) return { pagina: 'orden', id: decodeURIComponent(b) };
  if (a === 'clientes' && b) return { pagina: 'cliente', id: decodeURIComponent(b) };
  if (a === 'clientes') return { pagina: 'clientes' };
  if (a === 'servicios') return { pagina: 'servicios' };
  if (a === 'usuarios') return { pagina: 'usuarios' };
  if (a === 'tablero') return { pagina: 'tablero' };
  if (a === 'mapa') return { pagina: 'mapa' };
  return { pagina: 'ordenes' };
}

let ultimo = { hash: '', ruta: leerRuta('') };
function instantanea(): Ruta {
  const hash = window.location.hash;
  if (hash !== ultimo.hash) ultimo = { hash, ruta: leerRuta(hash) }; // misma referencia si no cambió
  return ultimo.ruta;
}
function suscribir(f: () => void) {
  window.addEventListener('hashchange', f);
  return () => window.removeEventListener('hashchange', f);
}

export function useRuta(): Ruta {
  return useSyncExternalStore(suscribir, instantanea, () => ultimo.ruta);
}

export const irA = (destino: string) => {
  window.location.hash = destino;
};
