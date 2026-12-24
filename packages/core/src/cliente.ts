import { createClient } from '@supabase/supabase-js';
import { crearAuthDemo } from './auth-demo';
import { crearAuthSupabase, type SupabaseLike } from './auth-supabase';
import { crearRepositorioDemo } from './datos/demo';
import { crearRepositorioSupabase } from './datos/supabase';
import type { RepositorioDatos } from './datos/tipos';
import type { ServicioAuth, Sesion } from './tipos';

export interface ConfiguracionEntorno {
  VITE_MODO_DEMO?: string | undefined;
  VITE_SUPABASE_URL?: string | undefined;
  VITE_SUPABASE_ANON_KEY?: string | undefined;
}

export interface Servicios {
  auth: ServicioAuth;
  modo: 'demo' | 'supabase';
  /** Datos (clientes, órdenes…) para la persona que tiene la sesión abierta. */
  datos(sesion: Sesion): RepositorioDatos;
}

/** Elige entre el modo de ejemplo y Supabase según las variables de entorno. */
export function crearServicios(env: ConfiguracionEntorno, urlRecuperacion?: string): Servicios {
  const url = env.VITE_SUPABASE_URL?.trim();
  const llave = env.VITE_SUPABASE_ANON_KEY?.trim();
  if (env.VITE_MODO_DEMO === '1' || !url || !llave) {
    let demo: { usuario: string; repo: RepositorioDatos } | null = null;
    return {
      auth: crearAuthDemo(),
      modo: 'demo',
      // los datos de ejemplo viven en memoria mientras la página esté abierta
      datos: (sesion) => {
        if (!demo || demo.usuario !== sesion.userId) {
          demo = { usuario: sesion.userId, repo: crearRepositorioDemo(sesion) };
        }
        return demo.repo;
      },
    };
  }
  const cliente = createClient(url, llave, {
    auth: { persistSession: true, autoRefreshToken: true },
    // La base de datos anota desde dónde se hizo cada cambio (bitácora de órdenes).
    global: { headers: { 'x-origen': 'panel' } },
  });
  return {
    auth: crearAuthSupabase(cliente as unknown as SupabaseLike, { urlRecuperacion }),
    modo: 'supabase',
    datos: (sesion) => crearRepositorioSupabase(cliente, sesion.perfil.empresaId, sesion.userId),
  };
}
