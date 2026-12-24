import { useState } from 'react';
import {
  NOMBRE_ESTADO,
  NOMBRE_PRIORIDAD,
  describirEvento,
  describirOrigen,
  type RepositorioDatos,
} from '@ruta/core';
import { Button, Card, StatusTag } from '@ruta/ui';
import { mensajeDe, useCarga } from '../carga';
import {
  Aviso,
  AreaTexto,
  Encabezado,
  Estado,
  formatearFecha,
  Selector,
  Vacio,
} from '../componentes';
import { TONO_ESTADO, TONO_PRIORIDAD } from './Ordenes';

export function OrdenDetalle({ repo, id }: { repo: RepositorioDatos; id: string }) {
  const orden = useCarga(() => repo.obtenerOrden(id), [repo, id]);
  const tecnicos = useCarga(
    async () => (await repo.listarUsuarios()).filter((u) => u.rol === 'tecnico' && u.activo),
    [repo],
  );
  const [elegido, setElegido] = useState<string | null>(null); // null = sin tocar
  const [cancelando, setCancelando] = useState(false);
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function ejecutar(accion: () => Promise<void>, mensajeOk: string) {
    if (ocupado) return;
    setError(null);
    setOk(null);
    setOcupado(true);
    try {
      await accion();
      setOk(mensajeOk);
      setElegido(null);
      setCancelando(false);
      setMotivo('');
      orden.recargar();
    } catch (e) {
      setError(mensajeDe(e));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <section className="rt-pagina">
      <p className="rt-migas">
        <a href="#/ordenes">← Órdenes</a>
      </p>
      <Estado carga={orden}>
        {(o) => {
          const cerrada = o.estado === 'completada' || o.estado === 'cancelada';
          const tecnicoActual = o.tecnicoId ?? '';
          const seleccion = elegido ?? tecnicoActual;
          return (
            <>
              <Encabezado titulo={`Orden #${o.numero}`}>
                <div className="rt-etiquetas">
                  <StatusTag tono={TONO_PRIORIDAD[o.prioridad]}>
                    {NOMBRE_PRIORIDAD[o.prioridad]}
                  </StatusTag>
                  <StatusTag tono={TONO_ESTADO[o.estado]}>{NOMBRE_ESTADO[o.estado]}</StatusTag>
                </div>
              </Encabezado>
              {ok ? <Aviso tono="ok">{ok}</Aviso> : null}
              {error ? <Aviso>{error}</Aviso> : null}

              <Card>
                <dl className="rt-datos">
                  <dt>Cliente</dt>
                  <dd>{o.clienteNombre}</dd>
                  <dt>Sitio</dt>
                  <dd>
                    {o.sitioNombre}
                    {o.sitioDireccion ? ` · ${o.sitioDireccion}` : ''}
                  </dd>
                  <dt>Tipo de servicio</dt>
                  <dd>{o.tipoServicioNombre ?? 'Sin tipo'}</dd>
                  <dt>Programada</dt>
                  <dd>{formatearFecha(o.programadaPara)}</dd>
                  <dt>Técnico</dt>
                  <dd>{o.tecnicoNombre ?? 'Sin asignar'}</dd>
                  <dt>Descripción</dt>
                  <dd>{o.descripcion ?? '—'}</dd>
                  <dt>Observaciones</dt>
                  <dd>{o.observaciones ?? '—'}</dd>
                </dl>
              </Card>

              {!cerrada ? (
                <Card>
                  <div className="rt-form">
                    <h2 className="rt-form__titulo">
                      {o.tecnicoId ? 'Reasignar' : 'Asignar'} técnico
                    </h2>
                    <Selector
                      etiqueta="Técnico"
                      value={seleccion}
                      onChange={(e) => setElegido(e.target.value)}
                    >
                      <option value="">Sin técnico (vuelve a pendiente)</option>
                      {tecnicos.datos?.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.nombreCompleto}
                        </option>
                      ))}
                    </Selector>
                    <div className="rt-form__acciones">
                      <Button
                        cargando={ocupado}
                        disabled={seleccion === tecnicoActual}
                        onClick={() =>
                          void ejecutar(
                            () => repo.asignarOrden(o.id, seleccion || null),
                            seleccion ? 'Técnico asignado.' : 'Se quitó el técnico.',
                          )
                        }
                      >
                        {seleccion ? (o.tecnicoId ? 'Reasignar' : 'Asignar') : 'Quitar técnico'}
                      </Button>
                    </div>
                  </div>
                </Card>
              ) : null}

              {!cerrada ? (
                <Card>
                  {cancelando ? (
                    <div className="rt-form">
                      <h2 className="rt-form__titulo">Cancelar la orden</h2>
                      <AreaTexto
                        etiqueta="Motivo (opcional)"
                        value={motivo}
                        onChange={(e) => setMotivo(e.target.value)}
                      />
                      <div className="rt-form__acciones">
                        <Button
                          cargando={ocupado}
                          onClick={() =>
                            void ejecutar(
                              () => repo.cancelarOrden(o.id, motivo),
                              'Orden cancelada.',
                            )
                          }
                        >
                          Sí, cancelar la orden
                        </Button>
                        <Button variante="secundario" onClick={() => setCancelando(false)}>
                          No, volver
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <Button variante="secundario" onClick={() => setCancelando(true)}>
                      Cancelar orden
                    </Button>
                  )}
                </Card>
              ) : null}

              <Encabezado titulo="Historial" />
              {o.eventos.length === 0 ? (
                <Vacio titulo="Sin movimientos" />
              ) : (
                <ol className="rt-historial" aria-label="Historial de la orden">
                  {[...o.eventos].reverse().map((e) => (
                    <li key={e.id}>
                      <span className="rt-historial__texto">{describirEvento(e)}</span>
                      <span className="rt-fila__detalle">
                        {formatearFecha(e.creadoEn)} · {e.usuarioNombre ?? 'Sistema'}
                        {describirOrigen(e.origen) ? ` · ${describirOrigen(e.origen)}` : ''}
                      </span>
                    </li>
                  ))}
                </ol>
              )}
            </>
          );
        }}
      </Estado>
    </section>
  );
}
