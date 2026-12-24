import { useState } from 'react';
import { NOMBRE_ESTADO, type EstadoOrden, type RepositorioDatos } from '@ruta/core';
import { Card } from '@ruta/ui';
import { useCarga } from '../carga';
import { Encabezado, Estado, Vacio } from '../componentes';

const ESTADOS: EstadoOrden[] = [
  'pendiente',
  'asignada',
  'en_camino',
  'en_ejecucion',
  'completada',
  'cancelada',
];

/** AAAA-MM-DD en la fecha local del navegador. */
const aDia = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const hace = (dias: number) => aDia(new Date(Date.now() - dias * 86_400_000));

export const porcentaje = (parte: number, total: number) =>
  total === 0 ? null : Math.round((parte / total) * 100);

export function formatearDuracion(min: number | null): string {
  if (min === null) return '—';
  if (min < 60) return `${Math.round(min)} min`;
  const h = Math.floor(min / 60);
  const m = Math.round(min - h * 60);
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

/** Indicadores de la operación en un rango de fechas elegible. */
export function Tablero({ repo }: { repo: RepositorioDatos }) {
  const [desde, setDesde] = useState(hace(30));
  const [hasta, setHasta] = useState(aDia(new Date(Date.now() + 14 * 86_400_000)));
  const valido = desde !== '' && hasta !== '' && desde <= hasta;
  const datos = useCarga(
    () => (valido ? repo.tablero({ desde, hasta }) : Promise.reject(new Error('Rango no válido'))),
    [repo, desde, hasta, valido],
  );

  return (
    <section>
      <Encabezado titulo="Tablero" />
      <Card>
        <div className="rt-filtros">
          <label className="rt-campo">
            <span className="rt-campo__etiqueta">Desde</span>
            <input
              type="date"
              className="rt-campo__control"
              value={desde}
              max={hasta || undefined}
              onChange={(e) => setDesde(e.target.value)}
            />
          </label>
          <label className="rt-campo">
            <span className="rt-campo__etiqueta">Hasta</span>
            <input
              type="date"
              className="rt-campo__control"
              value={hasta}
              min={desde || undefined}
              onChange={(e) => setHasta(e.target.value)}
            />
          </label>
        </div>
        {!valido ? (
          <p role="alert" className="rt-historial__alerta">
            La fecha «Desde» debe ser anterior o igual a «Hasta».
          </p>
        ) : null}
      </Card>
      {valido ? (
        <Estado carga={datos}>
          {(t) =>
            t.total === 0 ? (
              <Vacio titulo="No hay órdenes programadas en ese rango" />
            ) : (
              <>
                <div className="rt-indicadores" aria-label="Indicadores">
                  <Indicador
                    titulo="Órdenes"
                    valor={String(t.total)}
                    detalle="programadas en el rango"
                  />
                  <Indicador
                    titulo="Completadas"
                    valor={String(t.completadas)}
                    detalle={`${porcentaje(t.completadas, t.total) ?? 0}% del total`}
                  />
                  <Indicador
                    titulo="Cumplimiento de fecha"
                    valor={
                      porcentaje(t.aTiempo, t.completadas) === null
                        ? '—'
                        : `${porcentaje(t.aTiempo, t.completadas)}%`
                    }
                    detalle={`${t.aTiempo} de ${t.completadas} completadas el día previsto o antes`}
                  />
                  <Indicador
                    titulo="Tiempo promedio de atención"
                    valor={formatearDuracion(t.minutosPromedio)}
                    detalle="de llegar al sitio a terminar"
                  />
                </div>

                <Card>
                  <h2 className="rt-form__titulo">Órdenes por estado</h2>
                  <ul className="rt-barras" aria-label="Órdenes por estado">
                    {ESTADOS.map((e) => {
                      const n = t.porEstado[e] ?? 0;
                      return (
                        <li key={e}>
                          <span className="rt-barras__nombre">{NOMBRE_ESTADO[e]}</span>
                          <span className="rt-barras__pista" aria-hidden="true">
                            <span
                              className="rt-barras__valor"
                              style={{ width: `${(n / t.total) * 100}%` }}
                            />
                          </span>
                          <span className="rt-barras__numero">{n}</span>
                        </li>
                      );
                    })}
                  </ul>
                </Card>

                <Card>
                  <h2 className="rt-form__titulo">Órdenes por técnico</h2>
                  {t.porTecnico.length === 0 ? (
                    <p>Todavía no hay órdenes asignadas en este rango.</p>
                  ) : (
                    <table className="rt-tabla">
                      <thead>
                        <tr>
                          <th scope="col">Técnico</th>
                          <th scope="col">Órdenes</th>
                          <th scope="col">Completadas</th>
                          <th scope="col">Avance</th>
                        </tr>
                      </thead>
                      <tbody>
                        {t.porTecnico.map((x) => (
                          <tr key={x.tecnicoId}>
                            <th scope="row">{x.nombre}</th>
                            <td>{x.total}</td>
                            <td>{x.completadas}</td>
                            <td>{porcentaje(x.completadas, x.total)}%</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </Card>
              </>
            )
          }
        </Estado>
      ) : null}
    </section>
  );
}

function Indicador({ titulo, valor, detalle }: { titulo: string; valor: string; detalle: string }) {
  return (
    <Card>
      <div className="rt-indicador">
        <span className="rt-indicador__titulo">{titulo}</span>
        <span className="rt-indicador__valor">{valor}</span>
        <span className="rt-fila__detalle">{detalle}</span>
      </div>
    </Card>
  );
}
