import { useCallback, useEffect, useState } from 'react';
import type { AvisoUsuario, RepositorioDatos } from '@ruta/core';
import { formatearFecha } from './componentes';
import { irA } from './ruta';

const CADA_MS = 30_000;

/** La campana del panel: avisos de órdenes completadas e incidentes, con su contador de no leídos. */
export function Avisos({ repo }: { repo: RepositorioDatos }) {
  const [lista, setLista] = useState<AvisoUsuario[]>([]);
  const [abierto, setAbierto] = useState(false);
  const [fallo, setFallo] = useState(false);

  const leer = useCallback(async () => {
    try {
      setLista(await repo.listarAvisos());
      setFallo(false);
    } catch {
      setFallo(true);
    }
  }, [repo]);

  useEffect(() => {
    void leer();
    const t = setInterval(() => void leer(), CADA_MS);
    return () => clearInterval(t);
  }, [leer]);

  const sinLeer = lista.filter((a) => !a.leida).length;

  async function abrirAviso(a: AvisoUsuario) {
    setAbierto(false);
    if (!a.leida) {
      setLista((l) => l.map((x) => (x.id === a.id ? { ...x, leida: true } : x)));
      await repo.marcarAvisosLeidos([a.id]).catch(() => undefined);
    }
    if (a.ordenId) irA(`#/ordenes/${a.ordenId}`);
  }

  async function marcarTodos() {
    setLista((l) => l.map((x) => ({ ...x, leida: true })));
    await repo.marcarAvisosLeidos().catch(() => undefined);
  }

  return (
    <div className="rt-avisos">
      <button
        type="button"
        className="rt-avisos__boton"
        aria-expanded={abierto}
        aria-label={sinLeer > 0 ? `Avisos: ${sinLeer} sin leer` : 'Avisos: nada nuevo'}
        onClick={() => setAbierto((v) => !v)}
      >
        <span aria-hidden="true">🔔</span>
        {sinLeer > 0 ? <span className="rt-avisos__contador">{sinLeer}</span> : null}
      </button>
      {abierto ? (
        <div className="rt-avisos__panel" role="region" aria-label="Avisos">
          <div className="rt-avisos__cabecera">
            <strong>Avisos</strong>
            <button
              type="button"
              className="rt-avisos__enlace"
              onClick={marcarTodos}
              disabled={sinLeer === 0}
            >
              Marcar todos como leídos
            </button>
          </div>
          {fallo ? <p role="alert">No pudimos leer los avisos. Se reintentará solo.</p> : null}
          {lista.length === 0 ? (
            <p className="rt-fila__detalle">Todavía no hay avisos.</p>
          ) : (
            <ul>
              {lista.map((a) => (
                <li key={a.id}>
                  <button
                    type="button"
                    className={a.leida ? 'rt-aviso' : 'rt-aviso rt-aviso--nuevo'}
                    onClick={() => void abrirAviso(a)}
                  >
                    <span className="rt-aviso__titulo">{a.titulo}</span>
                    <span>{a.cuerpo}</span>
                    <span className="rt-fila__detalle">{formatearFecha(a.creadaEn)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
}
