import { useState, type FormEvent } from 'react';
import { validarSitio, type DatosSitio, type RepositorioDatos, type Sitio } from '@ruta/core';
import { Button, Card, Field } from '@ruta/ui';
import { camposDe, mensajeDe, useCarga } from '../carga';
import { Aviso, Encabezado, Estado, Vacio } from '../componentes';
import { FormCliente } from './Clientes';
import { HistorialCliente } from './HistorialCliente';

/** Enlace a un mapa externo. El mapa propio del panel llega en el Sprint 9. */
export const enlaceMapa = (s: Pick<Sitio, 'latitud' | 'longitud'>): string | null =>
  s.latitud === null || s.longitud === null
    ? null
    : `https://www.openstreetmap.org/?mlat=${s.latitud}&mlon=${s.longitud}#map=17/${s.latitud}/${s.longitud}`;

function FormSitio({
  inicial,
  onGuardar,
  onCancelar,
}: {
  inicial?: Sitio | undefined;
  onGuardar(d: DatosSitio): Promise<void>;
  onCancelar(): void;
}) {
  const [v, setV] = useState({
    nombre: inicial?.nombre ?? '',
    direccion: inicial?.direccion ?? '',
    referencia: inicial?.referencia ?? '',
    latitud: inicial?.latitud?.toString() ?? '',
    longitud: inicial?.longitud?.toString() ?? '',
    contactoNombre: inicial?.contactoNombre ?? '',
    contactoTelefono: inicial?.contactoTelefono ?? '',
  });
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [general, setGeneral] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const cambia = (k: keyof typeof v) => (e: { target: { value: string } }) =>
    setV((x) => ({ ...x, [k]: e.target.value }));

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (enviando) return;
    setGeneral(null);
    const mal = validarSitio(v);
    setErrores(mal);
    if (Object.keys(mal).length > 0) return;
    setEnviando(true);
    try {
      await onGuardar(v);
    } catch (err) {
      setErrores(camposDe(err));
      setGeneral(mensajeDe(err));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Card>
      <form className="rt-form" onSubmit={enviar} noValidate>
        <h2 className="rt-form__titulo">{inicial ? 'Editar sitio' : 'Nuevo sitio'}</h2>
        {general ? <Aviso>{general}</Aviso> : null}
        <div className="rt-form__rejilla">
          <Field
            etiqueta="Nombre del sitio"
            value={v.nombre}
            onChange={cambia('nombre')}
            error={errores.nombre}
            autoFocus
          />
          <Field
            etiqueta="Dirección"
            value={v.direccion}
            onChange={cambia('direccion')}
            error={errores.direccion}
          />
          <Field
            etiqueta="Referencia (opcional)"
            value={v.referencia}
            onChange={cambia('referencia')}
            placeholder="Frente al parque, puerta azul…"
          />
          <Field
            etiqueta="Contacto en el sitio (opcional)"
            value={v.contactoNombre}
            onChange={cambia('contactoNombre')}
          />
          <Field
            etiqueta="Teléfono del contacto (opcional)"
            type="tel"
            value={v.contactoTelefono}
            onChange={cambia('contactoTelefono')}
            error={errores.contactoTelefono}
          />
          <Field
            etiqueta="Latitud (opcional)"
            inputMode="decimal"
            value={v.latitud}
            onChange={cambia('latitud')}
            error={errores.latitud}
            placeholder="-12.0464"
          />
          <Field
            etiqueta="Longitud (opcional)"
            inputMode="decimal"
            value={v.longitud}
            onChange={cambia('longitud')}
            error={errores.longitud}
            placeholder="-77.0428"
          />
        </div>
        <div className="rt-form__acciones">
          <Button type="submit" cargando={enviando}>
            {inicial ? 'Guardar cambios' : 'Crear sitio'}
          </Button>
          <Button variante="secundario" onClick={onCancelar}>
            Cancelar
          </Button>
        </div>
      </form>
    </Card>
  );
}

export function ClienteDetalle({ repo, id }: { repo: RepositorioDatos; id: string }) {
  const clientes = useCarga(() => repo.listarClientes(), [repo]);
  const sitios = useCarga(() => repo.listarSitios(), [repo]);
  const [editandoCliente, setEditandoCliente] = useState(false);
  // 'nuevo' | id del sitio que se edita | null
  const [formSitio, setFormSitio] = useState<string | null>(null);

  const cliente = clientes.datos?.find((c) => c.id === id);

  return (
    <section className="rt-pagina">
      <p className="rt-migas">
        <a href="#/clientes">← Clientes y sitios</a>
      </p>
      <Estado carga={clientes}>
        {() =>
          !cliente ? (
            <Vacio titulo="No encontramos este cliente">
              Puede que se haya eliminado. Vuelve a la lista.
            </Vacio>
          ) : (
            <>
              <Encabezado titulo={cliente.nombre}>
                {!editandoCliente ? (
                  <Button variante="secundario" onClick={() => setEditandoCliente(true)}>
                    Editar cliente
                  </Button>
                ) : null}
              </Encabezado>
              {editandoCliente ? (
                <FormCliente
                  inicial={cliente}
                  onCancelar={() => setEditandoCliente(false)}
                  onGuardar={async (d) => {
                    await repo.actualizarCliente(cliente.id, d);
                    setEditandoCliente(false);
                    clientes.recargar();
                  }}
                />
              ) : (
                <p className="rt-fila__detalle">
                  {[cliente.documento, cliente.telefono, cliente.correo]
                    .filter(Boolean)
                    .join(' · ') || 'Sin datos de contacto'}
                </p>
              )}

              <Encabezado titulo="Sitios">
                {formSitio === null ? (
                  <Button onClick={() => setFormSitio('nuevo')}>Nuevo sitio</Button>
                ) : null}
              </Encabezado>
              {formSitio === 'nuevo' ? (
                <FormSitio
                  onCancelar={() => setFormSitio(null)}
                  onGuardar={async (d) => {
                    await repo.crearSitio(cliente.id, d);
                    setFormSitio(null);
                    sitios.recargar();
                  }}
                />
              ) : null}
              <Estado carga={sitios}>
                {(todos) => {
                  const suyos = todos.filter((s) => s.clienteId === cliente.id);
                  return suyos.length === 0 && formSitio !== 'nuevo' ? (
                    <Vacio titulo="Este cliente aún no tiene sitios">
                      Agrega el lugar donde se hará el trabajo.
                    </Vacio>
                  ) : (
                    <ul className="rt-lista">
                      {suyos.map((s) =>
                        formSitio === s.id ? (
                          <li key={s.id}>
                            <FormSitio
                              inicial={s}
                              onCancelar={() => setFormSitio(null)}
                              onGuardar={async (d) => {
                                await repo.actualizarSitio(s.id, d);
                                setFormSitio(null);
                                sitios.recargar();
                              }}
                            />
                          </li>
                        ) : (
                          <li key={s.id} className="rt-fila">
                            <div className="rt-fila__texto">
                              <span className="rt-fila__titulo">{s.nombre}</span>
                              <span className="rt-fila__detalle">{s.direccion}</span>
                              {s.referencia ? (
                                <span className="rt-fila__detalle">Referencia: {s.referencia}</span>
                              ) : null}
                              {s.contactoNombre || s.contactoTelefono ? (
                                <span className="rt-fila__detalle">
                                  Contacto:{' '}
                                  {[s.contactoNombre, s.contactoTelefono]
                                    .filter(Boolean)
                                    .join(' · ')}
                                </span>
                              ) : null}
                            </div>
                            <div className="rt-fila__acciones">
                              {enlaceMapa(s) ? (
                                <a
                                  href={enlaceMapa(s)!}
                                  target="_blank"
                                  rel="noreferrer noopener"
                                  className="rt-fila__detalle"
                                >
                                  Ver en mapa
                                </a>
                              ) : (
                                <span className="rt-fila__detalle">Sin ubicación</span>
                              )}
                              <Button variante="suave" onClick={() => setFormSitio(s.id)}>
                                Editar
                              </Button>
                            </div>
                          </li>
                        ),
                      )}
                    </ul>
                  );
                }}
              </Estado>
              <HistorialCliente repo={repo} clienteId={cliente.id} sitios={sitios.datos ?? []} />
            </>
          )
        }
      </Estado>
    </section>
  );
}
