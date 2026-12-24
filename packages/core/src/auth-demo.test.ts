import { describe, expect, it } from 'vitest';
import { CLAVE_DEMO, USUARIOS_DEMO, crearAuthDemo } from './auth-demo';
import { crearAlmacenSesion } from './sesion';

function almacenFalso(): Storage {
  const m = new Map<string, string>();
  return {
    get length() {
      return m.size;
    },
    clear: () => m.clear(),
    getItem: (k) => m.get(k) ?? null,
    key: (i) => [...m.keys()][i] ?? null,
    removeItem: (k) => void m.delete(k),
    setItem: (k, v) => void m.set(k, v),
  };
}

const TECNICO = USUARIOS_DEMO[0]!.email;

describe('crearAuthDemo', () => {
  it('inicia sesión con una cuenta de ejemplo', async () => {
    const auth = crearAuthDemo(almacenFalso());
    const r = await auth.iniciarSesion(TECNICO, CLAVE_DEMO);
    expect(r).toMatchObject({ ok: true, sesion: { perfil: { rol: 'tecnico' } } });
  });

  it('no incluye la contraseña en la sesión', async () => {
    const auth = crearAuthDemo(almacenFalso());
    const r = await auth.iniciarSesion(TECNICO, CLAVE_DEMO);
    expect(JSON.stringify(r)).not.toContain(CLAVE_DEMO);
  });

  it('rechaza una contraseña incorrecta', async () => {
    const auth = crearAuthDemo(almacenFalso());
    expect(await auth.iniciarSesion(TECNICO, 'otra')).toMatchObject({
      ok: false,
      codigo: 'credenciales',
    });
  });

  it('mantiene la sesión al "cerrar y abrir la app"', async () => {
    const almacen = almacenFalso();
    await crearAuthDemo(almacen).iniciarSesion(TECNICO, CLAVE_DEMO);
    const reabierta = crearAuthDemo(almacen);
    expect(await reabierta.obtenerSesion()).toMatchObject({ email: TECNICO });
  });

  it('al cerrar sesión se borra lo guardado', async () => {
    const almacen = almacenFalso();
    const auth = crearAuthDemo(almacen);
    await auth.iniciarSesion(TECNICO, CLAVE_DEMO);
    await auth.cerrarSesion();
    expect(almacen.length).toBe(0);
    expect(await crearAuthDemo(almacen).obtenerSesion()).toBeNull();
  });

  it('avisa a los oyentes cuando cambia la sesión', async () => {
    const auth = crearAuthDemo(almacenFalso());
    const vistos: Array<string | null> = [];
    const parar = auth.suscribir((s) => vistos.push(s?.email ?? null));
    await auth.iniciarSesion(TECNICO, CLAVE_DEMO);
    await auth.cerrarSesion();
    parar();
    await auth.iniciarSesion(TECNICO, CLAVE_DEMO);
    expect(vistos).toEqual([TECNICO, null]);
  });
});

describe('crearAlmacenSesion', () => {
  it('empieza cargando y luego refleja la sesión', async () => {
    const auth = crearAuthDemo(almacenFalso());
    const almacen = crearAlmacenSesion(auth);
    expect(almacen.getSnapshot().cargando).toBe(true);
    await Promise.resolve();
    await Promise.resolve();
    expect(almacen.getSnapshot()).toEqual({ cargando: false, sesion: null });
    await auth.iniciarSesion(TECNICO, CLAVE_DEMO);
    expect(almacen.getSnapshot().sesion?.email).toBe(TECNICO);
  });
});
