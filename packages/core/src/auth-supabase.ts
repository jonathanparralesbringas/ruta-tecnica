import type { Perfil, ResultadoAuth, ResultadoSimple, Rol, ServicioAuth, Sesion } from './tipos';
import { ROLES } from './tipos';
import { validarClaveNueva } from './datos/validacion';
import { MENSAJES, validarCorreo, validarCredenciales } from './validacion';

/** Parte de Supabase que usamos. Permite probar el servicio sin servidor. */
export interface SupabaseLike {
  auth: {
    signInWithPassword(c: { email: string; password: string }): Promise<{
      data: { user: UsuarioAuth | null };
      error: ErrorAuth | null;
    }>;
    signOut(): Promise<{ error: ErrorAuth | null }>;
    resetPasswordForEmail(
      email: string,
      opciones?: { redirectTo?: string },
    ): Promise<{ error: ErrorAuth | null }>;
    updateUser(cambios: { password: string }): Promise<{ error: ErrorAuth | null }>;
    getSession(): Promise<{ data: { session: { user: UsuarioAuth } | null } }>;
    onAuthStateChange(cb: (evento: string, session: { user: UsuarioAuth } | null) => void): {
      data: { subscription: { unsubscribe(): void } };
    };
  };
  from(tabla: string): {
    select(columnas: string): {
      eq(
        columna: string,
        valor: string,
      ): {
        maybeSingle(): Promise<{ data: FilaPerfil | null; error: ErrorAuth | null }>;
      };
    };
  };
}

interface UsuarioAuth {
  id: string;
  email?: string | undefined;
}
interface ErrorAuth {
  message: string;
  status?: number | undefined;
  name?: string | undefined;
  code?: string | undefined;
}
interface FilaPerfil {
  id: string;
  empresa_id: string;
  nombre_completo: string;
  rol: string;
  activo: boolean;
}

function esRol(valor: string): valor is Rol {
  return (ROLES as readonly string[]).includes(valor);
}

function esErrorDeRed(e: ErrorAuth): boolean {
  return (
    e.status === 0 ||
    e.status === undefined ||
    /fetch|network|failed to|timeout/i.test(e.message) ||
    e.name === 'AuthRetryableFetchError'
  );
}

function aPerfil(f: FilaPerfil): Perfil | null {
  if (!esRol(f.rol)) return null;
  return {
    id: f.id,
    empresaId: f.empresa_id,
    nombreCompleto: f.nombre_completo,
    rol: f.rol,
    activo: f.activo,
  };
}

export interface OpcionesAuth {
  /** A dónde lleva el enlace del correo de recuperación (la dirección del panel). */
  urlRecuperacion?: string | undefined;
}

export function crearAuthSupabase(
  cliente: SupabaseLike,
  opciones: OpcionesAuth = {},
): ServicioAuth {
  async function cargarPerfil(userId: string): Promise<Perfil | null> {
    const { data, error } = await cliente
      .from('perfiles')
      .select('id, empresa_id, nombre_completo, rol, activo')
      .eq('id', userId)
      .maybeSingle();
    if (error || !data) return null;
    return aPerfil(data);
  }

  async function armarSesion(usuario: UsuarioAuth): Promise<Sesion | null> {
    const perfil = await cargarPerfil(usuario.id);
    if (!perfil || !perfil.activo) return null;
    return { userId: usuario.id, email: usuario.email ?? '', perfil };
  }

  return {
    async iniciarSesion(email, password): Promise<ResultadoAuth> {
      const invalido = validarCredenciales(email, password);
      if (invalido) return invalido;

      let respuesta;
      try {
        respuesta = await cliente.auth.signInWithPassword({ email: email.trim(), password });
      } catch {
        return { ok: false, codigo: 'red', mensaje: MENSAJES.red };
      }
      const { data, error } = respuesta;
      if (error) {
        if (esErrorDeRed(error)) return { ok: false, codigo: 'red', mensaje: MENSAJES.red };
        // Un solo mensaje para correo o contraseña malos: no revelamos cuál falló.
        return { ok: false, codigo: 'credenciales', mensaje: MENSAJES.credenciales };
      }
      if (!data.user) return { ok: false, codigo: 'desconocido', mensaje: MENSAJES.desconocido };

      const perfil = await cargarPerfil(data.user.id);
      if (!perfil) {
        await cliente.auth.signOut();
        return { ok: false, codigo: 'sin_perfil', mensaje: MENSAJES.sinPerfil };
      }
      if (!perfil.activo) {
        await cliente.auth.signOut();
        return { ok: false, codigo: 'inactivo', mensaje: MENSAJES.inactivo };
      }
      return { ok: true, sesion: { userId: data.user.id, email: data.user.email ?? '', perfil } };
    },

    async cerrarSesion() {
      await cliente.auth.signOut();
    },

    async recuperarClave(email): Promise<ResultadoSimple> {
      const mal = validarCorreo(email);
      if (mal) return { ok: false, mensaje: mal };
      try {
        const { error } = await cliente.auth.resetPasswordForEmail(
          email.trim(),
          opciones.urlRecuperacion ? { redirectTo: opciones.urlRecuperacion } : undefined,
        );
        if (!error) return { ok: true };
        if (esErrorDeRed(error)) return { ok: false, mensaje: MENSAJES.red };
        if (error.status === 429) return { ok: false, mensaje: MENSAJES.demasiadosIntentos };
        // El servidor rechazó la dirección en sí (p. ej. un dominio de ejemplo como .test).
        if (error.code === 'email_address_invalid')
          return { ok: false, mensaje: 'Ese correo no es válido.' };
        return { ok: false, mensaje: MENSAJES.desconocido };
      } catch {
        return { ok: false, mensaje: MENSAJES.red };
      }
    },

    async actualizarClave(clave): Promise<ResultadoSimple> {
      const mal = validarClaveNueva(clave);
      if (mal) return { ok: false, mensaje: mal };
      try {
        const { error } = await cliente.auth.updateUser({ password: clave });
        if (!error) return { ok: true };
        if (esErrorDeRed(error)) return { ok: false, mensaje: MENSAJES.red };
        // Enlace vencido o ya usado: no hay sesión de recuperación.
        if (
          error.status === 401 ||
          error.status === 403 ||
          /session|expired|jwt/i.test(error.message)
        ) {
          return { ok: false, mensaje: 'El enlace venció o ya se usó. Pide uno nuevo.' };
        }
        if (/same|different/i.test(error.message)) {
          return { ok: false, mensaje: 'Elige una contraseña distinta a la anterior.' };
        }
        return { ok: false, mensaje: MENSAJES.desconocido };
      } catch {
        return { ok: false, mensaje: MENSAJES.red };
      }
    },

    async obtenerSesion() {
      const { data } = await cliente.auth.getSession();
      return data.session ? armarSesion(data.session.user) : null;
    },

    suscribir(alCambiar) {
      const { data } = cliente.auth.onAuthStateChange((_evento, session) => {
        if (!session) {
          alCambiar(null);
          return;
        }
        // No se hacen llamadas a Supabase dentro del callback: se difiere un ciclo.
        setTimeout(() => {
          void armarSesion(session.user).then(alCambiar);
        }, 0);
      });
      return () => data.subscription.unsubscribe();
    },
  };
}
