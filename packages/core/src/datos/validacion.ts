import { ROLES } from '../tipos';
import {
  PRIORIDADES,
  type DatosCliente,
  type DatosOrden,
  type DatosSitio,
  type DatosTipoServicio,
  type DatosUsuario,
} from './tipos';

/** Mapa campo → mensaje. Vacío significa que todo está bien. */
export type Errores = Record<string, string>;

const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const TELEFONO = /^\+?[0-9][0-9 ()-]{5,19}$/;

const vacio = (v: string | undefined) => (v ?? '').trim() === '';

export function validarCliente(d: DatosCliente): Errores {
  const e: Errores = {};
  if (vacio(d.nombre)) e.nombre = 'Escribe el nombre del cliente.';
  if (!vacio(d.correo) && !CORREO.test(d.correo!.trim())) e.correo = 'Escribe un correo válido.';
  if (!vacio(d.telefono) && !TELEFONO.test(d.telefono!.trim())) {
    e.telefono = 'Escribe un teléfono válido (solo números, espacios, + y guiones).';
  }
  return e;
}

/** Convierte un texto a número, o `null` si está vacío, o `NaN` si no es un número. */
export function numeroOpcional(texto: string | undefined): number | null {
  if (vacio(texto)) return null;
  return Number(texto!.trim().replace(',', '.'));
}

export function validarSitio(d: DatosSitio): Errores {
  const e: Errores = {};
  if (vacio(d.nombre)) e.nombre = 'Escribe el nombre del sitio.';
  if (vacio(d.direccion)) e.direccion = 'Escribe la dirección.';
  if (!vacio(d.contactoTelefono) && !TELEFONO.test(d.contactoTelefono!.trim())) {
    e.contactoTelefono = 'Escribe un teléfono válido.';
  }
  const lat = numeroOpcional(d.latitud);
  const lon = numeroOpcional(d.longitud);
  if (Number.isNaN(lat)) e.latitud = 'La latitud debe ser un número.';
  else if (lat !== null && (lat < -90 || lat > 90)) e.latitud = 'La latitud va de -90 a 90.';
  if (Number.isNaN(lon)) e.longitud = 'La longitud debe ser un número.';
  else if (lon !== null && (lon < -180 || lon > 180)) e.longitud = 'La longitud va de -180 a 180.';
  if (!e.latitud && !e.longitud) {
    if (lat !== null && lon === null) e.longitud = 'Falta la longitud.';
    if (lat === null && lon !== null) e.latitud = 'Falta la latitud.';
  }
  return e;
}

export function validarTipoServicio(d: DatosTipoServicio): Errores {
  const e: Errores = {};
  if (vacio(d.nombre)) e.nombre = 'Escribe el nombre del tipo de servicio.';
  const dur = numeroOpcional(d.duracionEstimadaMin);
  if (dur !== null && (!Number.isInteger(dur) || dur <= 0)) {
    e.duracionEstimadaMin = 'Escribe los minutos como un número entero mayor que 0.';
  }
  if (d.pasos.length === 0) e.pasos = 'Agrega al menos un paso al checklist.';
  else if (d.pasos.some((p) => vacio(p.descripcion))) e.pasos = 'Hay pasos sin descripción.';
  return e;
}

export function validarOrden(d: DatosOrden): Errores {
  const e: Errores = {};
  if (vacio(d.clienteId)) e.clienteId = 'Elige un cliente.';
  if (vacio(d.sitioId)) e.sitioId = 'Elige un sitio.';
  if (!PRIORIDADES.includes(d.prioridad)) e.prioridad = 'Elige una prioridad.';
  if (vacio(d.programadaPara)) e.programadaPara = 'Indica la fecha y la hora.';
  else if (Number.isNaN(new Date(d.programadaPara).getTime())) {
    e.programadaPara = 'La fecha y la hora no son válidas.';
  }
  return e;
}

export function validarUsuario(d: DatosUsuario): Errores {
  const e: Errores = {};
  if (vacio(d.nombreCompleto)) e.nombreCompleto = 'Escribe el nombre completo.';
  if (vacio(d.correo)) e.correo = 'Escribe el correo.';
  else if (!CORREO.test(d.correo.trim())) e.correo = 'Escribe un correo válido.';
  if (!ROLES.includes(d.rol)) e.rol = 'Elige un rol.';
  return e;
}

/** Contraseña nueva (recuperación): mínimo 8 caracteres, con letras y números. */
export function validarClaveNueva(clave: string): string | null {
  if (clave.length < 8) return 'La contraseña debe tener al menos 8 caracteres.';
  if (!/[A-Za-z]/.test(clave) || !/[0-9]/.test(clave)) {
    return 'Usa letras y números en la contraseña.';
  }
  return null;
}

const ALFABETO = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789'; // sin 0/O, 1/l/I

/** Clave temporal legible y aleatoria (criptográfica) para un usuario nuevo. */
export function generarClaveTemporal(largo = 12): string {
  const bytes = new Uint8Array(largo);
  crypto.getRandomValues(bytes);
  let clave = '';
  for (const b of bytes) clave += ALFABETO[b % ALFABETO.length];
  // garantiza letra y número, para pasar validarClaveNueva si se reutiliza
  return /[0-9]/.test(clave) && /[A-Za-z]/.test(clave) ? clave : generarClaveTemporal(largo);
}
