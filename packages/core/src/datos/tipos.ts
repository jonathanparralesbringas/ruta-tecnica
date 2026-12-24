import type { Rol } from '../tipos';

export type Prioridad = 'baja' | 'normal' | 'alta' | 'urgente';
export const PRIORIDADES: readonly Prioridad[] = ['baja', 'normal', 'alta', 'urgente'];
export const NOMBRE_PRIORIDAD: Record<Prioridad, string> = {
  baja: 'Baja',
  normal: 'Normal',
  alta: 'Alta',
  urgente: 'Urgente',
};

export type EstadoOrden =
  'pendiente' | 'asignada' | 'en_camino' | 'en_ejecucion' | 'completada' | 'cancelada';
export const NOMBRE_ESTADO: Record<EstadoOrden, string> = {
  pendiente: 'Pendiente',
  asignada: 'Asignada',
  en_camino: 'En camino',
  en_ejecucion: 'En ejecución',
  completada: 'Completada',
  cancelada: 'Cancelada',
};

export interface Cliente {
  id: string;
  nombre: string;
  documento: string | null;
  correo: string | null;
  telefono: string | null;
}
export interface DatosCliente {
  nombre: string;
  documento?: string | undefined;
  correo?: string | undefined;
  telefono?: string | undefined;
}

export interface Sitio {
  id: string;
  clienteId: string;
  nombre: string;
  direccion: string;
  referencia: string | null;
  latitud: number | null;
  longitud: number | null;
  contactoNombre: string | null;
  contactoTelefono: string | null;
}
export interface DatosSitio {
  nombre: string;
  direccion: string;
  referencia?: string | undefined;
  /** Texto del formulario: se convierte a número al validar. Vacío = sin ubicación. */
  latitud?: string | undefined;
  longitud?: string | undefined;
  contactoNombre?: string | undefined;
  contactoTelefono?: string | undefined;
}

export interface PasoPlantilla {
  orden: number;
  descripcion: string;
  obligatorio: boolean;
}
export interface TipoServicio {
  id: string;
  nombre: string;
  descripcion: string | null;
  duracionEstimadaMin: number | null;
  activo: boolean;
  pasos: PasoPlantilla[];
}
export interface DatosTipoServicio {
  nombre: string;
  descripcion?: string | undefined;
  /** Texto del formulario (minutos). Vacío = sin estimación. */
  duracionEstimadaMin?: string | undefined;
  pasos: { descripcion: string; obligatorio: boolean }[];
}

export interface Orden {
  id: string;
  numero: number;
  clienteId: string;
  clienteNombre: string;
  sitioId: string;
  sitioNombre: string;
  tipoServicioId: string | null;
  tipoServicioNombre: string | null;
  tecnicoId: string | null;
  tecnicoNombre: string | null;
  prioridad: Prioridad;
  estado: EstadoOrden;
  descripcion: string | null;
  /** Indicaciones del supervisor para el técnico. */
  observaciones: string | null;
  /** Fecha y hora en formato ISO 8601. */
  programadaPara: string;
}
export interface DatosOrden {
  clienteId: string;
  sitioId: string;
  tipoServicioId?: string | undefined;
  tecnicoId?: string | undefined;
  prioridad: Prioridad;
  descripcion?: string | undefined;
  observaciones?: string | undefined;
  /** Valor de un `<input type="datetime-local">` (hora local) o ISO. */
  programadaPara: string;
}

export interface FiltrosOrdenes {
  estado?: EstadoOrden | '' | undefined;
  tecnicoId?: string | undefined;
  prioridad?: Prioridad | '' | undefined;
  clienteId?: string | undefined;
  /** Fechas `YYYY-MM-DD` (día completo, hora local), ambas incluidas. */
  desde?: string | undefined;
  hasta?: string | undefined;
  /** Número de orden o texto (descripción, cliente, sitio, dirección). */
  texto?: string | undefined;
  /** Empieza en 1. */
  pagina: number;
  tamano?: number | undefined;
}
export const TAMANO_PAGINA = 25;

export interface PaginaOrdenes {
  ordenes: Orden[];
  /** Cuántas órdenes cumplen el filtro en total (no solo esta página). */
  total: number;
}

/** Un registro de la bitácora de la orden. */
export interface EventoOrden {
  id: string;
  tipo: 'orden_creada' | 'estado_cambiado' | 'tecnico_cambiado' | string;
  estadoAnterior: EstadoOrden | null;
  estadoNuevo: EstadoOrden | null;
  usuarioNombre: string | null;
  creadoEn: string;
  /** `panel`, `app` o `desconocido`. */
  origen: string;
  motivo: string | null;
  tecnicoAnterior: string | null;
  tecnicoNuevo: string | null;
  latitud: number | null;
  longitud: number | null;
  /** Metros entre la ubicación enviada y el sitio (solo al llegar y al terminar). */
  distanciaM: number | null;
  /** `true` si estaba a más de 200 m del sitio. */
  fueraDeRango: boolean | null;
  /** El técnico no envió ubicación al llegar o terminar. */
  sinUbicacion: boolean;
  /** Por qué no hubo ubicación: `denegada`, `no_disponible`… */
  ubicacion: string | null;
  /** Hora real del cambio, cuando el técnico lo hizo sin conexión y se envió después. */
  ocurrioEn: string | null;
}

export type ResultadoPaso = 'pendiente' | 'hecho' | 'no_aplica' | 'con_observacion';
export const NOMBRE_RESULTADO: Record<ResultadoPaso, string> = {
  pendiente: 'Pendiente',
  hecho: 'Hecho',
  no_aplica: 'No aplica',
  con_observacion: 'Con observación',
};
export interface PasoOrden {
  id: string;
  orden: number;
  descripcion: string;
  obligatorio: boolean;
  resultado: ResultadoPaso;
  observacion: string | null;
}
export interface MaterialOrden {
  id: string;
  nombre: string;
  cantidad: number;
  unidad: string | null;
}

export type EtiquetaFoto = 'antes' | 'durante' | 'despues';
export const NOMBRE_ETIQUETA: Record<EtiquetaFoto, string> = {
  antes: 'Antes',
  durante: 'Durante',
  despues: 'Después',
};
/** Una foto o la firma de una orden, con direcciones temporales para verla y descargarla. */
export interface EvidenciaOrden {
  id: string;
  tipo: 'foto' | 'firma';
  etiqueta: EtiquetaFoto | null;
  tomadaEn: string;
  firmante: string | null;
  usuarioNombre: string | null;
  latitud: number | null;
  longitud: number | null;
  /** Para mostrarla; caduca (una hora). */
  url: string;
  /** Para descargarla con su nombre; caduca igual. */
  urlDescarga: string;
}

/** Un problema que el técnico reportó en su orden (falta de acceso, repuesto, riesgo…). */
export interface IncidenteOrden {
  id: string;
  motivo: string;
  creadoPorNombre: string | null;
  creadoEn: string;
  resueltoEn: string | null;
  resueltoPorNombre: string | null;
}

/** Un comentario escrito dentro de la orden (técnico o coordinación). */
export interface ComentarioOrden {
  id: string;
  autorNombre: string | null;
  texto: string;
  creadoEn: string;
}

/** Un sitio con órdenes ese día, para dibujarlo en el mapa. */
export interface PuntoOrden {
  id: string;
  numero: number;
  estado: EstadoOrden;
  cliente: string;
  sitio: string;
  latitud: number;
  longitud: number;
  tecnico: string | null;
}
/** La última ubicación que mandó un técnico ese día (al llegar o al terminar una orden). */
export interface PuntoTecnico {
  id: string;
  nombre: string;
  latitud: number;
  longitud: number;
  cuando: string;
  ordenNumero: number;
}
export interface MapaDia {
  ordenes: PuntoOrden[];
  /** Órdenes del día cuyo sitio no tiene coordenadas, que por eso no salen en el mapa. */
  sinCoordenadas: number;
  tecnicos: PuntoTecnico[];
}

export type TipoAviso =
  | 'orden_asignada'
  | 'orden_reasignada'
  | 'orden_cancelada'
  | 'orden_completada'
  | 'incidente'
  | 'comentario';
/** Un aviso para quien inició sesión (orden completada, incidente…). */
export interface AvisoUsuario {
  id: string;
  tipo: TipoAviso;
  ordenId: string | null;
  /** Número de la orden, para el enlace; se saca del título. */
  titulo: string;
  cuerpo: string;
  creadaEn: string;
  leida: boolean;
}

export interface RangoTablero {
  /** AAAA-MM-DD, inclusive. */
  desde: string;
  hasta: string;
}
export interface IndicadorTecnico {
  tecnicoId: string;
  nombre: string;
  total: number;
  completadas: number;
}
/** Indicadores de las órdenes programadas en un rango de fechas. */
export interface Tablero {
  total: number;
  porEstado: Partial<Record<EstadoOrden, number>>;
  completadas: number;
  /** Completadas el día programado o antes. */
  aTiempo: number;
  /** De que se pone en ejecución a que se completa; `null` si no hay completadas. */
  minutosPromedio: number | null;
  porTecnico: IndicadorTecnico[];
}

export interface DetalleOrden extends Orden {
  sitioDireccion: string;
  eventos: EventoOrden[];
  notasTecnico: string | null;
  motivoSinFirma: string | null;
  pasos: PasoOrden[];
  materiales: MaterialOrden[];
  evidencias: EvidenciaOrden[];
  incidentes: IncidenteOrden[];
  comentarios: ComentarioOrden[];
}

export interface Usuario {
  id: string;
  nombreCompleto: string;
  correo: string | null;
  rol: Rol;
  activo: boolean;
}
export interface DatosUsuario {
  nombreCompleto: string;
  correo: string;
  rol: Rol;
}
export interface UsuarioCreado {
  usuario: Usuario;
  /** Se muestra una sola vez al administrador; no se guarda en ningún lado. */
  claveTemporal: string;
}

export type CodigoErrorDatos = 'validacion' | 'permiso' | 'duplicado' | 'red' | 'desconocido';

export class ErrorDatos extends Error {
  constructor(
    readonly codigo: CodigoErrorDatos,
    mensaje: string,
    readonly campos: Record<string, string> = {},
  ) {
    super(mensaje);
    this.name = 'ErrorDatos';
  }
}

/** Todo lo que el panel lee y escribe. Dos implementaciones: Supabase y demo en memoria. */
export interface RepositorioDatos {
  listarClientes(): Promise<Cliente[]>;
  crearCliente(datos: DatosCliente): Promise<Cliente>;
  actualizarCliente(id: string, datos: DatosCliente): Promise<Cliente>;

  listarSitios(): Promise<Sitio[]>;
  crearSitio(clienteId: string, datos: DatosSitio): Promise<Sitio>;
  actualizarSitio(id: string, datos: DatosSitio): Promise<Sitio>;

  listarTiposServicio(): Promise<TipoServicio[]>;
  crearTipoServicio(datos: DatosTipoServicio): Promise<TipoServicio>;

  buscarOrdenes(filtros: FiltrosOrdenes): Promise<PaginaOrdenes>;
  obtenerOrden(id: string): Promise<DetalleOrden>;
  crearOrden(datos: DatosOrden): Promise<Orden>;
  /** `null` deja la orden sin técnico (vuelve a «pendiente»). */
  asignarOrden(id: string, tecnicoId: string | null): Promise<void>;
  cancelarOrden(id: string, motivo: string): Promise<void>;
  /** Marca un incidente como atendido. */
  resolverIncidente(id: string): Promise<void>;

  /** Los avisos de quien inició sesión, los más nuevos primero. */
  listarAvisos(): Promise<AvisoUsuario[]>;
  /** Sin `ids` marca todos como leídos. */
  marcarAvisosLeidos(ids?: string[]): Promise<void>;

  tablero(rango: RangoTablero): Promise<Tablero>;

  /** Escribe un comentario en la orden; el autor y la hora los pone el servidor. */
  agregarComentario(ordenId: string, texto: string): Promise<void>;
  /** `dia` en formato AAAA-MM-DD (hora de Lima). */
  mapaDelDia(dia: string): Promise<MapaDia>;

  listarUsuarios(): Promise<Usuario[]>;
  crearUsuario(datos: DatosUsuario): Promise<UsuarioCreado>;
  cambiarActivoUsuario(id: string, activo: boolean): Promise<Usuario>;
}
