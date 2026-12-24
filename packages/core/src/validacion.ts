import type { ResultadoAuth } from './tipos';

const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export type ErrorValidacion = Extract<ResultadoAuth, { ok: false }>;

/** Valida el formulario de inicio de sesión. Devuelve `null` si todo está bien. */
export function validarCredenciales(email: string, password: string): ErrorValidacion | null {
  const correo = email.trim();
  if (correo === '') {
    return { ok: false, codigo: 'validacion', campo: 'email', mensaje: 'Escribe tu correo.' };
  }
  if (!CORREO.test(correo)) {
    return {
      ok: false,
      codigo: 'validacion',
      campo: 'email',
      mensaje: 'Escribe un correo válido.',
    };
  }
  if (password === '') {
    return {
      ok: false,
      codigo: 'validacion',
      campo: 'password',
      mensaje: 'Escribe tu contraseña.',
    };
  }
  return null;
}

/** Valida solo el correo (recuperar contraseña). Devuelve el mensaje de error o `null`. */
export function validarCorreo(email: string): string | null {
  const correo = email.trim();
  if (correo === '') return 'Escribe tu correo.';
  return CORREO.test(correo) ? null : 'Escribe un correo válido.';
}

export const MENSAJES = {
  credenciales: 'Correo o contraseña incorrectos.',
  inactivo: 'Tu cuenta está desactivada. Habla con tu administrador.',
  sinPerfil: 'Tu cuenta aún no está configurada. Habla con tu administrador.',
  red: 'No pudimos conectar. Revisa tu internet e inténtalo de nuevo.',
  desconocido: 'Algo salió mal. Inténtalo de nuevo.',
  demasiadosIntentos: 'Pediste muchos enlaces seguidos. Espera unos minutos e inténtalo de nuevo.',
} as const;
