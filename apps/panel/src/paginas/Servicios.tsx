import { useState, type FormEvent } from 'react';
import { validarTipoServicio, type RepositorioDatos, type Rol } from '@ruta/core';
import { Button, Card, Field, StatusTag } from '@ruta/ui';
import { camposDe, mensajeDe, useCarga } from '../carga';
import { Aviso, Encabezado, Estado, Vacio } from '../componentes';

interface PasoForm {
  clave: number;
  descripcion: string;
  obligatorio: boolean;
}

function FormTipo({
  onGuardar,
  onCancelar,
}: {
  onGuardar(d: Parameters<RepositorioDatos['crearTipoServicio']>[0]): Promise<void>;
  onCancelar(): void;
}) {
  const [nombre, setNombre] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [duracion, setDuracion] = useState('');
  const [pasos, setPasos] = useState<PasoForm[]>([
    { clave: 1, descripcion: '', obligatorio: true },
  ]);
  const [siguiente, setSiguiente] = useState(2);
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [general, setGeneral] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const cambiarPaso = (clave: number, cambio: Partial<PasoForm>) =>
    setPasos((l) => l.map((p) => (p.clave === clave ? { ...p, ...cambio } : p)));
  const mover = (i: number, d: -1 | 1) =>
    setPasos((l) => {
      const j = i + d;
      if (j < 0 || j >= l.length) return l;
      const c = [...l];
      [c[i], c[j]] = [c[j]!, c[i]!];
      return c;
    });

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (enviando) return;
    setGeneral(null);
    const datos = {
      nombre,
      descripcion,
      duracionEstimadaMin: duracion,
      pasos: pasos.map(({ descripcion: d, obligatorio }) => ({ descripcion: d, obligatorio })),
    };
    const mal = validarTipoServicio(datos);
    setErrores(mal);
    if (Object.keys(mal).length > 0) return;
    setEnviando(true);
    try {
      await onGuardar(datos);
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
        <h2 className="rt-form__titulo">Nuevo tipo de servicio</h2>
        {general ? <Aviso>{general}</Aviso> : null}
        <div className="rt-form__rejilla">
          <Field
            etiqueta="Nombre"
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            error={errores.nombre}
            autoFocus
          />
          <Field
            etiqueta="Duración estimada en minutos (opcional)"
            inputMode="numeric"
            value={duracion}
            onChange={(e) => setDuracion(e.target.value)}
            error={errores.duracionEstimadaMin}
          />
        </div>
        <Field
          etiqueta="Descripción (opcional)"
          value={descripcion}
          onChange={(e) => setDescripcion(e.target.value)}
        />

        <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="rt-campo__etiqueta">Checklist del técnico</legend>
          <ol className="rt-pasos">
            {pasos.map((p, i) => (
              <li key={p.clave} className="rt-paso">
                <span className="rt-paso__n" aria-hidden="true">
                  {i + 1}.
                </span>
                <Field
                  etiqueta={`Paso ${i + 1}`}
                  value={p.descripcion}
                  onChange={(e) => cambiarPaso(p.clave, { descripcion: e.target.value })}
                />
                <label className="rt-marcar">
                  <input
                    type="checkbox"
                    checked={p.obligatorio}
                    onChange={(e) => cambiarPaso(p.clave, { obligatorio: e.target.checked })}
                  />
                  Obligatorio
                </label>
                <Button
                  variante="suave"
                  aria-label={`Subir paso ${i + 1}`}
                  disabled={i === 0}
                  onClick={() => mover(i, -1)}
                >
                  ↑
                </Button>
                <Button
                  variante="suave"
                  aria-label={`Bajar paso ${i + 1}`}
                  disabled={i === pasos.length - 1}
                  onClick={() => mover(i, 1)}
                >
                  ↓
                </Button>
                <Button
                  variante="suave"
                  aria-label={`Quitar paso ${i + 1}`}
                  disabled={pasos.length === 1}
                  onClick={() => setPasos((l) => l.filter((x) => x.clave !== p.clave))}
                >
                  Quitar
                </Button>
              </li>
            ))}
          </ol>
          {errores.pasos ? (
            <p className="rt-campo__error" role="alert">
              {errores.pasos}
            </p>
          ) : null}
          <Button
            variante="secundario"
            onClick={() => {
              setPasos((l) => [...l, { clave: siguiente, descripcion: '', obligatorio: true }]);
              setSiguiente((n) => n + 1);
            }}
          >
            Agregar paso
          </Button>
        </fieldset>

        <div className="rt-form__acciones">
          <Button type="submit" cargando={enviando}>
            Crear tipo de servicio
          </Button>
          <Button variante="secundario" onClick={onCancelar}>
            Cancelar
          </Button>
        </div>
      </form>
    </Card>
  );
}

export function Servicios({ repo, rol }: { repo: RepositorioDatos; rol: Rol }) {
  const tipos = useCarga(() => repo.listarTiposServicio(), [repo]);
  const [creando, setCreando] = useState(false);
  const esAdmin = rol === 'admin';

  return (
    <section className="rt-pagina">
      <Encabezado titulo="Tipos de servicio">
        {esAdmin && !creando ? <Button onClick={() => setCreando(true)}>Nuevo tipo</Button> : null}
      </Encabezado>
      {!esAdmin ? (
        <p className="rt-fila__detalle">
          Solo un administrador puede crear o cambiar los tipos de servicio.
        </p>
      ) : null}
      {creando ? (
        <FormTipo
          onCancelar={() => setCreando(false)}
          onGuardar={async (d) => {
            await repo.crearTipoServicio(d);
            setCreando(false);
            tipos.recargar();
          }}
        />
      ) : null}
      <Estado carga={tipos}>
        {(lista) =>
          lista.length === 0 ? (
            <Vacio titulo="Aún no hay tipos de servicio">
              {esAdmin
                ? 'Crea el primero con su checklist.'
                : 'Pide a un administrador que cree el primero.'}
            </Vacio>
          ) : (
            <ul className="rt-lista">
              {lista.map((t) => (
                <li key={t.id} className="rt-fila">
                  <div className="rt-fila__texto">
                    <span className="rt-fila__titulo">{t.nombre}</span>
                    {t.descripcion ? (
                      <span className="rt-fila__detalle">{t.descripcion}</span>
                    ) : null}
                    <ol className="rt-checklist" aria-label={`Checklist de ${t.nombre}`}>
                      {t.pasos.map((p) => (
                        <li key={p.orden}>
                          {p.descripcion} {p.obligatorio ? null : <small>(opcional)</small>}
                        </li>
                      ))}
                    </ol>
                  </div>
                  <div className="rt-etiquetas">
                    {t.duracionEstimadaMin ? (
                      <StatusTag>{t.duracionEstimadaMin} min</StatusTag>
                    ) : null}
                    {!t.activo ? <StatusTag tono="peligro">Inactivo</StatusTag> : null}
                  </div>
                </li>
              ))}
            </ul>
          )
        }
      </Estado>
    </section>
  );
}
