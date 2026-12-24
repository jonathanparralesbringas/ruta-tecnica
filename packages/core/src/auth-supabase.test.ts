import { describe, expect, it, vi } from 'vitest';
import { crearAuthSupabase, type SupabaseLike } from './auth-supabase';

type Fila = {
  id: string;
  empresa_id: string;
  nombre_completo: string;
  rol: string;
  activo: boolean;
};

const PERFIL: Fila = {
  id: 'u1',
  empresa_id: 'e1',
  nombre_completo: 'Carlos Mendoza',
  rol: 'tecnico',
  activo: true,
};

function falso(opciones: {
  login?: Awaited<ReturnType<SupabaseLike['auth']['signInWithPassword']>> | Error;
  perfil?: Fila | null;
  sesion?: { user: { id: string; email?: string } } | null;
}) {
  const signOut = vi.fn(async () => ({ error: null }));
  const login = opciones.login ?? {
    data: { user: { id: 'u1', email: 'carlos@empresa.pe' } },
    error: null,
  };
  const cliente: SupabaseLike = {
    auth: {
      signInWithPassword: vi.fn(async () => {
        if (login instanceof Error) throw login;
        return login;
      }),
      signOut,
      getSession: vi.fn(async () => ({ data: { session: opciones.sesion ?? null } })),
      onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
    },
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({
            data: opciones.perfil === undefined ? PERFIL : opciones.perfil,
            error: null,
          }),
        }),
      }),
    }),
  };
  return { cliente, signOut };
}

describe('crearAuthSupabase · iniciarSesion', () => {
  it('entra con credenciales válidas y trae el perfil', async () => {
    const { cliente } = falso({});
    const r = await crearAuthSupabase(cliente).iniciarSesion('carlos@empresa.pe', 'clave');
    expect(r).toMatchObject({
      ok: true,
      sesion: { userId: 'u1', perfil: { rol: 'tecnico', nombreCompleto: 'Carlos Mendoza' } },
    });
  });

  it('no llama al servidor si el formulario es inválido', async () => {
    const { cliente } = falso({});
    const r = await crearAuthSupabase(cliente).iniciarSesion('', '');
    expect(r).toMatchObject({ ok: false, codigo: 'validacion' });
    expect(cliente.auth.signInWithPassword).not.toHaveBeenCalled();
  });

  it('da el mismo mensaje para correo o contraseña incorrectos (no revela cuál falló)', async () => {
    const { cliente } = falso({
      login: { data: { user: null }, error: { message: 'Invalid login credentials', status: 400 } },
    });
    const r = await crearAuthSupabase(cliente).iniciarSesion('carlos@empresa.pe', 'mala');
    expect(r).toEqual({
      ok: false,
      codigo: 'credenciales',
      mensaje: 'Correo o contraseña incorrectos.',
    });
  });

  it('distingue un fallo de red', async () => {
    const { cliente } = falso({ login: new Error('Failed to fetch') });
    const r = await crearAuthSupabase(cliente).iniciarSesion('carlos@empresa.pe', 'clave');
    expect(r).toMatchObject({ ok: false, codigo: 'red' });
  });

  it('bloquea a un usuario desactivado y cierra la sesión', async () => {
    const { cliente, signOut } = falso({ perfil: { ...PERFIL, activo: false } });
    const r = await crearAuthSupabase(cliente).iniciarSesion('carlos@empresa.pe', 'clave');
    expect(r).toMatchObject({ ok: false, codigo: 'inactivo' });
    expect(signOut).toHaveBeenCalled();
  });

  it('bloquea una cuenta sin perfil y cierra la sesión', async () => {
    const { cliente, signOut } = falso({ perfil: null });
    const r = await crearAuthSupabase(cliente).iniciarSesion('carlos@empresa.pe', 'clave');
    expect(r).toMatchObject({ ok: false, codigo: 'sin_perfil' });
    expect(signOut).toHaveBeenCalled();
  });

  it('trata un rol desconocido como cuenta sin configurar', async () => {
    const { cliente } = falso({ perfil: { ...PERFIL, rol: 'invitado' } });
    const r = await crearAuthSupabase(cliente).iniciarSesion('carlos@empresa.pe', 'clave');
    expect(r).toMatchObject({ ok: false, codigo: 'sin_perfil' });
  });
});

describe('crearAuthSupabase · sesión guardada', () => {
  it('recupera la sesión al abrir la app', async () => {
    const { cliente } = falso({ sesion: { user: { id: 'u1', email: 'carlos@empresa.pe' } } });
    expect(await crearAuthSupabase(cliente).obtenerSesion()).toMatchObject({ userId: 'u1' });
  });

  it('devuelve null si no hay sesión', async () => {
    const { cliente } = falso({});
    expect(await crearAuthSupabase(cliente).obtenerSesion()).toBeNull();
  });

  it('devuelve null si la cuenta guardada fue desactivada', async () => {
    const { cliente } = falso({
      sesion: { user: { id: 'u1' } },
      perfil: { ...PERFIL, activo: false },
    });
    expect(await crearAuthSupabase(cliente).obtenerSesion()).toBeNull();
  });
});
