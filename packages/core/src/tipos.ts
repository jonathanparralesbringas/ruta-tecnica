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

export type ResultadoSimple = { ok: true } | { ok: false; mensaje: string };

export interface ServicioAuth {
  iniciarSesion(email: string, password: string): Promise<ResultadoAuth>;
  cerrarSesion(): Promise<void>;
  obtenerSesion(): Promise<Sesion | null>;
  /** Envía un enlace para crear una contraseña nueva. Responde igual exista o no el correo. */
  recuperarClave(email: string): Promise<ResultadoSimple>;
  /** Cambia la contraseña de la sesión actual (se usa tras abrir el enlace de recuperación). */
  actualizarClave(clave: string): Promise<ResultadoSimple>;
  /** Avisa cuando la sesión cambia (inicio, cierre, caducidad). Devuelve la función para dejar de escuchar. */
  suscribir(alCambiar: (sesion: Sesion | null) => void): () => void;
}
