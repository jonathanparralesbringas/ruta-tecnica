import { USUARIOS_DEMO } from '../auth-demo';
import { transicionPermitida } from './estados';
import type { Sesion } from '../tipos';
import {
  ErrorDatos,
  TAMANO_PAGINA,
  type Cliente,
  type DatosCliente,
  type DatosOrden,
  type DatosSitio,
  type DatosTipoServicio,
  type DatosUsuario,
  type AvisoUsuario,
  type ComentarioOrden,
  type PuntoTecnico,
  type DetalleOrden,
  type IncidenteOrden,
  type EstadoOrden,
  type EventoOrden,
  type EvidenciaOrden,
  type FiltrosOrdenes,
  type MaterialOrden,
  type Orden,
  type PaginaOrdenes,
  type PasoOrden,
  type RepositorioDatos,
  type Sitio,
  type Tablero,
  type TipoServicio,
  type Usuario,
} from './tipos';
import {
  generarClaveTemporal,
  numeroOpcional,
  validarCliente,
  validarOrden,
  validarSitio,
  validarTipoServicio,
  validarUsuario,
  type Errores,
} from './validacion';

const vacioANull = (v: string | undefined) => (v?.trim() ? v.trim() : null);

function exigir(errores: Errores) {
  const campos = Object.keys(errores);
  if (campos.length > 0) {
    throw new ErrorDatos('validacion', errores[campos[0]!]!, errores);
  }
}

/**
 * Repositorio en memoria con datos ficticios: permite usar y probar el panel sin servidor.
 * Aplica las mismas reglas que la base de datos (quién puede qué, atomicidad, checklist copiado).
 */
export function crearRepositorioDemo(sesion: Sesion): RepositorioDatos {
  let n = 0;
  const nuevoId = () => `demo-${++n}`;
  const rol = sesion.perfil.rol;
  const soloAdmin = () => {
    if (rol !== 'admin') throw new ErrorDatos('permiso', 'Solo un administrador puede hacer esto.');
  };

  const clientes: Cliente[] = [
    {
      id: 'c1',
      nombre: 'Edificio Torre Centro',
      documento: '20512345671',
      correo: 'admin@torrecentro.pe',
      telefono: '014445566',
    },
    {
      id: 'c2',
      nombre: 'Clínica San Felipe',
      documento: '20498765432',
      correo: null,
      telefono: '012223344',
    },
    {
      id: 'c3',
      nombre: 'Colegio Los Pinos',
      documento: null,
      correo: 'direccion@lospinos.pe',
      telefono: null,
    },
  ];
  const sitios: Sitio[] = [
    {
      id: 's1',
      clienteId: 'c1',
      nombre: 'Sede principal',
      direccion: 'Av. Arequipa 1234, Lince',
      referencia: 'Frente al parque',
      latitud: -12.0868,
      longitud: -77.0346,
      contactoNombre: 'Rosa Vidal',
      contactoTelefono: '987654321',
    },
    {
      id: 's2',
      clienteId: 'c2',
      nombre: 'Sede Jesús María',
      direccion: 'Av. Salaverry 2020, Jesús María',
      referencia: null,
      latitud: -12.0889,
      longitud: -77.0518,
      contactoNombre: null,
      contactoTelefono: null,
    },
    {
      id: 's3',
      clienteId: 'c3',
      nombre: 'Local principal',
      direccion: 'Jr. Los Pinos 450, San Miguel',
      referencia: 'Puerta azul',
      latitud: null,
      longitud: null,
      contactoNombre: 'Pedro Lara',
      contactoTelefono: '999111222',
    },
  ];
  const tipos: TipoServicio[] = [
    {
      id: 't1',
      nombre: 'Mantenimiento de aire acondicionado',
      descripcion: 'Revisión preventiva de equipos split.',
      duracionEstimadaMin: 90,
      activo: true,
      pasos: [
        { orden: 1, descripcion: 'Apagar y desconectar el equipo', obligatorio: true },
        { orden: 2, descripcion: 'Limpiar filtros y evaporador', obligatorio: true },
        { orden: 3, descripcion: 'Medir presión del gas', obligatorio: true },
        { orden: 4, descripcion: 'Probar el equipo y anotar la temperatura', obligatorio: false },
      ],
    },
    {
      id: 't2',
      nombre: 'Instalación de punto de red',
      descripcion: null,
      duracionEstimadaMin: 60,
      activo: true,
      pasos: [
        { orden: 1, descripcion: 'Tender el cable', obligatorio: true },
        { orden: 2, descripcion: 'Conectorizar y etiquetar', obligatorio: true },
        { orden: 3, descripcion: 'Certificar el punto', obligatorio: true },
      ],
    },
  ];
  const usuarios: Usuario[] = USUARIOS_DEMO.map((u) => ({
    id: u.userId,
    nombreCompleto: u.perfil.nombreCompleto,
    correo: u.email,
    rol: u.perfil.rol,
    activo: true,
  }));
  const hoy = new Date();
  hoy.setHours(9, 0, 0, 0);
  const ordenes: Orden[] = [
    {
      id: 'o1',
      numero: 1,
      clienteId: 'c1',
      clienteNombre: clientes[0]!.nombre,
      sitioId: 's1',
      sitioNombre: 'Sede principal',
      tipoServicioId: 't1',
      tipoServicioNombre: tipos[0]!.nombre,
      tecnicoId: USUARIOS_DEMO[0]!.userId,
      tecnicoNombre: 'Carlos Mendoza',
      prioridad: 'normal',
      estado: 'asignada',
      descripcion: 'Equipo del piso 3 no enfría.',
      observaciones: 'Pedir el acceso en recepción.',
      programadaPara: hoy.toISOString(),
    },
    {
      id: 'o2',
      numero: 2,
      clienteId: 'c2',
      clienteNombre: clientes[1]!.nombre,
      sitioId: 's2',
      sitioNombre: 'Sede Jesús María',
      tipoServicioId: 't2',
      tipoServicioNombre: tipos[1]!.nombre,
      tecnicoId: null,
      tecnicoNombre: null,
      prioridad: 'alta',
      estado: 'pendiente',
      descripcion: null,
      observaciones: null,
      programadaPara: new Date(hoy.getTime() + 86400000).toISOString(),
    },
    {
      id: 'o3',
      numero: 3,
      clienteId: 'c1',
      clienteNombre: clientes[0]!.nombre,
      sitioId: 's1',
      sitioNombre: 'Sede principal',
      tipoServicioId: 't1',
      tipoServicioNombre: tipos[0]!.nombre,
      tecnicoId: USUARIOS_DEMO[0]!.userId,
      tecnicoNombre: 'Carlos Mendoza',
      prioridad: 'baja',
      estado: 'completada',
      descripcion: 'Mantenimiento trimestral del aire acondicionado.',
      observaciones: null,
      programadaPara: new Date(hoy.getTime() - 86400000).toISOString(),
    },
  ];
  let numeroOrden = 3;
  // Datos de cierre de la orden completada de ejemplo: lo que dejó el técnico en campo.
  const svg = (dibujo: string) =>
    `data:image/svg+xml;utf8,${encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480" viewBox="0 0 640 480">${dibujo}</svg>`,
    )}`;
  /** Dibujo de un equipo split: con el filtro sucio (antes) o limpio y encendido (después). */
  const equipo = (limpio: boolean) => {
    const rejas = Array.from(
      { length: 20 },
      (_, i) => `<path d="M${120 + i * 21} 156v88" stroke="${limpio ? '#c4d4dc' : '#5c4e3e'}"/>`,
    ).join('');
    return svg(
      `<rect width="640" height="480" fill="${limpio ? '#e2dcd0' : '#d4cbbc'}"/><rect y="385" width="640" height="95" fill="#beb2a0"/>` +
        `<rect x="85" y="125" width="470" height="180" rx="18" fill="#faf9f6" stroke="#96918a" stroke-width="3"/>` +
        `<rect x="110" y="150" width="420" height="100" rx="7" fill="${limpio ? '#e4eef2' : '#78684f'}"/><g stroke-width="3">${rejas}</g>` +
        `<rect x="120" y="270" width="310" height="17" rx="6" fill="#6e6c68"/>` +
        (limpio
          ? `<rect x="450" y="264" width="72" height="30" rx="5" fill="#232d28"/><text x="486" y="286" font-size="21" text-anchor="middle" fill="#78f0a0" font-family="sans-serif">18°</text>`
          : ''),
    );
  };
  const FOTO_ANTES = equipo(false);
  const FOTO_DESPUES = equipo(true);
  const FIRMA = svg(
    `<rect width="640" height="480" fill="#fff"/><path d="M90 270c40-150 90-170 70-60s-50 130 10 60 60-90 50-20 40 40 60-10 20 60 50 10 30 60 60 10 40 40 150-20M120 350q200-30 400-20" fill="none" stroke="#24211e" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>`,
  );
  const ayer = (h: number, m = 0) => {
    const d = new Date(hoy.getTime() - 86400000);
    d.setHours(h, m, 0, 0);
    return d.toISOString();
  };
  const evidenciaDemo = (
    id: string,
    tipo: 'foto' | 'firma',
    etiqueta: EvidenciaOrden['etiqueta'],
    hora: string,
    url: string,
    firmante: string | null = null,
  ): EvidenciaOrden => ({
    id,
    tipo,
    etiqueta,
    tomadaEn: hora,
    firmante,
    usuarioNombre: 'Carlos Mendoza',
    latitud: -12.0464,
    longitud: -77.0428,
    url,
    urlDescarga: url,
  });
  const cierres: Record<
    string,
    {
      notasTecnico: string | null;
      motivoSinFirma: string | null;
      pasos: PasoOrden[];
      materiales: MaterialOrden[];
      evidencias: EvidenciaOrden[];
    }
  > = {
    o3: {
      notasTecnico: 'Se cambió el filtro y se limpió la unidad. Funciona con normalidad.',
      motivoSinFirma: null,
      pasos: [
        {
          id: 'p1',
          orden: 1,
          descripcion: 'Revisar el equipo y tomar lecturas',
          obligatorio: true,
          resultado: 'hecho',
          observacion: null,
        },
        {
          id: 'p2',
          orden: 2,
          descripcion: 'Cambiar el filtro',
          obligatorio: true,
          resultado: 'con_observacion',
          observacion: 'El filtro estaba muy sucio.',
        },
        {
          id: 'p3',
          orden: 3,
          descripcion: 'Probar el equipo y anotar la temperatura',
          obligatorio: false,
          resultado: 'no_aplica',
          observacion: null,
        },
      ],
      materiales: [{ id: 'm1', nombre: 'Filtro de aire', cantidad: 2, unidad: 'u' }],
      evidencias: [
        evidenciaDemo('f1', 'foto', 'antes', ayer(9, 10), FOTO_ANTES),
        evidenciaDemo('f2', 'foto', 'despues', ayer(10, 40), FOTO_DESPUES),
        evidenciaDemo('f3', 'firma', null, ayer(10, 50), FIRMA, 'Rosa Medina'),
      ],
    },
  };
  const eventos = new Map<string, EventoOrden[]>();
  const registrar = (
    ordenId: string,
    e: Partial<EventoOrden> & Pick<EventoOrden, 'tipo'>,
  ): void => {
    const lista = eventos.get(ordenId) ?? [];
    lista.push({
      id: nuevoId(),
      estadoAnterior: null,
      estadoNuevo: null,
      usuarioNombre: sesion.perfil.nombreCompleto,
      creadoEn: new Date().toISOString(),
      origen: 'panel',
      motivo: null,
      tecnicoAnterior: null,
      tecnicoNuevo: null,
      latitud: null,
      longitud: null,
      distanciaM: null,
      fueraDeRango: null,
      sinUbicacion: false,
      ubicacion: null,
      ocurrioEn: null,
      ...e,
    });
    eventos.set(ordenId, lista);
  };
  for (const o of ordenes) {
    registrar(o.id, {
      tipo: 'orden_creada',
      estadoNuevo: o.estado,
      usuarioNombre: 'Lucía Paredes',
      ...(o.id === 'o3' ? { creadoEn: ayer(8) } : {}),
    });
  }
  const tecnicoDemo = USUARIOS_DEMO[0]!.perfil.nombreCompleto;
  const delTecnico = { usuarioNombre: tecnicoDemo, origen: 'app', tipo: 'estado_cambiado' };
  registrar('o3', {
    ...delTecnico,
    estadoAnterior: 'asignada',
    estadoNuevo: 'en_camino',
    creadoEn: ayer(8, 40),
  });
  registrar('o3', {
    ...delTecnico,
    estadoAnterior: 'en_camino',
    estadoNuevo: 'en_ejecucion',
    creadoEn: ayer(9, 5),
    latitud: -12.0464,
    longitud: -77.0428,
    distanciaM: 35,
    fueraDeRango: false,
  });
  registrar('o3', {
    ...delTecnico,
    estadoAnterior: 'en_ejecucion',
    estadoNuevo: 'completada',
    creadoEn: ayer(10, 55),
    latitud: -12.0494,
    longitud: -77.0428,
    distanciaM: 330,
    fueraDeRango: true,
  });
  const comentarios: (ComentarioOrden & { ordenId: string })[] = [
    {
      id: 'k1',
      ordenId: 'o3',
      autorNombre: 'Lucía Paredes',
      texto: 'Recuerda pedir la firma al administrador, no al portero.',
      creadoEn: ayer(8, 30),
    },
    {
      id: 'k2',
      ordenId: 'o3',
      autorNombre: tecnicoDemo,
      texto: 'Entendido. El administrador firmó al terminar.',
      creadoEn: ayer(10, 50),
    },
  ];
  const incidentes: (IncidenteOrden & { ordenId: string })[] = [
    {
      id: 'i1',
      ordenId: 'o3',
      motivo: 'El tablero estaba bajo llave; esperé 40 minutos a que lo abrieran.',
      creadoPorNombre: tecnicoDemo,
      creadoEn: ayer(9, 30),
      resueltoEn: ayer(11, 0),
      resueltoPorNombre: 'Lucía Paredes',
    },
  ];
  const avisos: AvisoUsuario[] = [
    {
      id: 'a1',
      tipo: 'orden_completada',
      ordenId: 'o3',
      titulo: 'Orden #3 completada',
      cuerpo: `${tecnicoDemo} completó la orden #3.`,
      creadaEn: ayer(10, 55),
      leida: false,
    },
    {
      id: 'a2',
      tipo: 'incidente',
      ordenId: 'o3',
      titulo: 'Incidente en la orden #3',
      cuerpo: `${tecnicoDemo}: El tablero estaba bajo llave; esperé 40 minutos a que lo abrieran.`,
      creadaEn: ayer(9, 30),
      leida: true,
    },
  ];
  const cambiarEstado = (o: Orden, nuevo: EstadoOrden, motivo: string | null = null) => {
    if (!transicionPermitida(o.estado, nuevo, rol)) {
      throw new ErrorDatos('validacion', `No se puede pasar una orden de ${o.estado} a ${nuevo}`);
    }
    registrar(o.id, {
      tipo: 'estado_cambiado',
      estadoAnterior: o.estado,
      estadoNuevo: nuevo,
      motivo,
    });
    o.estado = nuevo;
  };
  const exigirCoordinacion = () => {
    if (rol === 'tecnico') {
      throw new ErrorDatos('permiso', 'Solo un supervisor o administrador puede hacer esto.');
    }
  };
  const buscar = (id: string) => {
    const o = ordenes.find((x) => x.id === id);
    if (!o) throw new ErrorDatos('validacion', 'No se encontró la orden');
    return o;
  };

  const clienteDe = (d: DatosCliente) => ({
    nombre: d.nombre.trim(),
    documento: vacioANull(d.documento),
    correo: vacioANull(d.correo),
    telefono: vacioANull(d.telefono),
  });
  const sitioDe = (d: DatosSitio) => ({
    nombre: d.nombre.trim(),
    direccion: d.direccion.trim(),
    referencia: vacioANull(d.referencia),
    latitud: numeroOpcional(d.latitud),
    longitud: numeroOpcional(d.longitud),
    contactoNombre: vacioANull(d.contactoNombre),
    contactoTelefono: vacioANull(d.contactoTelefono),
  });

  return {
    async listarClientes() {
      return [...clientes].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
    },
    async crearCliente(d) {
      exigir(validarCliente(d));
      const c: Cliente = { id: nuevoId(), ...clienteDe(d) };
      clientes.push(c);
      return c;
    },
    async actualizarCliente(id, d) {
      exigir(validarCliente(d));
      const i = clientes.findIndex((c) => c.id === id);
      if (i < 0) throw new ErrorDatos('desconocido', 'No se encontró el cliente.');
      clientes[i] = { id, ...clienteDe(d) };
      return clientes[i]!;
    },

    async listarSitios() {
      return [...sitios];
    },
    async crearSitio(clienteId, d) {
      exigir(validarSitio(d));
      if (!clientes.some((c) => c.id === clienteId))
        throw new ErrorDatos('desconocido', 'No se encontró el cliente.');
      const s: Sitio = { id: nuevoId(), clienteId, ...sitioDe(d) };
      sitios.push(s);
      return s;
    },
    async actualizarSitio(id, d) {
      exigir(validarSitio(d));
      const i = sitios.findIndex((s) => s.id === id);
      if (i < 0) throw new ErrorDatos('desconocido', 'No se encontró el sitio.');
      sitios[i] = { id, clienteId: sitios[i]!.clienteId, ...sitioDe(d) };
      return sitios[i]!;
    },

    async listarTiposServicio() {
      return [...tipos];
    },
    async crearTipoServicio(d: DatosTipoServicio) {
      soloAdmin();
      exigir(validarTipoServicio(d));
      const t: TipoServicio = {
        id: nuevoId(),
        nombre: d.nombre.trim(),
        descripcion: vacioANull(d.descripcion),
        duracionEstimadaMin: numeroOpcional(d.duracionEstimadaMin),
        activo: true,
        pasos: d.pasos.map((p, i) => ({
          orden: i + 1,
          descripcion: p.descripcion.trim(),
          obligatorio: p.obligatorio,
        })),
      };
      tipos.push(t);
      return t;
    },

    async buscarOrdenes(f: FiltrosOrdenes): Promise<PaginaOrdenes> {
      const texto = f.texto?.trim().toLowerCase() ?? '';
      const dia = (d: string) => new Date(`${d}T00:00:00`);
      const desde = f.desde ? dia(f.desde).getTime() : null;
      const hasta = f.hasta ? dia(f.hasta).getTime() + 86400000 : null;
      const direccion = (o: Orden) => sitios.find((s) => s.id === o.sitioId)?.direccion ?? '';
      const todas = ordenes
        .filter(
          (o) =>
            (!f.estado || o.estado === f.estado) &&
            (!f.tecnicoId || o.tecnicoId === f.tecnicoId) &&
            (!f.prioridad || o.prioridad === f.prioridad) &&
            (!f.clienteId || o.clienteId === f.clienteId) &&
            (desde === null || new Date(o.programadaPara).getTime() >= desde) &&
            (hasta === null || new Date(o.programadaPara).getTime() < hasta) &&
            (texto === '' ||
              String(o.numero) === texto ||
              [o.descripcion, o.clienteNombre, o.sitioNombre, direccion(o)].some((t) =>
                t?.toLowerCase().includes(texto),
              )),
        )
        .sort((a, b) => b.numero - a.numero);
      const tamano = Math.min(Math.max(f.tamano ?? TAMANO_PAGINA, 1), 100);
      const inicio = (Math.max(f.pagina, 1) - 1) * tamano;
      return {
        ordenes: todas.slice(inicio, inicio + tamano).map((o) => ({ ...o })),
        total: todas.length,
      };
    },
    async obtenerOrden(id): Promise<DetalleOrden> {
      const o = buscar(id);
      return {
        ...o,
        sitioDireccion: sitios.find((s) => s.id === o.sitioId)?.direccion ?? '',
        eventos: [...(eventos.get(id) ?? [])],
        notasTecnico: cierres[id]?.notasTecnico ?? null,
        motivoSinFirma: cierres[id]?.motivoSinFirma ?? null,
        pasos: cierres[id]?.pasos ?? [],
        materiales: cierres[id]?.materiales ?? [],
        evidencias: cierres[id]?.evidencias ?? [],
        comentarios: comentarios
          .filter((c) => c.ordenId === id)
          .map(({ ordenId: _o, ...c }) => ({ ...c })),
        incidentes: incidentes
          .filter((i) => i.ordenId === id)
          .map(({ ordenId: _o, ...i }) => ({ ...i })),
      };
    },
    async agregarComentario(ordenId, texto) {
      buscar(ordenId);
      const limpio = texto.trim();
      if (limpio.length === 0)
        throw new ErrorDatos('validacion', 'Escribe el comentario.', {
          texto: 'Escribe el comentario.',
        });
      if (limpio.length > 1000)
        throw new ErrorDatos('validacion', 'El comentario es muy largo (máximo 1000).', {
          texto: 'El comentario es muy largo (máximo 1000).',
        });
      comentarios.push({
        id: nuevoId(),
        ordenId,
        autorNombre: sesion.perfil.nombreCompleto,
        texto: limpio,
        creadoEn: new Date().toISOString(),
      });
    },
    async mapaDelDia(dia) {
      const diaLima = (iso: string) =>
        new Date(iso).toLocaleDateString('en-CA', { timeZone: 'America/Lima' });
      const delDia = ordenes.filter((o) => diaLima(o.programadaPara) === dia);
      const conPunto = delDia.flatMap((o) => {
        const s = sitios.find((x) => x.id === o.sitioId);
        return s && s.latitud !== null && s.longitud !== null
          ? [
              {
                id: o.id,
                numero: o.numero,
                estado: o.estado,
                cliente: o.clienteNombre,
                sitio: o.sitioNombre,
                latitud: s.latitud,
                longitud: s.longitud,
                tecnico: o.tecnicoNombre,
              },
            ]
          : [];
      });
      const ultimo = new Map<string, PuntoTecnico>();
      for (const o of ordenes) {
        for (const e of eventos.get(o.id) ?? []) {
          if (e.latitud === null || e.longitud === null || !o.tecnicoId) continue;
          if (diaLima(e.creadoEn) !== dia) continue;
          const previo = ultimo.get(o.tecnicoId);
          if (!previo || previo.cuando < e.creadoEn)
            ultimo.set(o.tecnicoId, {
              id: o.tecnicoId,
              nombre: o.tecnicoNombre ?? 'Técnico',
              latitud: e.latitud,
              longitud: e.longitud,
              cuando: e.creadoEn,
              ordenNumero: o.numero,
            });
        }
      }
      return {
        ordenes: conPunto,
        sinCoordenadas: delDia.length - conPunto.length,
        tecnicos: [...ultimo.values()],
      };
    },
    async resolverIncidente(id) {
      exigirCoordinacion();
      const i = incidentes.find((x) => x.id === id);
      if (!i) throw new ErrorDatos('desconocido', 'No se encontró el incidente.');
      i.resueltoEn = new Date().toISOString();
      i.resueltoPorNombre = sesion.perfil.nombreCompleto;
    },
    async listarAvisos() {
      if (rol === 'tecnico') return [];
      return [...avisos]
        .sort((a, b) => b.creadaEn.localeCompare(a.creadaEn))
        .map((a) => ({ ...a }));
    },
    async marcarAvisosLeidos(ids) {
      for (const a of avisos) if (!ids || ids.includes(a.id)) a.leida = true;
    },
    async tablero(rango) {
      if (rango.desde > rango.hasta)
        throw new ErrorDatos('validacion', 'El rango de fechas no es válido');
      const dia = (iso: string) =>
        new Date(iso).toLocaleDateString('en-CA', { timeZone: 'America/Lima' });
      const dentro = ordenes.filter(
        (o) => dia(o.programadaPara) >= rango.desde && dia(o.programadaPara) <= rango.hasta,
      );
      const cierre = (id: string) =>
        (eventos.get(id) ?? []).find(
          (e) => e.tipo === 'estado_cambiado' && e.estadoNuevo === 'completada',
        );
      const inicio = (id: string) =>
        (eventos.get(id) ?? []).find(
          (e) => e.tipo === 'estado_cambiado' && e.estadoNuevo === 'en_ejecucion',
        );
      const hechas = dentro.filter((o) => o.estado === 'completada');
      const duraciones = hechas.flatMap((o) => {
        const a = inicio(o.id);
        const b = cierre(o.id);
        return a && b ? [(Date.parse(b.creadoEn) - Date.parse(a.creadoEn)) / 60000] : [];
      });
      const porEstado: Tablero['porEstado'] = {};
      for (const o of dentro) porEstado[o.estado] = (porEstado[o.estado] ?? 0) + 1;
      const tecnicos = new Map<string, { nombre: string; total: number; completadas: number }>();
      for (const o of dentro) {
        if (!o.tecnicoId) continue;
        const t = tecnicos.get(o.tecnicoId) ?? {
          nombre: o.tecnicoNombre ?? 'Sin nombre',
          total: 0,
          completadas: 0,
        };
        t.total += 1;
        if (o.estado === 'completada') t.completadas += 1;
        tecnicos.set(o.tecnicoId, t);
      }
      return {
        total: dentro.length,
        porEstado,
        completadas: hechas.length,
        aTiempo: hechas.filter((o) => {
          const c = cierre(o.id);
          return c ? dia(c.creadoEn) <= dia(o.programadaPara) : false;
        }).length,
        minutosPromedio: duraciones.length
          ? Math.round((duraciones.reduce((a, b) => a + b, 0) / duraciones.length) * 10) / 10
          : null,
        porTecnico: [...tecnicos]
          .map(([tecnicoId, t]) => ({ tecnicoId, ...t }))
          .sort((a, b) => b.total - a.total || a.nombre.localeCompare(b.nombre, 'es')),
      };
    },
    async asignarOrden(id, tecnicoId) {
      exigirCoordinacion();
      const o = buscar(id);
      if (o.estado === 'completada' || o.estado === 'cancelada') {
        throw new ErrorDatos(
          'validacion',
          `No se puede cambiar el técnico de una orden ${o.estado}`,
        );
      }
      if (tecnicoId === o.tecnicoId) {
        throw new ErrorDatos('validacion', 'La orden ya tiene ese técnico');
      }
      const tecnico = tecnicoId
        ? usuarios.find((u) => u.id === tecnicoId && u.rol === 'tecnico' && u.activo)
        : undefined;
      if (tecnicoId && !tecnico) throw new ErrorDatos('validacion', 'Elige un técnico activo');
      registrar(o.id, {
        tipo: 'tecnico_cambiado',
        tecnicoAnterior: o.tecnicoNombre,
        tecnicoNuevo: tecnico?.nombreCompleto ?? null,
      });
      o.tecnicoId = tecnico?.id ?? null;
      o.tecnicoNombre = tecnico?.nombreCompleto ?? null;
      const nuevo: EstadoOrden = tecnico ? 'asignada' : 'pendiente';
      if (nuevo !== o.estado) cambiarEstado(o, nuevo);
    },
    async cancelarOrden(id, motivo) {
      exigirCoordinacion();
      const o = buscar(id);
      if (o.estado === 'completada' || o.estado === 'cancelada') {
        throw new ErrorDatos(
          'validacion',
          `No se puede cancelar una orden ${o.estado === 'completada' ? 'completada' : 'ya cancelada'}`,
        );
      }
      cambiarEstado(o, 'cancelada', vacioANull(motivo));
    },
    async crearOrden(d: DatosOrden) {
      if (rol === 'tecnico')
        throw new ErrorDatos('permiso', 'Solo un supervisor o administrador puede crear órdenes.');
      exigir(validarOrden(d));
      const cliente = clientes.find((c) => c.id === d.clienteId);
      const sitio = sitios.find((s) => s.id === d.sitioId && s.clienteId === d.clienteId);
      if (!cliente || !sitio)
        throw new ErrorDatos('validacion', 'El sitio no pertenece al cliente elegido.', {
          sitioId: 'El sitio no pertenece al cliente elegido.',
        });
      const tipo = d.tipoServicioId ? tipos.find((t) => t.id === d.tipoServicioId) : undefined;
      const tecnico = d.tecnicoId
        ? usuarios.find((u) => u.id === d.tecnicoId && u.rol === 'tecnico' && u.activo)
        : undefined;
      if (d.tecnicoId && !tecnico)
        throw new ErrorDatos('validacion', 'Elige un técnico activo.', {
          tecnicoId: 'Elige un técnico activo.',
        });
      const o: Orden = {
        id: nuevoId(),
        numero: ++numeroOrden,
        clienteId: cliente.id,
        clienteNombre: cliente.nombre,
        sitioId: sitio.id,
        sitioNombre: sitio.nombre,
        tipoServicioId: tipo?.id ?? null,
        tipoServicioNombre: tipo?.nombre ?? null,
        tecnicoId: tecnico?.id ?? null,
        tecnicoNombre: tecnico?.nombreCompleto ?? null,
        prioridad: d.prioridad,
        estado: tecnico ? 'asignada' : 'pendiente',
        descripcion: vacioANull(d.descripcion),
        observaciones: vacioANull(d.observaciones),
        programadaPara: new Date(d.programadaPara).toISOString(),
      };
      ordenes.push(o);
      registrar(o.id, { tipo: 'orden_creada', estadoNuevo: o.estado });
      return { ...o };
    },

    async listarUsuarios() {
      // igual que las políticas: supervisor y admin ven a las personas de su empresa
      if (rol === 'tecnico') throw new ErrorDatos('permiso', 'No tienes permiso para hacer esto.');
      return [...usuarios];
    },
    async crearUsuario(d: DatosUsuario) {
      soloAdmin();
      exigir(validarUsuario(d));
      const correo = d.correo.trim().toLowerCase();
      if (usuarios.some((u) => u.correo === correo)) {
        throw new ErrorDatos('duplicado', 'Ya existe un usuario con ese correo.', {
          correo: 'Ya existe un usuario con ese correo.',
        });
      }
      const u: Usuario = {
        id: nuevoId(),
        nombreCompleto: d.nombreCompleto.trim(),
        correo,
        rol: d.rol,
        activo: true,
      };
      usuarios.push(u);
      return { usuario: u, claveTemporal: generarClaveTemporal() };
    },
    async cambiarActivoUsuario(id, activo) {
      soloAdmin();
      const i = usuarios.findIndex((u) => u.id === id);
      if (i < 0) throw new ErrorDatos('desconocido', 'No se encontró el usuario.');
      if (id === sesion.userId && !activo)
        throw new ErrorDatos('validacion', 'No puedes desactivar tu propia cuenta.');
      usuarios[i] = { ...usuarios[i]!, activo };
      return usuarios[i]!;
    },
  };
}
