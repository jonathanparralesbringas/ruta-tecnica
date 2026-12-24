import type { SupabaseClient } from '@supabase/supabase-js';
import { ROLES, type Rol } from '../tipos';
import {
  ErrorDatos,
  type Cliente,
  type DatosCliente,
  type DatosOrden,
  type DatosSitio,
  type DatosTipoServicio,
  type DatosUsuario,
  type EstadoOrden,
  type Orden,
  type Prioridad,
  type RepositorioDatos,
  type Sitio,
  type TipoServicio,
  type Usuario,
} from './tipos';
import {
  numeroOpcional,
  validarCliente,
  validarOrden,
  validarSitio,
  validarTipoServicio,
  validarUsuario,
  type Errores,
} from './validacion';

interface ErrorPostgrest {
  code?: string | undefined;
  message?: string | undefined;
}

/** Convierte un error de Supabase/PostgREST en un mensaje entendible para la persona. */
export function traducirError(e: ErrorPostgrest | null | undefined): ErrorDatos {
  const msg = e?.message ?? '';
  if (
    e?.code === '42501' ||
    /row-level security|permission denied|solo un (supervisor|administrador)/i.test(msg)
  ) {
    return new ErrorDatos('permiso', 'No tienes permiso para hacer esto.');
  }
  if (e?.code === '23505') return new ErrorDatos('duplicado', 'Ese registro ya existe.');
  if (e?.code === '23503')
    return new ErrorDatos(
      'validacion',
      'Alguno de los datos elegidos ya no existe. Recarga la página.',
    );
  if (e?.code === '23514' || e?.code?.startsWith('22'))
    return new ErrorDatos('validacion', 'Revisa los datos: alguno no es válido.');
  if (/fetch|network|failed to|timeout/i.test(msg) || e?.code === undefined) {
    return new ErrorDatos('red', 'No pudimos conectar. Revisa tu internet e inténtalo de nuevo.');
  }
  return new ErrorDatos('desconocido', 'Algo salió mal. Inténtalo de nuevo.');
}

function exigir(errores: Errores) {
  const campos = Object.keys(errores);
  if (campos.length > 0) throw new ErrorDatos('validacion', errores[campos[0]!]!, errores);
}

const nulo = (v: string | undefined) => (v?.trim() ? v.trim() : null);
const esRol = (v: string): v is Rol => (ROLES as readonly string[]).includes(v);

// ---- filas de la base de datos → modelos de la app (funciones puras, con pruebas)
type Fila = Record<string, unknown>;
const s = (v: unknown) => (typeof v === 'string' ? v : null);

export const aCliente = (f: Fila): Cliente => ({
  id: String(f.id),
  nombre: String(f.nombre),
  documento: s(f.documento),
  correo: s(f.correo),
  telefono: s(f.telefono),
});

export const aSitio = (f: Fila): Sitio => ({
  id: String(f.id),
  clienteId: String(f.cliente_id),
  nombre: String(f.nombre),
  direccion: String(f.direccion),
  referencia: s(f.referencia),
  // numeric llega como string o número según la versión de PostgREST
  latitud: f.latitud == null ? null : Number(f.latitud),
  longitud: f.longitud == null ? null : Number(f.longitud),
  contactoNombre: s(f.contacto_nombre),
  contactoTelefono: s(f.contacto_telefono),
});

export const aTipoServicio = (f: Fila): TipoServicio => ({
  id: String(f.id),
  nombre: String(f.nombre),
  descripcion: s(f.descripcion),
  duracionEstimadaMin: f.duracion_estimada_min == null ? null : Number(f.duracion_estimada_min),
  activo: f.activo !== false,
  pasos: (Array.isArray(f.tipo_servicio_pasos) ? (f.tipo_servicio_pasos as Fila[]) : [])
    .map((p) => ({
      orden: Number(p.orden),
      descripcion: String(p.descripcion),
      obligatorio: p.obligatorio !== false,
    }))
    .sort((a, b) => a.orden - b.orden),
});

const nombreDe = (v: unknown): string | null =>
  v && typeof v === 'object' && !Array.isArray(v)
    ? s((v as Fila).nombre ?? (v as Fila).nombre_completo)
    : null;

export const aOrden = (f: Fila): Orden => ({
  id: String(f.id),
  numero: Number(f.numero),
  clienteId: String(f.cliente_id),
  clienteNombre: nombreDe(f.clientes) ?? '—',
  sitioId: String(f.sitio_id),
  sitioNombre: nombreDe(f.sitios) ?? '—',
  tipoServicioId: s(f.tipo_servicio_id),
  tipoServicioNombre: nombreDe(f.tipos_servicio),
  tecnicoId: s(f.tecnico_id),
  tecnicoNombre: nombreDe(f.tecnico),
  prioridad: f.prioridad as Prioridad,
  estado: f.estado as EstadoOrden,
  descripcion: s(f.descripcion),
  programadaPara: String(f.programada_para),
});

export const aUsuario = (f: Fila): Usuario => ({
  id: String(f.id),
  nombreCompleto: String(f.nombre_completo),
  correo: s(f.correo),
  rol: esRol(String(f.rol)) ? (f.rol as Rol) : 'tecnico',
  activo: f.activo !== false,
});

/** Lee el mensaje que devuelve nuestra Edge Function cuando responde con un error. */
async function errorDeFuncion(e: unknown): Promise<ErrorDatos> {
  const contexto = (e as { context?: unknown } | null)?.context;
  if (contexto instanceof Response) {
    try {
      const cuerpo = (await contexto.json()) as {
        error?: string;
        codigo?: string;
        campos?: Record<string, string>;
      };
      const codigo =
        cuerpo.codigo === 'validacion' ||
        cuerpo.codigo === 'permiso' ||
        cuerpo.codigo === 'duplicado'
          ? cuerpo.codigo
          : 'desconocido';
      return new ErrorDatos(
        codigo,
        cuerpo.error ?? 'Algo salió mal. Inténtalo de nuevo.',
        cuerpo.campos ?? {},
      );
    } catch {
      /* respuesta sin JSON: cae al mensaje genérico */
    }
  }
  return new ErrorDatos('red', 'No pudimos conectar. Revisa tu internet e inténtalo de nuevo.');
}

const COLUMNAS_ORDEN =
  'id, numero, cliente_id, sitio_id, tipo_servicio_id, tecnico_id, prioridad, estado, descripcion, programada_para, ' +
  'clientes(nombre), sitios(nombre), tipos_servicio(nombre), tecnico:perfiles!tecnico_id(nombre_completo)';

/** Repositorio real: Supabase. La seguridad la imponen las políticas RLS, no este código. */
export function crearRepositorioSupabase(
  cliente: SupabaseClient,
  empresaId: string,
  usuarioId?: string,
): RepositorioDatos {
  async function leer(
    tabla: string,
    columnas: string,
    orden?: { col: string; asc: boolean },
  ): Promise<Fila[]> {
    let q = cliente.from(tabla).select(columnas);
    if (orden) q = q.order(orden.col, { ascending: orden.asc });
    const { data, error } = await q;
    if (error) throw traducirError(error);
    return (data ?? []) as unknown as Fila[];
  }
  async function uno(
    promesa: PromiseLike<{ data: unknown; error: ErrorPostgrest | null }>,
  ): Promise<Fila> {
    const { data, error } = await promesa;
    if (error) throw traducirError(error);
    return data as Fila;
  }

  const filaCliente = (d: DatosCliente) => ({
    nombre: d.nombre.trim(),
    documento: nulo(d.documento),
    correo: nulo(d.correo),
    telefono: nulo(d.telefono),
  });
  const filaSitio = (d: DatosSitio) => ({
    nombre: d.nombre.trim(),
    direccion: d.direccion.trim(),
    referencia: nulo(d.referencia),
    latitud: numeroOpcional(d.latitud),
    longitud: numeroOpcional(d.longitud),
    contacto_nombre: nulo(d.contactoNombre),
    contacto_telefono: nulo(d.contactoTelefono),
  });
  const COL_USUARIO = 'id, nombre_completo, correo, rol, activo';

  return {
    async listarClientes() {
      return (
        await leer('clientes', 'id, nombre, documento, correo, telefono', {
          col: 'nombre',
          asc: true,
        })
      ).map(aCliente);
    },
    async crearCliente(d) {
      exigir(validarCliente(d));
      return aCliente(
        await uno(
          cliente
            .from('clientes')
            .insert({ empresa_id: empresaId, ...filaCliente(d) })
            .select()
            .single(),
        ),
      );
    },
    async actualizarCliente(id, d) {
      exigir(validarCliente(d));
      return aCliente(
        await uno(cliente.from('clientes').update(filaCliente(d)).eq('id', id).select().single()),
      );
    },

    async listarSitios() {
      return (await leer('sitios', '*', { col: 'nombre', asc: true })).map(aSitio);
    },
    async crearSitio(clienteId, d) {
      exigir(validarSitio(d));
      return aSitio(
        await uno(
          cliente
            .from('sitios')
            .insert({ empresa_id: empresaId, cliente_id: clienteId, ...filaSitio(d) })
            .select()
            .single(),
        ),
      );
    },
    async actualizarSitio(id, d) {
      exigir(validarSitio(d));
      return aSitio(
        await uno(cliente.from('sitios').update(filaSitio(d)).eq('id', id).select().single()),
      );
    },

    async listarTiposServicio() {
      return (
        await leer('tipos_servicio', '*, tipo_servicio_pasos(orden, descripcion, obligatorio)', {
          col: 'nombre',
          asc: true,
        })
      ).map(aTipoServicio);
    },
    async crearTipoServicio(d: DatosTipoServicio) {
      exigir(validarTipoServicio(d));
      const { data, error } = await cliente.rpc('crear_tipo_servicio', {
        p_nombre: d.nombre.trim(),
        p_descripcion: nulo(d.descripcion) ?? '',
        p_duracion_estimada_min: numeroOpcional(d.duracionEstimadaMin),
        p_pasos: d.pasos.map((p) => ({
          descripcion: p.descripcion.trim(),
          obligatorio: p.obligatorio,
        })),
      });
      if (error) throw traducirError(error);
      const tipos = await this.listarTiposServicio();
      const creado = tipos.find((t) => t.id === data);
      if (!creado)
        throw new ErrorDatos(
          'desconocido',
          'Se guardó, pero no pudimos leerlo. Recarga la página.',
        );
      return creado;
    },

    async listarOrdenes() {
      return (await leer('ordenes', COLUMNAS_ORDEN, { col: 'numero', asc: false })).map(aOrden);
    },
    async crearOrden(d: DatosOrden) {
      exigir(validarOrden(d));
      const { data, error } = await cliente.rpc('crear_orden', {
        p_cliente_id: d.clienteId,
        p_sitio_id: d.sitioId,
        p_tipo_servicio_id: d.tipoServicioId || null,
        p_tecnico_id: d.tecnicoId || null,
        p_prioridad: d.prioridad,
        p_descripcion: d.descripcion ?? '',
        p_programada_para: new Date(d.programadaPara).toISOString(),
      });
      if (error) throw traducirError(error);
      return aOrden(
        await uno(
          cliente
            .from('ordenes')
            .select(COLUMNAS_ORDEN)
            .eq('id', data as string)
            .single(),
        ),
      );
    },

    async listarUsuarios() {
      return (await leer('perfiles', COL_USUARIO, { col: 'nombre_completo', asc: true })).map(
        aUsuario,
      );
    },
    async crearUsuario(d: DatosUsuario) {
      exigir(validarUsuario(d));
      const { data, error } = await cliente.functions.invoke('crear-usuario', {
        body: {
          nombreCompleto: d.nombreCompleto.trim(),
          correo: d.correo.trim().toLowerCase(),
          rol: d.rol,
        },
      });
      if (error) throw await errorDeFuncion(error);
      const r = data as { usuario: Fila; claveTemporal: string };
      return { usuario: aUsuario(r.usuario), claveTemporal: r.claveTemporal };
    },
    async cambiarActivoUsuario(id, activo) {
      if (!activo && id === usuarioId)
        throw new ErrorDatos('validacion', 'No puedes desactivar tu propia cuenta.');
      return aUsuario(
        await uno(
          cliente.from('perfiles').update({ activo }).eq('id', id).select(COL_USUARIO).single(),
        ),
      );
    },
  };
}
