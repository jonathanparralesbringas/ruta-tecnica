import type { SupabaseClient } from '@supabase/supabase-js';
import { ROLES, type Rol } from '../tipos';
import {
  ErrorDatos,
  TAMANO_PAGINA,
  type Cliente,
  type DatosCliente,
  type DatosOrden,
  type DatosSitio,
  type DatosTipoServicio,
  type DatosUsuario,
  type DetalleOrden,
  type EstadoOrden,
  type EtiquetaFoto,
  type EventoOrden,
  type EvidenciaOrden,
  type FiltrosOrdenes,
  type MaterialOrden,
  type Orden,
  type PaginaOrdenes,
  type PasoOrden,
  type Prioridad,
  type RepositorioDatos,
  type ResultadoPaso,
  type Sitio,
  type Tablero,
  type TipoAviso,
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
  // Reglas de negocio de nuestras funciones (mensajes escritos para la persona).
  if (e?.code === 'RT001') return new ErrorDatos('validacion', msg);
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
const num = (v: unknown): number | null =>
  v === null || v === undefined || v === '' || Number.isNaN(Number(v)) ? null : Number(v);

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
  observaciones: s(f.observaciones),
  programadaPara: String(f.programada_para),
});

/** Fila que devuelve la función `buscar_ordenes` (ya trae los nombres). */
export const aOrdenBusqueda = (f: Fila): Orden => ({
  id: String(f.id),
  numero: Number(f.numero),
  clienteId: String(f.cliente_id),
  clienteNombre: String(f.cliente_nombre),
  sitioId: String(f.sitio_id),
  sitioNombre: String(f.sitio_nombre),
  tipoServicioId: s(f.tipo_servicio_id),
  tipoServicioNombre: s(f.tipo_servicio_nombre),
  tecnicoId: s(f.tecnico_id),
  tecnicoNombre: s(f.tecnico_nombre),
  prioridad: f.prioridad as Prioridad,
  estado: f.estado as EstadoOrden,
  descripcion: s(f.descripcion),
  observaciones: s(f.observaciones),
  programadaPara: String(f.programada_para),
});

export const aEvento = (f: Fila): EventoOrden => {
  const d = (f.detalle && typeof f.detalle === 'object' ? f.detalle : {}) as Fila;
  return {
    id: String(f.id),
    tipo: String(f.tipo),
    estadoAnterior: s(f.estado_anterior) as EstadoOrden | null,
    estadoNuevo: s(f.estado_nuevo) as EstadoOrden | null,
    usuarioNombre: nombreDe(f.usuario),
    creadoEn: String(f.creado_en),
    origen: s(d.origen) ?? 'desconocido',
    motivo: s(d.motivo),
    tecnicoAnterior: s(d.tecnico_anterior_nombre),
    tecnicoNuevo: s(d.tecnico_nuevo_nombre),
    latitud: num(f.latitud),
    longitud: num(f.longitud),
    distanciaM: num(d.distancia_m),
    fueraDeRango: typeof d.fuera_de_rango === 'boolean' ? d.fuera_de_rango : null,
    sinUbicacion: d.sin_ubicacion === true,
    ubicacion: s(d.ubicacion),
    ocurrioEn: s(d.ocurrio_en),
  };
};

const ETIQUETAS: readonly string[] = ['antes', 'durante', 'despues'];
const RESULTADOS: readonly string[] = ['pendiente', 'hecho', 'no_aplica', 'con_observacion'];

export const aPaso = (f: Fila): PasoOrden => ({
  id: String(f.id),
  orden: Number(f.orden),
  descripcion: String(f.descripcion),
  obligatorio: f.obligatorio !== false,
  resultado: (RESULTADOS.includes(String(f.resultado))
    ? f.resultado
    : 'pendiente') as ResultadoPaso,
  observacion: s(f.observacion),
});

export const aMaterial = (f: Fila): MaterialOrden => ({
  id: String(f.id),
  nombre: String(f.nombre),
  cantidad: Number(f.cantidad),
  unidad: s(f.unidad),
});

/** `urls` trae las direcciones temporales por ruta de archivo; sin ellas la evidencia no se puede mostrar. */
export const aEvidencia = (
  f: Fila,
  urls: Map<string, { url: string; descarga: string }>,
): EvidenciaOrden | null => {
  const dir = urls.get(String(f.ruta_archivo));
  const tipo = f.tipo === 'firma' ? 'firma' : f.tipo === 'foto' ? 'foto' : null;
  if (!dir || !tipo) return null;
  const etiqueta = s(f.etiqueta);
  return {
    id: String(f.id),
    tipo,
    etiqueta: etiqueta && ETIQUETAS.includes(etiqueta) ? (etiqueta as EtiquetaFoto) : null,
    tomadaEn: String(f.tomada_en),
    firmante: s(f.firmante),
    usuarioNombre: nombreDe(f.creador),
    latitud: num(f.latitud),
    longitud: num(f.longitud),
    url: dir.url,
    urlDescarga: dir.descarga,
  };
};

/** Límites de un rango de días locales (ambos incluidos) para filtrar por fecha programada. */
export function limitesDelDia(
  desde?: string,
  hasta?: string,
): { desde: string | null; hasta: string | null } {
  const inicio = (d: string) => new Date(`${d}T00:00:00`);
  const siguiente = (d: string) => {
    const f = inicio(d);
    f.setDate(f.getDate() + 1);
    return f;
  };
  const a = desde ? inicio(desde) : null;
  const b = hasta ? siguiente(hasta) : null;
  return {
    desde: a && !Number.isNaN(a.getTime()) ? a.toISOString() : null,
    hasta: b && !Number.isNaN(b.getTime()) ? b.toISOString() : null,
  };
}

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
  'id, numero, cliente_id, sitio_id, tipo_servicio_id, tecnico_id, prioridad, estado, descripcion, observaciones, notas_tecnico, motivo_sin_firma, programada_para, ' +
  'clientes(nombre), sitios(nombre, direccion), tipos_servicio(nombre), tecnico:perfiles!tecnico_id(nombre_completo)';

const UNA_HORA = 3600;

/** Direcciones temporales (una hora) para ver y para descargar cada archivo del bucket privado. */
async function direcciones(
  cliente: SupabaseClient,
  rutas: string[],
): Promise<Map<string, { url: string; descarga: string }>> {
  const salida = new Map<string, { url: string; descarga: string }>();
  if (rutas.length === 0) return salida;
  const almacen = cliente.storage.from('evidencias');
  const [ver, bajar] = await Promise.all([
    almacen.createSignedUrls(rutas, UNA_HORA),
    almacen.createSignedUrls(rutas, UNA_HORA, { download: true }),
  ]);
  const descarga = new Map((bajar.data ?? []).map((d) => [d.path, d.signedUrl]));
  for (const d of ver.data ?? []) {
    if (d.path && d.signedUrl)
      salida.set(d.path, { url: d.signedUrl, descarga: descarga.get(d.path) ?? d.signedUrl });
  }
  return salida;
}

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

    async buscarOrdenes(f: FiltrosOrdenes): Promise<PaginaOrdenes> {
      const tamano = Math.min(Math.max(f.tamano ?? TAMANO_PAGINA, 1), 100);
      const pagina = Math.max(f.pagina, 1);
      const { desde, hasta } = limitesDelDia(f.desde, f.hasta);
      const { data, error } = await cliente.rpc('buscar_ordenes', {
        p_estado: f.estado || null,
        p_tecnico_id: f.tecnicoId || null,
        p_prioridad: f.prioridad || null,
        p_cliente_id: f.clienteId || null,
        p_desde: desde,
        p_hasta: hasta,
        p_texto: f.texto?.trim() || null,
        p_limite: tamano,
        p_desplazamiento: (pagina - 1) * tamano,
      });
      if (error) throw traducirError(error);
      const filas = (data ?? []) as Fila[];
      return {
        ordenes: filas.map(aOrdenBusqueda),
        total: filas.length > 0 ? Number(filas[0]!.total) : 0,
      };
    },
    async obtenerOrden(id): Promise<DetalleOrden> {
      const { data, error } = await cliente
        .from('ordenes')
        .select(
          COLUMNAS_ORDEN +
            ', eventos_orden(id, tipo, estado_anterior, estado_nuevo, detalle, creado_en, usuario:perfiles!usuario_id(nombre_completo))',
        )
        .eq('id', id)
        .order('creado_en', { referencedTable: 'eventos_orden', ascending: true })
        .maybeSingle();
      if (error) throw traducirError(error);
      if (!data) throw new ErrorDatos('desconocido', 'No encontramos esa orden.');
      const fila = data as unknown as Fila;
      const sitio = (fila.sitios ?? {}) as Fila;
      const eventos = Array.isArray(fila.eventos_orden) ? (fila.eventos_orden as Fila[]) : [];
      const [pasos, materiales, evidencias, incidentes, comentarios] = await Promise.all([
        cliente
          .from('orden_pasos')
          .select('id, orden, descripcion, obligatorio, resultado, observacion')
          .eq('orden_id', id)
          .order('orden'),
        cliente
          .from('orden_materiales')
          .select('id, nombre, cantidad, unidad')
          .eq('orden_id', id)
          .order('creado_en'),
        cliente
          .from('evidencias')
          .select(
            'id, tipo, etiqueta, ruta_archivo, tomada_en, firmante, latitud, longitud, creador:perfiles!creada_por(nombre_completo)',
          )
          .eq('orden_id', id)
          .order('tomada_en'),
        cliente
          .from('incidentes')
          .select(
            'id, motivo, creado_en, resuelto_en, creador:perfiles!creado_por(nombre_completo), resolutor:perfiles!resuelto_por(nombre_completo)',
          )
          .eq('orden_id', id)
          .order('creado_en'),
        cliente
          .from('comentarios')
          .select('id, texto, creado_en, autor:perfiles!autor_id(nombre_completo)')
          .eq('orden_id', id)
          .order('creado_en'),
      ]);
      for (const r of [pasos, materiales, evidencias, incidentes, comentarios])
        if (r.error) throw traducirError(r.error);
      const filasEv = (evidencias.data ?? []) as unknown as Fila[];
      const urls = await direcciones(
        cliente,
        filasEv.map((f) => String(f.ruta_archivo)),
      );
      return {
        ...aOrden(fila),
        sitioDireccion: s(sitio.direccion) ?? '',
        eventos: eventos.map(aEvento),
        notasTecnico: s(fila.notas_tecnico),
        motivoSinFirma: s(fila.motivo_sin_firma),
        pasos: ((pasos.data ?? []) as unknown as Fila[]).map(aPaso),
        materiales: ((materiales.data ?? []) as unknown as Fila[]).map(aMaterial),
        evidencias: filasEv
          .map((f) => aEvidencia(f, urls))
          .filter((e): e is EvidenciaOrden => e !== null),
        incidentes: ((incidentes.data ?? []) as unknown as Fila[]).map((f) => ({
          id: String(f.id),
          motivo: String(f.motivo),
          creadoPorNombre: nombreDe(f.creador),
          creadoEn: String(f.creado_en),
          resueltoEn: s(f.resuelto_en),
          resueltoPorNombre: nombreDe(f.resolutor),
        })),
        comentarios: ((comentarios.data ?? []) as unknown as Fila[]).map((f) => ({
          id: String(f.id),
          autorNombre: nombreDe(f.autor),
          texto: String(f.texto),
          creadoEn: String(f.creado_en),
        })),
      };
    },
    async agregarComentario(ordenId, texto) {
      const limpio = texto.trim();
      if (limpio.length === 0)
        throw new ErrorDatos('validacion', 'Escribe el comentario.', {
          texto: 'Escribe el comentario.',
        });
      if (limpio.length > 1000)
        throw new ErrorDatos('validacion', 'El comentario es muy largo (máximo 1000).', {
          texto: 'El comentario es muy largo (máximo 1000).',
        });
      const { error } = await cliente
        .from('comentarios')
        .insert({ orden_id: ordenId, texto: limpio });
      if (error) throw traducirError(error);
    },
    async mapaDelDia(dia) {
      const { data, error } = await cliente.rpc('mapa_del_dia', { p_dia: dia });
      if (error) throw traducirError(error);
      const m = (data ?? {}) as Fila;
      const lista = (k: string) => (Array.isArray(m[k]) ? (m[k] as Fila[]) : []);
      return {
        sinCoordenadas: Number(m.sin_coordenadas ?? 0),
        ordenes: lista('ordenes').map((f) => ({
          id: String(f.id),
          numero: Number(f.numero),
          estado: String(f.estado) as EstadoOrden,
          cliente: String(f.cliente),
          sitio: String(f.sitio),
          latitud: Number(f.latitud),
          longitud: Number(f.longitud),
          tecnico: s(f.tecnico),
        })),
        tecnicos: lista('tecnicos').map((f) => ({
          id: String(f.id),
          nombre: String(f.nombre),
          latitud: Number(f.latitud),
          longitud: Number(f.longitud),
          cuando: String(f.cuando),
          ordenNumero: Number(f.orden_numero),
        })),
      };
    },
    async resolverIncidente(id) {
      const { error } = await cliente
        .from('incidentes')
        .update({ resuelto_en: new Date().toISOString() })
        .eq('id', id);
      if (error) throw traducirError(error);
    },
    async listarAvisos() {
      const { data, error } = await cliente
        .from('notificaciones')
        .select('id, tipo, orden_id, titulo, cuerpo, creada_en, leida_en')
        .order('creada_en', { ascending: false })
        .limit(50);
      if (error) throw traducirError(error);
      return ((data ?? []) as unknown as Fila[]).map((f) => ({
        id: String(f.id),
        tipo: String(f.tipo) as TipoAviso,
        ordenId: s(f.orden_id),
        titulo: String(f.titulo),
        cuerpo: String(f.cuerpo),
        creadaEn: String(f.creada_en),
        leida: f.leida_en != null,
      }));
    },
    async marcarAvisosLeidos(ids) {
      let consulta = cliente.from('notificaciones').update({ leida_en: new Date().toISOString() });
      consulta = ids ? consulta.in('id', ids) : consulta.is('leida_en', null);
      const { error } = await consulta;
      if (error) throw traducirError(error);
    },
    async tablero(rango) {
      const { data, error } = await cliente.rpc('tablero', {
        p_desde: rango.desde,
        p_hasta: rango.hasta,
      });
      if (error) throw traducirError(error);
      const t = (data ?? {}) as Fila;
      const porTecnico = Array.isArray(t.por_tecnico) ? (t.por_tecnico as Fila[]) : [];
      return {
        total: Number(t.total ?? 0),
        porEstado: (t.por_estado ?? {}) as Tablero['porEstado'],
        completadas: Number(t.completadas ?? 0),
        aTiempo: Number(t.a_tiempo ?? 0),
        minutosPromedio: num(t.minutos_promedio),
        porTecnico: porTecnico.map((x) => ({
          tecnicoId: String(x.tecnico_id),
          nombre: s(x.nombre) ?? 'Sin nombre',
          total: Number(x.total),
          completadas: Number(x.completadas),
        })),
      };
    },
    async asignarOrden(id, tecnicoId) {
      const { error } = await cliente.rpc('asignar_orden', {
        p_orden_id: id,
        p_tecnico_id: tecnicoId,
      });
      if (error) throw traducirError(error);
    },
    async cancelarOrden(id, motivo) {
      const { error } = await cliente.rpc('cancelar_orden', {
        p_orden_id: id,
        p_motivo: motivo.trim(),
      });
      if (error) throw traducirError(error);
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
        p_observaciones: d.observaciones ?? '',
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
