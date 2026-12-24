import { describe, expect, it, vi } from 'vitest';
import {
  generarClaveTemporal,
  manejar,
  type Dependencias,
  type Peticion,
} from '../../supabase/functions/crear-usuario/logica';

const ADMIN_ID = 'admin-1';
const BUENA: Peticion = {
  metodo: 'POST',
  autorizacion: 'Bearer token-valido',
  cuerpo: { nombreCompleto: ' Luis Soto ', correo: ' Luis@Empresa.pe ', rol: 'tecnico' },
};

function deps(cambios: Partial<Dependencias> = {}) {
  const d = {
    autenticar: vi.fn(async (t: string) => (t === 'token-valido' ? ADMIN_ID : null)),
    leerPerfil: vi.fn(async () => ({ empresa_id: 'empresa-1', rol: 'admin', activo: true })),
    crearCuenta: vi.fn(async () => ({ id: 'nuevo-1' })),
    guardarPerfil: vi.fn(async (p: { id: string }) => ({
      id: p.id,
      nombre_completo: 'Luis Soto',
      activo: true,
    })),
    borrarCuenta: vi.fn(async () => undefined),
    generarClave: vi.fn(() => 'ClaveTemp2027'),
    ...cambios,
  } satisfies Dependencias;
  return d;
}

describe('función crear-usuario', () => {
  it('un administrador crea el usuario y recibe la clave temporal una vez', async () => {
    const d = deps();
    const r = await manejar(BUENA, d);
    expect(r.status).toBe(200);
    expect(r.cuerpo).toMatchObject({ claveTemporal: 'ClaveTemp2027', usuario: { id: 'nuevo-1' } });
    expect(d.crearCuenta).toHaveBeenCalledWith('luis@empresa.pe', 'ClaveTemp2027');
  });

  it('el perfil se guarda en la empresa de QUIEN CREA, aunque el cliente mande otra', async () => {
    const d = deps();
    await manejar(
      {
        ...BUENA,
        cuerpo: { ...(BUENA.cuerpo as object), empresa_id: 'otra-empresa', empresaId: 'otra' },
      },
      d,
    );
    expect(d.guardarPerfil).toHaveBeenCalledWith({
      id: 'nuevo-1',
      empresa_id: 'empresa-1',
      nombre_completo: 'Luis Soto',
      correo: 'luis@empresa.pe',
      rol: 'tecnico',
    });
  });

  it('sin sesión o con un token inválido no se crea nada', async () => {
    for (const autorizacion of [null, '', 'Bearer ', 'Bearer falso']) {
      const d = deps();
      const r = await manejar({ ...BUENA, autorizacion }, d);
      expect(r.status).toBe(401);
      expect(d.crearCuenta).not.toHaveBeenCalled();
    }
  });

  it.each([
    ['supervisor', true],
    ['tecnico', true],
    ['admin', false], // administrador desactivado
  ])('rechaza a un %s (activo: %s)', async (rol, activo) => {
    const d = deps({ leerPerfil: vi.fn(async () => ({ empresa_id: 'e', rol, activo })) });
    const r = await manejar(BUENA, d);
    expect(r.status).toBe(403);
    expect(d.crearCuenta).not.toHaveBeenCalled();
  });

  it('rechaza si quien llama no tiene perfil', async () => {
    const d = deps({ leerPerfil: vi.fn(async () => null) });
    expect((await manejar(BUENA, d)).status).toBe(403);
  });

  it('valida los datos antes de crear la cuenta', async () => {
    const casos: [unknown, string][] = [
      [{ nombreCompleto: '', correo: 'a@b.pe', rol: 'tecnico' }, 'nombreCompleto'],
      [{ nombreCompleto: 'X', correo: 'sin-arroba', rol: 'tecnico' }, 'correo'],
      [{ nombreCompleto: 'X', correo: 'a@b.pe', rol: 'dueño' }, 'rol'],
      [{ nombreCompleto: 'X', correo: 'a@b.pe' }, 'rol'],
      [null, 'nombreCompleto'],
    ];
    for (const [cuerpo, campo] of casos) {
      const d = deps();
      const r = await manejar({ ...BUENA, cuerpo }, d);
      expect(r.status).toBe(400);
      expect(r.cuerpo).toMatchObject({
        codigo: 'validacion',
        campos: { [campo]: expect.any(String) },
      });
      expect(d.crearCuenta).not.toHaveBeenCalled();
    }
  });

  it('un correo repetido da un error claro', async () => {
    const d = deps({ crearCuenta: vi.fn(async () => ({ error: 'duplicado' as const })) });
    const r = await manejar(BUENA, d);
    expect(r.status).toBe(409);
    expect(r.cuerpo).toMatchObject({ codigo: 'duplicado' });
    expect(d.guardarPerfil).not.toHaveBeenCalled();
  });

  it('si falla guardar el perfil, borra la cuenta recién creada (no queda a medias)', async () => {
    const d = deps({ guardarPerfil: vi.fn(async () => null) });
    const r = await manejar(BUENA, d);
    expect(r.status).toBe(500);
    expect(d.borrarCuenta).toHaveBeenCalledWith('nuevo-1');
    expect(JSON.stringify(r.cuerpo)).not.toContain('ClaveTemp2027');
  });

  it('solo acepta POST', async () => {
    expect((await manejar({ ...BUENA, metodo: 'GET' }, deps())).status).toBe(405);
  });

  it('la clave temporal generada es aleatoria y usable', () => {
    const a = generarClaveTemporal();
    expect(a).toMatch(/^(?=.*[0-9])(?=.*[A-Za-z])[A-Za-z0-9]{12}$/);
    expect(generarClaveTemporal()).not.toBe(a);
  });
});
