import { validarClaveNueva } from './datos/validacion';
import type { Perfil, ResultadoAuth, ResultadoSimple, ServicioAuth, Sesion } from './tipos';
import { MENSAJES, validarCorreo, validarCredenciales } from './validacion';

/**
 * Cuentas de ejemplo para trabajar sin servidor. Son datos ficticios de desarrollo.
 * Esta contraseña es pública: solo sirve en el modo de ejemplo y nunca debe usarse en un Supabase real.
 */
export const CLAVE_DEMO = 'Demo-2026!';

export const USUARIOS_DEMO: ReadonlyArray<Sesion & { password: string }> = [
  demo('1', 'tecnico@demo.rutatecnica.test', 'Carlos Mendoza', 'tecnico'),
  demo('2', 'supervisor@demo.rutatecnica.test', 'Lucía Paredes', 'supervisor'),
  demo('3', 'admin@demo.rutatecnica.test', 'Marco Quispe', 'admin'),
];

function demo(
  n: string,
  email: string,
  nombre: string,
  rol: Perfil['rol'],
): Sesion & { password: string } {
  const id = `00000000-0000-4000-8000-00000000000${n}`;
  return {
    userId: id,
    email,
    password: CLAVE_DEMO,
    perfil: {
      id,
      empresaId: '00000000-0000-4000-8000-0000000000e1',
      nombreCompleto: nombre,
      rol,
      activo: true,
    },
  };
}

const LLAVE = 'ruta-tecnica:demo-sesion';

function leerGuardada(almacen: Storage | undefined): Sesion | null {
  try {
    const crudo = almacen?.getItem(LLAVE);
    if (!crudo) return null;
    const id = (JSON.parse(crudo) as { userId?: string }).userId;
    const u = USUARIOS_DEMO.find((x) => x.userId === id);
    return u ? sinClave(u) : null;
  } catch {
    return null;
  }
}

function sinClave(u: Sesion & { password: string }): Sesion {
  return { userId: u.userId, email: u.email, perfil: u.perfil };
}

/** Servicio de autenticación en memoria (la sesión se conserva en el almacenamiento local). */
export function crearAuthDemo(
  almacen: Storage | undefined = typeof localStorage === 'undefined' ? undefined : localStorage,
): ServicioAuth {
  let actual: Sesion | null = leerGuardada(almacen);
  const oyentes = new Set<(s: Sesion | null) => void>();
  const avisar = () => oyentes.forEach((f) => f(actual));

  return {
    async iniciarSesion(email, password): Promise<ResultadoAuth> {
      const invalido = validarCredenciales(email, password);
      if (invalido) return invalido;
      await new Promise((r) => setTimeout(r, 350)); // simula la red
      const u = USUARIOS_DEMO.find(
        (x) => x.email === email.trim().toLowerCase() && x.password === password,
      );
      if (!u) return { ok: false, codigo: 'credenciales', mensaje: MENSAJES.credenciales };
      actual = sinClave(u);
      almacen?.setItem(LLAVE, JSON.stringify({ userId: actual.userId }));
      avisar();
      return { ok: true, sesion: actual };
    },
    async recuperarClave(email): Promise<ResultadoSimple> {
      const mal = validarCorreo(email);
      return mal ? { ok: false, mensaje: mal } : { ok: true };
    },
    async actualizarClave(clave): Promise<ResultadoSimple> {
      const mal = validarClaveNueva(clave);
      if (mal) return { ok: false, mensaje: mal };
      if (!actual) return { ok: false, mensaje: 'El enlace venció o ya se usó. Pide uno nuevo.' };
      return { ok: true }; // en modo de ejemplo la contraseña no cambia
    },
    async cerrarSesion() {
      actual = null;
      almacen?.removeItem(LLAVE);
      avisar();
    },
    async obtenerSesion() {
      return actual;
    },
    suscribir(alCambiar) {
      oyentes.add(alCambiar);
      return () => {
        oyentes.delete(alCambiar);
      };
    },
  };
}
