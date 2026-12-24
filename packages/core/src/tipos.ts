export type Rol = 'tecnico' | 'supervisor' | 'admin';

export const ROLES: readonly Rol[] = ['tecnico', 'supervisor', 'admin'];

export const NOMBRE_ROL: Record<Rol, string> = {
  tecnico: 'Técnico',
  supervisor: 'Supervisor',
  admin: 'Administrador',
};

export interface Perfil {
  id: string;
  empresaId: string;
  nombreCompleto: string;
  rol: Rol;
  activo: boolean;
}

export interface Sesion {
  userId: string;
  email: string;
  perfil: Perfil;
}

export type CodigoError =
  'validacion' | 'credenciales' | 'inactivo' | 'sin_perfil' | 'red' | 'desconocido';

export type ResultadoAuth =
  | { ok: true; sesion: Sesion }
  | { ok: false; codigo: CodigoError; mensaje: string; campo?: 'email' | 'password' };

export interface ServicioAuth {
  iniciarSesion(email: string, password: string): Promise<ResultadoAuth>;
  cerrarSesion(): Promise<void>;
  obtenerSesion(): Promise<Sesion | null>;
  /** Avisa cuando la sesión cambia (inicio, cierre, caducidad). Devuelve la función para dejar de escuchar. */
  suscribir(alCambiar: (sesion: Sesion | null) => void): () => void;
}
