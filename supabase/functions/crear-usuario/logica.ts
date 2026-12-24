// Lógica de la función `crear-usuario`, separada de Deno para poder probarla con vitest.
// Solo un ADMINISTRADOR ACTIVO puede crear usuarios, y solo en SU empresa: la empresa y el
// permiso salen del perfil de quien llama (leído con su token), nunca de lo que mande el cliente.

export const ROLES = ['tecnico', 'supervisor', 'admin'] as const;
type Rol = (typeof ROLES)[number];

const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export interface PerfilLlamador {
  empresa_id: string;
  rol: string;
  activo: boolean;
}

export interface PerfilNuevo {
  id: string;
  empresa_id: string;
  nombre_completo: string;
  correo: string;
  rol: Rol;
}

/** Todo lo que la lógica necesita del exterior (en producción: Supabase con la llave de servicio). */
export interface Dependencias {
  /** Devuelve el id del usuario dueño del token, o null si no es válido. */
  autenticar(token: string): Promise<string | null>;
  leerPerfil(id: string): Promise<PerfilLlamador | null>;
  crearCuenta(
    correo: string,
    clave: string,
  ): Promise<{ id: string } | { error: 'duplicado' | 'otro' }>;
  guardarPerfil(perfil: PerfilNuevo): Promise<Record<string, unknown> | null>;
  borrarCuenta(id: string): Promise<void>;
  generarClave(): string;
}

export interface Peticion {
  metodo: string;
  /** Valor de la cabecera Authorization, con o sin "Bearer ". */
  autorizacion: string | null;
  cuerpo: unknown;
}

export interface Respuesta {
  status: number;
  cuerpo: Record<string, unknown>;
}

const error = (
  status: number,
  codigo: string,
  mensaje: string,
  campos?: Record<string, string>,
): Respuesta => ({
  status,
  cuerpo: { error: mensaje, codigo, ...(campos ? { campos } : {}) },
});

export async function manejar(p: Peticion, d: Dependencias): Promise<Respuesta> {
  if (p.metodo !== 'POST') return error(405, 'desconocido', 'Método no permitido.');

  const token = p.autorizacion?.replace(/^Bearer\s+/i, '').trim();
  if (!token) return error(401, 'permiso', 'Inicia sesión para continuar.');
  const quien = await d.autenticar(token);
  if (!quien) return error(401, 'permiso', 'Tu sesión venció. Vuelve a iniciar sesión.');

  const perfil = await d.leerPerfil(quien);
  if (!perfil || !perfil.activo || perfil.rol !== 'admin') {
    return error(403, 'permiso', 'Solo un administrador puede crear usuarios.');
  }

  const c = (p.cuerpo ?? {}) as Record<string, unknown>;
  const nombre = typeof c.nombreCompleto === 'string' ? c.nombreCompleto.trim() : '';
  const correo = typeof c.correo === 'string' ? c.correo.trim().toLowerCase() : '';
  const rol = c.rol;
  const campos: Record<string, string> = {};
  if (!nombre) campos.nombreCompleto = 'Escribe el nombre completo.';
  if (!CORREO.test(correo)) campos.correo = 'Escribe un correo válido.';
  if (typeof rol !== 'string' || !(ROLES as readonly string[]).includes(rol))
    campos.rol = 'Elige un rol.';
  const primero = Object.values(campos)[0];
  if (primero) return error(400, 'validacion', primero, campos);

  const clave = d.generarClave();
  const cuenta = await d.crearCuenta(correo, clave);
  if ('error' in cuenta) {
    return cuenta.error === 'duplicado'
      ? error(409, 'duplicado', 'Ya existe un usuario con ese correo.', {
          correo: 'Ya existe un usuario con ese correo.',
        })
      : error(500, 'desconocido', 'No pudimos crear la cuenta. Inténtalo de nuevo.');
  }

  const guardado = await d.guardarPerfil({
    id: cuenta.id,
    empresa_id: perfil.empresa_id, // siempre la empresa de quien crea
    nombre_completo: nombre,
    correo,
    rol: rol as Rol,
  });
  if (!guardado) {
    await d.borrarCuenta(cuenta.id); // no se deja una cuenta sin perfil
    return error(500, 'desconocido', 'No pudimos crear el usuario. Inténtalo de nuevo.');
  }
  return { status: 200, cuerpo: { usuario: guardado, claveTemporal: clave } };
}

const ALFABETO = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';

/** Clave temporal aleatoria (criptográfica), con letras y números, sin caracteres confusos. */
export function generarClaveTemporal(largo = 12): string {
  const bytes = new Uint8Array(largo);
  crypto.getRandomValues(bytes);
  const clave = Array.from(bytes, (b) => ALFABETO[b % ALFABETO.length]).join('');
  return /[0-9]/.test(clave) && /[A-Za-z]/.test(clave) ? clave : generarClaveTemporal(largo);
}
