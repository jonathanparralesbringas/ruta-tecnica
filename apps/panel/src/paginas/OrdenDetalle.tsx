import { useState, type FormEvent } from 'react';
import {
  NOMBRE_ETIQUETA,
  NOMBRE_RESULTADO,
  describirUbicacion,
  type DetalleOrden,
  type EvidenciaOrden,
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
import { descargar } from '../exportar';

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
                <BotonPdf orden={o} />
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

              <Incidentes orden={o} repo={repo} alCambiar={orden.recargar} />
              <Comentarios orden={o} repo={repo} alCambiar={orden.recargar} />
              <Cierre orden={o} />

              <Encabezado titulo="Historial" />
              {o.eventos.length === 0 ? (
                <Vacio titulo="Sin movimientos" />
              ) : (
                <ol className="rt-historial" aria-label="Historial de la orden">
                  {[...o.eventos].reverse().map((e) => (
                    <li key={e.id}>
                      <span className="rt-historial__texto">{describirEvento(e)}</span>
                      {describirUbicacion(e) ? (
                        <span
                          className={
                            describirUbicacion(e)!.alerta
                              ? 'rt-historial__alerta'
                              : 'rt-fila__detalle'
                          }
                        >
                          {describirUbicacion(e)!.texto}
                        </span>
                      ) : null}
                      {e.ocurrioEn ? (
                        <span className="rt-fila__detalle">
                          Hecho sin conexión el {formatearFecha(e.ocurrioEn)}; llegó al servidor
                          después
                        </span>
                      ) : null}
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

/** Genera el informe de la orden en el navegador y lo descarga. */
function BotonPdf({ orden }: { orden: DetalleOrden }) {
  const [generando, setGenerando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function generar() {
    setGenerando(true);
    setError(null);
    try {
      // jsPDF pesa: solo se baja cuando alguien pide el PDF
      const { cargarImagenDeRed, generarPdfOrden, nombreArchivoPdf } = await import('../pdf');
      descargar(await generarPdfOrden(orden, cargarImagenDeRed), nombreArchivoPdf(orden));
    } catch (e) {
      setError(mensajeDe(e));
    } finally {
      setGenerando(false);
    }
  }
  return (
    <>
      <Button variante="secundario" cargando={generando} onClick={() => void generar()}>
        Descargar PDF
      </Button>
      {error ? <span role="alert">{error}</span> : null}
    </>
  );
}

/** Conversación entre el técnico y la coordinación, dentro de la orden. */
function Comentarios({
  orden,
  repo,
  alCambiar,
}: {
  orden: DetalleOrden;
  repo: RepositorioDatos;
  alCambiar: () => void;
}) {
  const [texto, setTexto] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (enviando) return;
    setEnviando(true);
    setError(null);
    try {
      await repo.agregarComentario(orden.id, texto);
      setTexto('');
      alCambiar();
    } catch (err) {
      setError(mensajeDe(err));
    } finally {
      setEnviando(false);
    }
  }
  return (
    <>
      <Encabezado titulo="Comentarios" />
      <Card>
        {orden.comentarios.length === 0 ? (
          <p className="rt-fila__detalle">Todavía no hay comentarios.</p>
        ) : (
          <ul className="rt-lista" aria-label="Comentarios">
            {orden.comentarios.map((c) => (
              <li key={c.id} className="rt-comentario">
                <span className="rt-fila__detalle">
                  {c.autorNombre ?? 'Alguien'} · {formatearFecha(c.creadoEn)}
                </span>
                <p>{c.texto}</p>
              </li>
            ))}
          </ul>
        )}
        <form className="rt-form" onSubmit={(e) => void enviar(e)} noValidate>
          {error ? <Aviso>{error}</Aviso> : null}
          <AreaTexto
            etiqueta="Nuevo comentario"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            maxLength={1000}
          />
          <div className="rt-form__acciones">
            <Button type="submit" cargando={enviando} disabled={texto.trim().length === 0}>
              Comentar
            </Button>
          </div>
        </form>
      </Card>
    </>
  );
}

/** Problemas que el técnico reportó; el supervisor los marca como atendidos. */
function Incidentes({
  orden,
  repo,
  alCambiar,
}: {
  orden: DetalleOrden;
  repo: RepositorioDatos;
  alCambiar: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  if (orden.incidentes.length === 0) return null;
  async function resolver(id: string) {
    setError(null);
    try {
      await repo.resolverIncidente(id);
      alCambiar();
    } catch (e) {
      setError(mensajeDe(e));
    }
  }
  return (
    <>
      <Encabezado titulo="Incidentes" />
      <Card>
        {error ? (
          <p role="alert" className="rt-historial__alerta">
            {error}
          </p>
        ) : null}
        <ul className="rt-lista" aria-label="Incidentes">
          {orden.incidentes.map((i) => (
            <li key={i.id} className="rt-fila">
              <div className="rt-fila__texto">
                <span className="rt-fila__titulo">{i.motivo}</span>
                <span className="rt-fila__detalle">
                  {formatearFecha(i.creadoEn)} · {i.creadoPorNombre ?? 'Técnico'}
                  {i.resueltoEn
                    ? ` · atendido ${formatearFecha(i.resueltoEn)}${i.resueltoPorNombre ? ` por ${i.resueltoPorNombre}` : ''}`
                    : ''}
                </span>
              </div>
              {i.resueltoEn ? (
                <StatusTag tono="exito">Atendido</StatusTag>
              ) : (
                <Button variante="secundario" onClick={() => void resolver(i.id)}>
                  Marcar atendido
                </Button>
              )}
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}

/** Lo que dejó el técnico: checklist, materiales, notas, fotos y firma. */
function Cierre({ orden }: { orden: DetalleOrden }) {
  const [ampliada, setAmpliada] = useState<EvidenciaOrden | null>(null);
  const fotos = orden.evidencias.filter((e) => e.tipo === 'foto');
  const firma = orden.evidencias.find((e) => e.tipo === 'firma');
  const hay =
    orden.pasos.length > 0 ||
    orden.materiales.length > 0 ||
    orden.evidencias.length > 0 ||
    orden.notasTecnico ||
    orden.motivoSinFirma;
  if (!hay) return null;
  return (
    <>
      <Encabezado titulo="Trabajo en campo" />
      {orden.pasos.length > 0 ? (
        <Card>
          <h3 className="rt-form__titulo">Checklist</h3>
          <ul className="rt-lista" aria-label="Checklist">
            {orden.pasos.map((p) => (
              <li key={p.id} className="rt-fila">
                <div className="rt-fila__texto">
                  <span className="rt-fila__titulo">
                    {p.descripcion}
                    {p.obligatorio ? '' : ' (opcional)'}
                  </span>
                  {p.observacion ? <span className="rt-fila__detalle">{p.observacion}</span> : null}
                </div>
                <StatusTag tono={p.resultado === 'pendiente' ? 'neutro' : 'exito'}>
                  {NOMBRE_RESULTADO[p.resultado]}
                </StatusTag>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
      {orden.notasTecnico || orden.materiales.length > 0 ? (
        <Card>
          {orden.notasTecnico ? (
            <>
              <h3 className="rt-form__titulo">Notas del técnico</h3>
              <p>{orden.notasTecnico}</p>
            </>
          ) : null}
          {orden.materiales.length > 0 ? (
            <>
              <h3 className="rt-form__titulo">Materiales usados</h3>
              <ul aria-label="Materiales">
                {orden.materiales.map((m) => (
                  <li key={m.id}>
                    {m.nombre} · {m.cantidad}
                    {m.unidad ? ` ${m.unidad}` : ''}
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </Card>
      ) : null}
      {fotos.length > 0 || firma || orden.motivoSinFirma ? (
        <Card>
          <h3 className="rt-form__titulo">Evidencias</h3>
          {(['antes', 'durante', 'despues'] as const).map((et) => {
            const delGrupo = fotos.filter((f) => f.etiqueta === et);
            if (delGrupo.length === 0) return null;
            return (
              <section key={et} aria-label={`Fotos: ${NOMBRE_ETIQUETA[et].toLowerCase()}`}>
                <h4 className="rt-fila__detalle">
                  {NOMBRE_ETIQUETA[et]} ({delGrupo.length})
                </h4>
                <div className="rt-fotos">
                  {delGrupo.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      className="rt-foto"
                      onClick={() => setAmpliada(f)}
                      aria-label={`Ampliar foto ${NOMBRE_ETIQUETA[et].toLowerCase()} de las ${formatearFecha(f.tomadaEn)}`}
                    >
                      <img src={f.url} alt="" loading="lazy" />
                      <span className="rt-fila__detalle">{formatearFecha(f.tomadaEn)}</span>
                    </button>
                  ))}
                </div>
              </section>
            );
          })}
          {firma ? (
            <section aria-label="Firma del cliente">
              <h4 className="rt-fila__detalle">Firma de {firma.firmante}</h4>
              <button
                type="button"
                className="rt-foto"
                onClick={() => setAmpliada(firma)}
                aria-label="Ampliar la firma del cliente"
              >
                <img src={firma.url} alt="" className="rt-firma" />
                <span className="rt-fila__detalle">{formatearFecha(firma.tomadaEn)}</span>
              </button>
            </section>
          ) : orden.motivoSinFirma ? (
            <Aviso>Sin firma del cliente. Motivo: {orden.motivoSinFirma}</Aviso>
          ) : null}
        </Card>
      ) : null}
      {ampliada ? (
        <div className="rt-visor" role="dialog" aria-modal="true" aria-label="Evidencia ampliada">
          <div className="rt-visor__caja">
            <img
              src={ampliada.url}
              alt={
                ampliada.tipo === 'firma'
                  ? `Firma de ${ampliada.firmante}`
                  : `Foto ${ampliada.etiqueta ? NOMBRE_ETIQUETA[ampliada.etiqueta].toLowerCase() : ''}`
              }
            />
            <p className="rt-fila__detalle">
              {formatearFecha(ampliada.tomadaEn)}
              {ampliada.usuarioNombre ? ` · ${ampliada.usuarioNombre}` : ''}
              {ampliada.latitud !== null
                ? ` · ${ampliada.latitud.toFixed(5)}, ${ampliada.longitud?.toFixed(5)}`
                : ''}
            </p>
            <div className="rt-form__acciones">
              <a className="rt-btn rt-btn--primario" href={ampliada.urlDescarga} download>
                Descargar
              </a>
              <Button variante="secundario" onClick={() => setAmpliada(null)}>
                Cerrar
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
