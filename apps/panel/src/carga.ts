import { useCallback, useEffect, useRef, useState } from 'react';
import { ErrorDatos } from '@ruta/core';

export function mensajeDe(e: unknown): string {
  return e instanceof ErrorDatos ? e.message : 'Algo salió mal. Inténtalo de nuevo.';
}
export function camposDe(e: unknown): Record<string, string> {
  return e instanceof ErrorDatos ? e.campos : {};
}

export interface Carga<T> {
  datos: T | null;
  cargando: boolean;
  error: string | null;
  recargar(): void;
}

/** Ejecuta una lectura al montar (y cada vez que cambia `dependencias`), sin pisar respuestas viejas. */
export function useCarga<T>(leer: () => Promise<T>, dependencias: readonly unknown[]): Carga<T> {
  const [estado, setEstado] = useState<{
    datos: T | null;
    cargando: boolean;
    error: string | null;
  }>({
    datos: null,
    cargando: true,
    error: null,
  });
  const [version, setVersion] = useState(0);
  const turno = useRef(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const leerEstable = useCallback(leer, dependencias);

  useEffect(() => {
    const mio = ++turno.current;
    setEstado((e) => ({ ...e, cargando: true, error: null }));
    leerEstable().then(
      (datos) => mio === turno.current && setEstado({ datos, cargando: false, error: null }),
      (e: unknown) =>
        mio === turno.current && setEstado({ datos: null, cargando: false, error: mensajeDe(e) }),
    );
  }, [leerEstable, version]);

  return { ...estado, recargar: () => setVersion((v) => v + 1) };
}
