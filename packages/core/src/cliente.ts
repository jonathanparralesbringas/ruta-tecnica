import { createClient } from '@supabase/supabase-js';
import { crearAuthDemo } from './auth-demo';
import { crearAuthSupabase, type SupabaseLike } from './auth-supabase';
import type { ServicioAuth } from './tipos';

export interface ConfiguracionEntorno {
  VITE_MODO_DEMO?: string | undefined;
  VITE_SUPABASE_URL?: string | undefined;
  VITE_SUPABASE_ANON_KEY?: string | undefined;
}

export interface Servicios {
  auth: ServicioAuth;
  modo: 'demo' | 'supabase';
}

/** Elige entre el modo de ejemplo y Supabase según las variables de entorno. */
export function crearServicios(env: ConfiguracionEntorno): Servicios {
  const url = env.VITE_SUPABASE_URL?.trim();
  const llave = env.VITE_SUPABASE_ANON_KEY?.trim();
  if (env.VITE_MODO_DEMO === '1' || !url || !llave) {
    return { auth: crearAuthDemo(), modo: 'demo' };
  }
  const cliente = createClient(url, llave, {
    auth: { persistSession: true, autoRefreshToken: true },
  });
  return { auth: crearAuthSupabase(cliente as unknown as SupabaseLike), modo: 'supabase' };
}
