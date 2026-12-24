import { useState, type FormEvent } from 'react';
import { validarCliente, type Cliente, type DatosCliente, type RepositorioDatos } from '@ruta/core';
import { Button, Card, Field } from '@ruta/ui';
import { camposDe, mensajeDe, useCarga } from '../carga';
import { Aviso, Encabezado, Estado, Vacio } from '../componentes';

export function FormCliente({
  inicial,
  onGuardar,
  onCancelar,
}: {
  inicial?: Cliente | undefined;
  onGuardar(d: DatosCliente): Promise<void>;
  onCancelar(): void;
}) {
  const [v, setV] = useState({
    nombre: inicial?.nombre ?? '',
    documento: inicial?.documento ?? '',
    correo: inicial?.correo ?? '',
    telefono: inicial?.telefono ?? '',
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
    const mal = validarCliente(v);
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
        <h2 className="rt-form__titulo">{inicial ? 'Editar cliente' : 'Nuevo cliente'}</h2>
        {general ? <Aviso>{general}</Aviso> : null}
        <div className="rt-form__rejilla">
          <Field
            etiqueta="Nombre o razón social"
            value={v.nombre}
            onChange={cambia('nombre')}
            error={errores.nombre}
            autoFocus
          />
          <Field
            etiqueta="RUC o documento (opcional)"
            value={v.documento}
            onChange={cambia('documento')}
            error={errores.documento}
          />
          <Field
            etiqueta="Correo (opcional)"
            type="email"
            value={v.correo}
            onChange={cambia('correo')}
            error={errores.correo}
          />
          <Field
            etiqueta="Teléfono (opcional)"
            type="tel"
            value={v.telefono}
            onChange={cambia('telefono')}
            error={errores.telefono}
          />
        </div>
        <div className="rt-form__acciones">
          <Button type="submit" cargando={enviando}>
            {inicial ? 'Guardar cambios' : 'Crear cliente'}
          </Button>
          <Button variante="secundario" onClick={onCancelar}>
            Cancelar
          </Button>
        </div>
      </form>
    </Card>
  );
}

export function Clientes({ repo }: { repo: RepositorioDatos }) {
  const clientes = useCarga(() => repo.listarClientes(), [repo]);
  const sitios = useCarga(() => repo.listarSitios(), [repo]);
  const [creando, setCreando] = useState(false);
  const [busqueda, setBusqueda] = useState('');

  return (
    <section className="rt-pagina">
      <Encabezado titulo="Clientes y sitios">
        {!creando ? <Button onClick={() => setCreando(true)}>Nuevo cliente</Button> : null}
      </Encabezado>

      {creando ? (
        <FormCliente
          onCancelar={() => setCreando(false)}
          onGuardar={async (d) => {
            await repo.crearCliente(d);
            setCreando(false);
            clientes.recargar();
          }}
        />
      ) : null}

      <Estado carga={clientes}>
        {(lista) => {
          const q = busqueda.trim().toLowerCase();
          const visibles = q ? lista.filter((c) => c.nombre.toLowerCase().includes(q)) : lista;
          const contar = (id: string) =>
            (sitios.datos ?? []).filter((s) => s.clienteId === id).length;
          return lista.length === 0 ? (
            <Vacio titulo="Todavía no hay clientes">
              Crea el primero para poder registrar sus sitios y órdenes.
            </Vacio>
          ) : (
            <>
              <div className="rt-filtros">
                <Field
                  etiqueta="Buscar cliente"
                  type="search"
                  value={busqueda}
                  onChange={(e) => setBusqueda(e.target.value)}
                />
              </div>
              {visibles.length === 0 ? (
                <Vacio titulo="Ningún cliente coincide con la búsqueda" />
              ) : (
                <ul className="rt-lista">
                  {visibles.map((c) => (
                    <li key={c.id} className="rt-fila">
                      <div className="rt-fila__texto">
                        <a
                          className="rt-fila__titulo"
                          href={`#/clientes/${encodeURIComponent(c.id)}`}
                        >
                          {c.nombre}
                        </a>
                        <span className="rt-fila__detalle">
                          {[c.documento, c.telefono, c.correo].filter(Boolean).join(' · ') ||
                            'Sin datos de contacto'}
                        </span>
                      </div>
                      <span className="rt-fila__detalle">
                        {sitios.datos
                          ? `${contar(c.id)} ${contar(c.id) === 1 ? 'sitio' : 'sitios'}`
                          : ''}
                      </span>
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
