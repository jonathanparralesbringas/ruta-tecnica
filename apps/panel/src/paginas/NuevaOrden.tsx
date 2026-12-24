import { useMemo, useState, type FormEvent } from 'react';
import {
  PRIORIDADES,
  NOMBRE_PRIORIDAD,
  validarOrden,
  type Prioridad,
  type RepositorioDatos,
} from '@ruta/core';
import { Button, Card, Field } from '@ruta/ui';
import { camposDe, mensajeDe, useCarga } from '../carga';
import { Aviso, AreaTexto, Encabezado, Estado, Selector, valorLocal } from '../componentes';

function porDefecto(): string {
  const f = new Date();
  f.setDate(f.getDate() + 1);
  f.setHours(9, 0, 0, 0);
  return valorLocal(f);
}

export function NuevaOrden({ repo }: { repo: RepositorioDatos }) {
  const carga = useCarga(async () => {
    const [clientes, sitios, tipos, usuarios] = await Promise.all([
      repo.listarClientes(),
      repo.listarSitios(),
      repo.listarTiposServicio(),
      repo.listarUsuarios(),
    ]);
    return {
      clientes,
      sitios,
      tipos,
      tecnicos: usuarios.filter((u) => u.rol === 'tecnico' && u.activo),
    };
  }, [repo]);
  const [clienteId, setClienteId] = useState('');
  const [sitioId, setSitioId] = useState('');
  const [tipoServicioId, setTipo] = useState('');
  const [tecnicoId, setTecnico] = useState('');
  const [prioridad, setPrioridad] = useState<Prioridad>('normal');
  const [programadaPara, setProgramada] = useState(porDefecto);
  const [descripcion, setDescripcion] = useState('');
  const [observaciones, setObservaciones] = useState('');
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [general, setGeneral] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const sitiosDelCliente = useMemo(
    () => (carga.datos?.sitios ?? []).filter((s) => s.clienteId === clienteId),
    [carga.datos, clienteId],
  );

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (enviando) return;
    setGeneral(null);
    const datos = {
      clienteId,
      sitioId,
      tipoServicioId,
      tecnicoId,
      prioridad,
      descripcion,
      observaciones,
      programadaPara,
    };
    const mal = validarOrden(datos);
    setErrores(mal);
    if (Object.keys(mal).length > 0) return;
    setEnviando(true);
    try {
      await repo.crearOrden(datos);
      window.location.hash = '#/ordenes';
    } catch (err) {
      setErrores(camposDe(err));
      setGeneral(mensajeDe(err));
      setEnviando(false);
    }
  }

  return (
    <section className="rt-pagina">
      <p className="rt-migas">
        <a href="#/ordenes">← Órdenes</a>
      </p>
      <Encabezado titulo="Nueva orden" />
      <Estado carga={carga}>
        {({ clientes, tipos, tecnicos }) => (
          <Card>
            <form className="rt-form" onSubmit={enviar} noValidate>
              {general ? <Aviso>{general}</Aviso> : null}
              <div className="rt-form__rejilla">
                <Selector
                  etiqueta="Cliente"
                  value={clienteId}
                  error={errores.clienteId}
                  onChange={(e) => {
                    setClienteId(e.target.value);
                    setSitioId(''); // el sitio depende del cliente
                  }}
                >
                  <option value="">Elige un cliente</option>
                  {clientes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nombre}
                    </option>
                  ))}
                </Selector>
                <Selector
                  etiqueta="Sitio"
                  value={sitioId}
                  error={errores.sitioId}
                  disabled={!clienteId}
                  onChange={(e) => setSitioId(e.target.value)}
                >
                  <option value="">
                    {clienteId ? 'Elige un sitio' : 'Primero elige el cliente'}
                  </option>
                  {sitiosDelCliente.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nombre}
                    </option>
                  ))}
                </Selector>
                <Selector
                  etiqueta="Tipo de servicio (opcional)"
                  value={tipoServicioId}
                  onChange={(e) => setTipo(e.target.value)}
                >
                  <option value="">Sin tipo</option>
                  {tipos.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.nombre}
                    </option>
                  ))}
                </Selector>
                <Selector
                  etiqueta="Técnico (opcional)"
                  value={tecnicoId}
                  error={errores.tecnicoId}
                  onChange={(e) => setTecnico(e.target.value)}
                >
                  <option value="">Sin asignar (queda pendiente)</option>
                  {tecnicos.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.nombreCompleto}
                    </option>
                  ))}
                </Selector>
                <Selector
                  etiqueta="Prioridad"
                  value={prioridad}
                  onChange={(e) => setPrioridad(e.target.value as Prioridad)}
                >
                  {PRIORIDADES.map((p) => (
                    <option key={p} value={p}>
                      {NOMBRE_PRIORIDAD[p]}
                    </option>
                  ))}
                </Selector>
                <Field
                  etiqueta="Fecha y hora programada"
                  type="datetime-local"
                  value={programadaPara}
                  error={errores.programadaPara}
                  onChange={(e) => setProgramada(e.target.value)}
                />
              </div>
              <AreaTexto
                etiqueta="Descripción del trabajo (opcional)"
                value={descripcion}
                onChange={(e) => setDescripcion(e.target.value)}
              />
              <AreaTexto
                etiqueta="Observaciones para el técnico (opcional)"
                value={observaciones}
                onChange={(e) => setObservaciones(e.target.value)}
                placeholder="Acceso, herramientas que debe llevar, con quién hablar…"
              />
              <div className="rt-form__acciones">
                <Button type="submit" cargando={enviando}>
                  Crear orden
                </Button>
                <Button variante="secundario" onClick={() => (window.location.hash = '#/ordenes')}>
                  Cancelar
                </Button>
              </div>
            </form>
          </Card>
        )}
      </Estado>
    </section>
  );
}
