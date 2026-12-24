import { useState, type FormEvent } from 'react';
import {
  NOMBRE_ROL,
  ROLES,
  validarUsuario,
  type Rol,
  type RepositorioDatos,
  type UsuarioCreado,
} from '@ruta/core';
import { Button, Card, Field, StatusTag } from '@ruta/ui';
import { camposDe, mensajeDe, useCarga } from '../carga';
import { Aviso, Encabezado, Estado, Selector } from '../componentes';

function FormUsuario({
  repo,
  onCreado,
  onCancelar,
}: {
  repo: RepositorioDatos;
  onCreado(c: UsuarioCreado): void;
  onCancelar(): void;
}) {
  const [nombreCompleto, setNombre] = useState('');
  const [correo, setCorreo] = useState('');
  const [rol, setRol] = useState<Rol>('tecnico');
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [general, setGeneral] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (enviando) return;
    setGeneral(null);
    const mal = validarUsuario({ nombreCompleto, correo, rol });
    setErrores(mal);
    if (Object.keys(mal).length > 0) return;
    setEnviando(true);
    try {
      onCreado(await repo.crearUsuario({ nombreCompleto, correo, rol }));
    } catch (err) {
      setErrores(camposDe(err));
      setGeneral(mensajeDe(err));
      setEnviando(false);
    }
  }

  return (
    <Card>
      <form className="rt-form" onSubmit={enviar} noValidate>
        <h2 className="rt-form__titulo">Nuevo usuario</h2>
        {general ? <Aviso>{general}</Aviso> : null}
        <div className="rt-form__rejilla">
          <Field
            etiqueta="Nombre completo"
            value={nombreCompleto}
            onChange={(e) => setNombre(e.target.value)}
            error={errores.nombreCompleto}
            autoFocus
          />
          <Field
            etiqueta="Correo"
            type="email"
            value={correo}
            onChange={(e) => setCorreo(e.target.value)}
            error={errores.correo}
          />
          <Selector
            etiqueta="Rol"
            value={rol}
            error={errores.rol}
            onChange={(e) => setRol(e.target.value as Rol)}
          >
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {NOMBRE_ROL[r]}
              </option>
            ))}
          </Selector>
        </div>
        <div className="rt-form__acciones">
          <Button type="submit" cargando={enviando}>
            Crear usuario
          </Button>
          <Button variante="secundario" onClick={onCancelar}>
            Cancelar
          </Button>
        </div>
      </form>
    </Card>
  );
}

export function Usuarios({ repo, miId }: { repo: RepositorioDatos; miId: string }) {
  const usuarios = useCarga(() => repo.listarUsuarios(), [repo]);
  const [creando, setCreando] = useState(false);
  const [creado, setCreado] = useState<UsuarioCreado | null>(null);
  const [copiado, setCopiado] = useState(false);
  const [confirmando, setConfirmando] = useState<string | null>(null);
  const [errorFila, setErrorFila] = useState<string | null>(null);

  async function cambiarActivo(id: string, activo: boolean) {
    setErrorFila(null);
    try {
      await repo.cambiarActivoUsuario(id, activo);
      setConfirmando(null);
      usuarios.recargar();
    } catch (e) {
      setErrorFila(mensajeDe(e));
    }
  }

  return (
    <section className="rt-pagina">
      <Encabezado titulo="Usuarios">
        {!creando && !creado ? (
          <Button onClick={() => setCreando(true)}>Nuevo usuario</Button>
        ) : null}
      </Encabezado>

      {creado ? (
        <Card>
          <div className="rt-form">
            <h2 className="rt-form__titulo">Usuario creado: {creado.usuario.nombreCompleto}</h2>
            <Aviso tono="ok">Entrégale esta contraseña temporal. No se vuelve a mostrar.</Aviso>
            <p>
              Correo: <strong>{creado.usuario.correo}</strong>
            </p>
            <p>
              Contraseña temporal: <span className="rt-clave">{creado.claveTemporal}</span>
            </p>
            <div className="rt-form__acciones">
              <Button
                variante="secundario"
                onClick={() => {
                  void navigator.clipboard
                    ?.writeText(creado.claveTemporal)
                    .then(() => setCopiado(true));
                }}
              >
                {copiado ? 'Copiada' : 'Copiar contraseña'}
              </Button>
              <Button
                onClick={() => {
                  setCreado(null);
                  setCopiado(false);
                  usuarios.recargar();
                }}
              >
                Listo, ya la anoté
              </Button>
            </div>
          </div>
        </Card>
      ) : null}

      {creando ? (
        <FormUsuario
          repo={repo}
          onCancelar={() => setCreando(false)}
          onCreado={(c) => {
            setCreando(false);
            setCreado(c);
          }}
        />
      ) : null}

      {errorFila ? <Aviso>{errorFila}</Aviso> : null}
      <Estado carga={usuarios}>
        {(lista) => (
          <ul className="rt-lista">
            {lista.map((u) => (
              <li key={u.id} className={`rt-fila ${u.activo ? '' : 'rt-fila--inactiva'}`}>
                <div className="rt-fila__texto">
                  <span className="rt-fila__titulo">
                    {u.nombreCompleto}
                    {u.id === miId ? ' (tú)' : ''}
                  </span>
                  <span className="rt-fila__detalle">{u.correo ?? 'Sin correo registrado'}</span>
                </div>
                <div className="rt-etiquetas">
                  <StatusTag tono="primario">{NOMBRE_ROL[u.rol]}</StatusTag>
                  <StatusTag tono={u.activo ? 'exito' : 'peligro'}>
                    {u.activo ? 'Activo' : 'Desactivado'}
                  </StatusTag>
                </div>
                {u.id !== miId ? (
                  <div className="rt-fila__acciones">
                    {confirmando === u.id ? (
                      <>
                        <Button onClick={() => void cambiarActivo(u.id, false)}>
                          Sí, desactivar
                        </Button>
                        <Button variante="secundario" onClick={() => setConfirmando(null)}>
                          Cancelar
                        </Button>
                      </>
                    ) : u.activo ? (
                      <Button
                        variante="suave"
                        aria-label={`Desactivar a ${u.nombreCompleto}`}
                        onClick={() => setConfirmando(u.id)}
                      >
                        Desactivar
                      </Button>
                    ) : (
                      <Button
                        variante="suave"
                        aria-label={`Reactivar a ${u.nombreCompleto}`}
                        onClick={() => void cambiarActivo(u.id, true)}
                      >
                        Reactivar
                      </Button>
                    )}
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </Estado>
    </section>
  );
}
