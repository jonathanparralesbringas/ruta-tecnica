import { useMemo, useState, type FormEvent } from 'react';
import {
  NOMBRE_ESTADO,
  NOMBRE_PRIORIDAD,
  PRIORIDADES,
  TAMANO_PAGINA,
  type EstadoOrden,
  type Prioridad,
  type RepositorioDatos,
} from '@ruta/core';
import { Button, Field, StatusTag, type TonoTag } from '@ruta/ui';
import { mensajeDe, useCarga } from '../carga';
import { descargar, generarExcel, nombreArchivoExcel, traerTodas } from '../exportar';
import { Encabezado, Estado, formatearFecha, Selector, Vacio } from '../componentes';

export const TONO_PRIORIDAD: Record<Prioridad, TonoTag> = {
  baja: 'neutro',
  normal: 'neutro',
  alta: 'primario',
  urgente: 'peligro',
};
export const TONO_ESTADO: Record<EstadoOrden, TonoTag> = {
  pendiente: 'neutro',
  asignada: 'primario',
  en_camino: 'primario',
  en_ejecucion: 'primario',
  completada: 'exito',
  cancelada: 'neutro',
};

interface Filtros {
  estado: string;
  tecnicoId: string;
  prioridad: string;
  clienteId: string;
  desde: string;
  hasta: string;
  texto: string;
}
const VACIOS: Filtros = {
  estado: '',
  tecnicoId: '',
  prioridad: '',
  clienteId: '',
  desde: '',
  hasta: '',
  texto: '',
};

/** Baja a Excel las órdenes que cumplen los filtros activos (no solo la página que se ve). */
function BotonExcel({ filtros, repo }: { filtros: Filtros; repo: RepositorioDatos }) {
  const [trabajando, setTrabajando] = useState(false);
  const [mensaje, setMensaje] = useState<string | null>(null);
  async function exportar() {
    setTrabajando(true);
    setMensaje(null);
    try {
      const { ordenes, total } = await traerTodas(repo, {
        estado: filtros.estado as EstadoOrden | '',
        tecnicoId: filtros.tecnicoId,
        prioridad: filtros.prioridad as Prioridad | '',
        clienteId: filtros.clienteId,
        desde: filtros.desde,
        hasta: filtros.hasta,
        texto: filtros.texto,
      });
      if (ordenes.length === 0) {
        setMensaje('No hay órdenes para exportar con estos filtros.');
        return;
      }
      descargar(await generarExcel(ordenes), nombreArchivoExcel());
      if (total > ordenes.length)
        setMensaje(
          `Se exportaron las primeras ${ordenes.length} de ${total}. Afina los filtros para el resto.`,
        );
    } catch (e) {
      setMensaje(mensajeDe(e));
    } finally {
      setTrabajando(false);
    }
  }
  return (
    <>
      <Button variante="secundario" cargando={trabajando} onClick={() => void exportar()}>
        Exportar a Excel
      </Button>
      {mensaje ? <span role="status">{mensaje}</span> : null}
    </>
  );
}

export function Ordenes({ repo }: { repo: RepositorioDatos }) {
  const [filtros, setFiltros] = useState<Filtros>(VACIOS);
  const [texto, setTexto] = useState(''); // se aplica al buscar, no en cada tecla
  const [pagina, setPagina] = useState(1);

  const apoyo = useCarga(async () => {
    const [clientes, usuarios] = await Promise.all([repo.listarClientes(), repo.listarUsuarios()]);
    return { clientes, tecnicos: usuarios.filter((u) => u.rol === 'tecnico') };
  }, [repo]);

  const resultado = useCarga(
    () =>
      repo.buscarOrdenes({
        pagina,
        estado: filtros.estado as EstadoOrden | '',
        tecnicoId: filtros.tecnicoId,
        prioridad: filtros.prioridad as Prioridad | '',
        clienteId: filtros.clienteId,
        desde: filtros.desde,
        hasta: filtros.hasta,
        texto: filtros.texto,
      }),
    [repo, filtros, pagina],
  );

  const cambia = (k: keyof Filtros) => (e: { target: { value: string } }) => {
    setPagina(1);
    setFiltros((f) => ({ ...f, [k]: e.target.value }));
  };
  const buscar = (e: FormEvent) => {
    e.preventDefault();
    setPagina(1);
    setFiltros((f) => ({ ...f, texto }));
  };
  const hayFiltros = useMemo(() => Object.values(filtros).some(Boolean), [filtros]);

  return (
    <section className="rt-pagina">
      <Encabezado titulo="Órdenes de trabajo">
        <BotonExcel filtros={filtros} repo={repo} />
        <Button onClick={() => (window.location.hash = '#/ordenes/nueva')}>Nueva orden</Button>
      </Encabezado>

      <form className="rt-filtros" onSubmit={buscar} role="search" aria-label="Buscar órdenes">
        <Field
          etiqueta="Buscar"
          type="search"
          placeholder="N.º de orden, cliente, sitio…"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
        />
        <Button type="submit" variante="secundario">
          Buscar
        </Button>
      </form>
      <div className="rt-filtros">
        <Selector etiqueta="Estado" value={filtros.estado} onChange={cambia('estado')}>
          <option value="">Todos</option>
          {(Object.keys(NOMBRE_ESTADO) as EstadoOrden[]).map((k) => (
            <option key={k} value={k}>
              {NOMBRE_ESTADO[k]}
            </option>
          ))}
        </Selector>
        <Selector etiqueta="Técnico" value={filtros.tecnicoId} onChange={cambia('tecnicoId')}>
          <option value="">Todos</option>
          {apoyo.datos?.tecnicos.map((t) => (
            <option key={t.id} value={t.id}>
              {t.nombreCompleto}
            </option>
          ))}
        </Selector>
        <Selector etiqueta="Prioridad" value={filtros.prioridad} onChange={cambia('prioridad')}>
          <option value="">Todas</option>
          {PRIORIDADES.map((p) => (
            <option key={p} value={p}>
              {NOMBRE_PRIORIDAD[p]}
            </option>
          ))}
        </Selector>
        <Selector etiqueta="Cliente" value={filtros.clienteId} onChange={cambia('clienteId')}>
          <option value="">Todos</option>
          {apoyo.datos?.clientes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nombre}
            </option>
          ))}
        </Selector>
        <Field etiqueta="Desde" type="date" value={filtros.desde} onChange={cambia('desde')} />
        <Field etiqueta="Hasta" type="date" value={filtros.hasta} onChange={cambia('hasta')} />
        {hayFiltros ? (
          <Button
            variante="suave"
            onClick={() => {
              setFiltros(VACIOS);
              setTexto('');
              setPagina(1);
            }}
          >
            Limpiar filtros
          </Button>
        ) : null}
      </div>

      <Estado carga={resultado}>
        {({ ordenes, total }) => {
          const paginas = Math.max(1, Math.ceil(total / TAMANO_PAGINA));
          if (ordenes.length === 0) {
            return hayFiltros ? (
              <Vacio titulo="Ninguna orden coincide con estos filtros">
                Prueba con menos filtros o con otra búsqueda.
              </Vacio>
            ) : (
              <Vacio titulo="Todavía no hay órdenes">
                Crea la primera y asígnala a un técnico.
              </Vacio>
            );
          }
          return (
            <>
              <p className="rt-fila__detalle" role="status">
                {total} {total === 1 ? 'orden' : 'órdenes'}
              </p>
              <ul className="rt-lista">
                {ordenes.map((o) => (
                  <li key={o.id} className="rt-fila">
                    <div className="rt-fila__texto">
                      <a className="rt-fila__titulo" href={`#/ordenes/${encodeURIComponent(o.id)}`}>
                        #{o.numero} · {o.clienteNombre}
                      </a>
                      <span className="rt-fila__detalle">
                        {o.sitioNombre}
                        {o.tipoServicioNombre ? ` · ${o.tipoServicioNombre}` : ''}
                      </span>
                      <span className="rt-fila__detalle">
                        {formatearFecha(o.programadaPara)} ·{' '}
                        {o.tecnicoNombre ?? 'Sin técnico asignado'}
                      </span>
                    </div>
                    <div className="rt-etiquetas">
                      <StatusTag tono={TONO_PRIORIDAD[o.prioridad]}>
                        {NOMBRE_PRIORIDAD[o.prioridad]}
                      </StatusTag>
                      <StatusTag tono={TONO_ESTADO[o.estado]}>{NOMBRE_ESTADO[o.estado]}</StatusTag>
                    </div>
                  </li>
                ))}
              </ul>
              {paginas > 1 ? (
                <nav className="rt-paginacion" aria-label="Páginas">
                  <Button
                    variante="secundario"
                    disabled={pagina <= 1}
                    onClick={() => setPagina((p) => p - 1)}
                  >
                    Anterior
                  </Button>
                  <span>
                    Página {pagina} de {paginas}
                  </span>
                  <Button
                    variante="secundario"
                    disabled={pagina >= paginas}
                    onClick={() => setPagina((p) => p + 1)}
                  >
                    Siguiente
                  </Button>
                </nav>
              ) : null}
            </>
          );
        }}
      </Estado>
    </section>
  );
}
