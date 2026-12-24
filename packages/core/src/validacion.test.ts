import { describe, expect, it } from 'vitest';
import { validarCredenciales } from './validacion';

describe('validarCredenciales', () => {
  it('acepta un correo y una contraseña con valor', () => {
    expect(validarCredenciales('ana@empresa.pe', 'x')).toBeNull();
  });

  it('ignora espacios alrededor del correo', () => {
    expect(validarCredenciales('  ana@empresa.pe  ', 'x')).toBeNull();
  });

  it('pide el correo si está vacío', () => {
    expect(validarCredenciales('   ', 'x')).toMatchObject({
      campo: 'email',
      mensaje: 'Escribe tu correo.',
    });
  });

  it.each(['ana', 'ana@', '@empresa.pe', 'ana@empresa', 'ana @empresa.pe'])(
    'rechaza el correo %s',
    (c) => {
      expect(validarCredenciales(c, 'x')).toMatchObject({ campo: 'email', codigo: 'validacion' });
    },
  );

  it('pide la contraseña si está vacía', () => {
    expect(validarCredenciales('ana@empresa.pe', '')).toMatchObject({ campo: 'password' });
  });
});
