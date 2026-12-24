import { useState } from 'react';
import {
  NOMBRE_ESTADO,
  NOMBRE_PRIORIDAD,
  type EstadoOrden,
  type Prioridad,
  type RepositorioDatos,
} from '@ruta/core';
import { Button, StatusTag, type TonoTag } from '@ruta/ui';
import { useCarga } from '../carga';
import { Encabezado, Estado, formatearFecha, Selector, Vacio } from '../componentes';

const TONO_PRIORIDAD: Record<Prioridad, TonoTag> = {
  baja: 'neutro',
  normal: 'neutro',
  alta: 'primario',
  urgente: 'peligro',
};
const TONO_ESTADO: Record<EstadoOrden, TonoTag> = {
  pendiente: 'neutro',
  asignada: 'primario',
  en_camino: 'primario',
  en_ejecucion: 'primario',
  completada: 'exito',
  cancelada: 'neutro',
};

export function Ordenes({ repo }: { repo: RepositorioDatos }) {
  const ordenes = useCarga(() => repo.listarOrdenes(), [repo]);
  const [estado, setEstado] = useState('');

  return (
    <section className="rt-pagina">
      <Encabezado titulo="Órdenes de trabajo">
        <Button onClick={() => (window.location.hash = '#/ordenes/nueva')}>Nueva orden</Button>
      </Encabezado>
      <Estado carga={ordenes}>
        {(lista) => {
          const visibles = estado ? lista.filter((o) => o.estado === estado) : lista;
          return lista.length === 0 ? (
            <Vacio titulo="Todavía no hay órdenes">Crea la primera y asígnala a un técnico.</Vacio>
          ) : (
            <>
              <div className="rt-filtros">
                <Selector
                  etiqueta="Filtrar por estado"
                  value={estado}
                  onChange={(e) => setEstado(e.target.value)}
                >
                  <option value="">Todos</option>
                  {(Object.keys(NOMBRE_ESTADO) as EstadoOrden[]).map((k) => (
                    <option key={k} value={k}>
                      {NOMBRE_ESTADO[k]}
                    </option>
                  ))}
                </Selector>
              </div>
              {visibles.length === 0 ? (
                <Vacio titulo="No hay órdenes con ese estado" />
              ) : (
                <ul className="rt-lista">
                  {visibles.map((o) => (
                    <li key={o.id} className="rt-fila">
                      <div className="rt-fila__texto">
                        <span className="rt-fila__titulo">
                          #{o.numero} · {o.clienteNombre}
                        </span>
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
                        <StatusTag tono={TONO_ESTADO[o.estado]}>
                          {NOMBRE_ESTADO[o.estado]}
                        </StatusTag>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </>
          );
        }}
      </Estado>
    </section>
  );
}
