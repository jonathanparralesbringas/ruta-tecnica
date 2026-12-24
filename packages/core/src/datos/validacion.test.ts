import { describe, expect, it } from 'vitest';
import {
  generarClaveTemporal,
  validarClaveNueva,
  validarCliente,
  validarOrden,
  validarSitio,
  validarTipoServicio,
  validarUsuario,
} from './validacion';

describe('validarCliente', () => {
  it('solo el nombre es obligatorio', () => {
    expect(validarCliente({ nombre: 'Torre Centro' })).toEqual({});
    expect(validarCliente({ nombre: '   ' })).toHaveProperty('nombre');
  });
  it('revisa correo y teléfono solo si se escriben', () => {
    expect(validarCliente({ nombre: 'X', correo: 'no-es-correo' })).toHaveProperty('correo');
    expect(validarCliente({ nombre: 'X', correo: 'a@b.pe', telefono: '987 654 321' })).toEqual({});
    expect(validarCliente({ nombre: 'X', telefono: 'abc' })).toHaveProperty('telefono');
    expect(validarCliente({ nombre: 'X', telefono: '+51 987654321' })).toEqual({});
  });
});

describe('validarSitio', () => {
  const base = { nombre: 'Sede', direccion: 'Av. Lima 1' };
  it('exige nombre y dirección', () => {
    expect(validarSitio(base)).toEqual({});
    expect(validarSitio({ ...base, nombre: '' })).toHaveProperty('nombre');
    expect(validarSitio({ ...base, direccion: ' ' })).toHaveProperty('direccion');
  });
  it('la ubicación va completa o no va', () => {
    expect(validarSitio({ ...base, latitud: '-12.05', longitud: '-77.04' })).toEqual({});
    expect(validarSitio({ ...base, latitud: '-12,05', longitud: '-77,04' })).toEqual({}); // coma decimal
    expect(validarSitio({ ...base, latitud: '-12.05' })).toHaveProperty('longitud');
    expect(validarSitio({ ...base, longitud: '-77.04' })).toHaveProperty('latitud');
  });
  it('rechaza coordenadas fuera de rango o que no son números', () => {
    expect(validarSitio({ ...base, latitud: '95', longitud: '0' })).toHaveProperty('latitud');
    expect(validarSitio({ ...base, latitud: '0', longitud: '190' })).toHaveProperty('longitud');
    expect(validarSitio({ ...base, latitud: 'abc', longitud: '0' })).toHaveProperty('latitud');
  });
});

describe('validarTipoServicio', () => {
  const paso = { descripcion: 'Revisar', obligatorio: true };
  it('pide nombre y al menos un paso con texto', () => {
    expect(validarTipoServicio({ nombre: 'Mantenimiento', pasos: [paso] })).toEqual({});
    expect(validarTipoServicio({ nombre: '', pasos: [paso] })).toHaveProperty('nombre');
    expect(validarTipoServicio({ nombre: 'X', pasos: [] })).toHaveProperty('pasos');
    expect(
      validarTipoServicio({ nombre: 'X', pasos: [paso, { descripcion: ' ', obligatorio: true }] }),
    ).toHaveProperty('pasos');
  });
  it('la duración, si se escribe, es un entero positivo', () => {
    for (const mala of ['0', '-5', '1.5', 'abc']) {
      expect(
        validarTipoServicio({ nombre: 'X', pasos: [paso], duracionEstimadaMin: mala }),
      ).toHaveProperty('duracionEstimadaMin');
    }
    expect(validarTipoServicio({ nombre: 'X', pasos: [paso], duracionEstimadaMin: '90' })).toEqual(
      {},
    );
  });
});

describe('validarOrden', () => {
  const ok = {
    clienteId: 'c',
    sitioId: 's',
    prioridad: 'normal' as const,
    programadaPara: '2027-01-04T09:00',
  };
  it('acepta una orden completa', () => expect(validarOrden(ok)).toEqual({}));
  it('exige cliente, sitio y fecha válida', () => {
    expect(validarOrden({ ...ok, clienteId: '' })).toHaveProperty('clienteId');
    expect(validarOrden({ ...ok, sitioId: '' })).toHaveProperty('sitioId');
    expect(validarOrden({ ...ok, programadaPara: '' })).toHaveProperty('programadaPara');
    expect(validarOrden({ ...ok, programadaPara: 'mañana' })).toHaveProperty('programadaPara');
  });
});

describe('validarUsuario', () => {
  it('pide nombre, correo válido y rol', () => {
    expect(
      validarUsuario({ nombreCompleto: 'Ana Ríos', correo: 'ana@empresa.pe', rol: 'tecnico' }),
    ).toEqual({});
    expect(
      validarUsuario({ nombreCompleto: '', correo: 'ana@empresa.pe', rol: 'tecnico' }),
    ).toHaveProperty('nombreCompleto');
    expect(validarUsuario({ nombreCompleto: 'Ana', correo: 'ana', rol: 'tecnico' })).toHaveProperty(
      'correo',
    );
    expect(
      validarUsuario({ nombreCompleto: 'Ana', correo: 'a@b.pe', rol: 'jefe' as never }),
    ).toHaveProperty('rol');
  });
});

describe('contraseñas', () => {
  it('la nueva contraseña pide 8 caracteres con letras y números', () => {
    expect(validarClaveNueva('corta1')).not.toBeNull();
    expect(validarClaveNueva('solo letras largas')).not.toBeNull();
    expect(validarClaveNueva('12345678')).not.toBeNull();
    expect(validarClaveNueva('Segura2027')).toBeNull();
  });
  it('la clave temporal es larga, aleatoria y válida como contraseña', () => {
    const claves = new Set(Array.from({ length: 50 }, () => generarClaveTemporal()));
    expect(claves.size).toBe(50);
    for (const c of claves) {
      expect(c).toHaveLength(12);
      expect(validarClaveNueva(c)).toBeNull();
      expect(c).not.toMatch(/[0OlI1]/);
    }
  });
});
