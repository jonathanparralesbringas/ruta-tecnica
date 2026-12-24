import { useState } from 'react';
import { NOMBRE_ESTADO, type RepositorioDatos, type Sitio } from '@ruta/core';
import { StatusTag } from '@ruta/ui';
import { useCarga } from '../carga';
import { Encabezado, Estado, formatearFecha, Selector, Vacio } from '../componentes';
import { TONO_ESTADO } from './Ordenes';

/** Servicios anteriores de un cliente, del más reciente al más antiguo; se puede acotar a un sitio. */
export function HistorialCliente({
  repo,
  clienteId,
  sitios,
}: {
  repo: RepositorioDatos;
  clienteId: string;
  sitios: Sitio[];
}) {
  const [sitioId, setSitioId] = useState('');
  const carga = useCarga(
    () => repo.buscarOrdenes({ clienteId, pagina: 1, tamano: 100 }),
    [repo, clienteId],
  );
  const suyos = sitios.filter((s) => s.clienteId === clienteId);
  return (
    <>
      <Encabezado titulo="Historial de servicios" />
      {suyos.length > 1 ? (
        <div className="rt-filtros">
          <Selector etiqueta="Sitio" value={sitioId} onChange={(e) => setSitioId(e.target.value)}>
            <option value="">Todos los sitios</option>
            {suyos.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nombre}
              </option>
            ))}
          </Selector>
        </div>
      ) : null}
      <Estado carga={carga}>
        {({ ordenes, total }) => {
          const lista = ordenes
            .filter((o) => !sitioId || o.sitioId === sitioId)
            .sort((a, b) => b.programadaPara.localeCompare(a.programadaPara));
          if (lista.length === 0)
            return (
              <Vacio titulo="Sin servicios todavía">Cuando haya órdenes aparecerán aquí.</Vacio>
            );
          return (
            <>
              {total > ordenes.length ? (
                <p className="rt-fila__detalle" role="status">
                  Se muestran las {ordenes.length} más recientes de {total}.
                </p>
              ) : null}
              <ul className="rt-lista" aria-label="Historial de servicios">
                {lista.map((o) => (
                  <li key={o.id} className="rt-fila">
                    <div className="rt-fila__texto">
                      <a className="rt-fila__titulo" href={`#/ordenes/${encodeURIComponent(o.id)}`}>
                        #{o.numero} · {o.tipoServicioNombre ?? 'Servicio'}
                      </a>
                      <span className="rt-fila__detalle">
                        {formatearFecha(o.programadaPara)} · {o.sitioNombre} ·{' '}
                        {o.tecnicoNombre ?? 'Sin técnico'}
                      </span>
                    </div>
                    <StatusTag tono={TONO_ESTADO[o.estado]}>{NOMBRE_ESTADO[o.estado]}</StatusTag>
                  </li>
                ))}
              </ul>
            </>
          );
        }}
      </Estado>
    </>
  );
}
