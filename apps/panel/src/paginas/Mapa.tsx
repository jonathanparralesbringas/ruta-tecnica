import { useEffect, useRef, useState } from 'react';
import { NOMBRE_ESTADO, type EstadoOrden, type MapaDia, type RepositorioDatos } from '@ruta/core';
import { Field } from '@ruta/ui';
import { useCarga } from '../carga';
import { Encabezado, Estado, formatearFecha, Vacio } from '../componentes';

/** Color de cada estado en el mapa (los mismos tonos que las etiquetas del panel). */
export const COLOR_ESTADO: Record<EstadoOrden, string> = {
  pendiente: '#8a7f72',
  asignada: '#b8860b',
  en_camino: '#2f6f9f',
  en_ejecucion: '#c8501e',
  completada: '#3d7a4a',
  cancelada: '#a32b22',
};

const aDia = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Dibuja el mapa con Leaflet. Se carga solo al abrir esta página para no engordar el resto del panel. */
function MapaLeaflet({ datos }: { datos: MapaDia }) {
  const caja = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = caja.current;
    if (!el) return;
    let cerrar = () => {};
    let vivo = true;
    void (async () => {
      const L = (await import('leaflet')).default;
      await import('leaflet/dist/leaflet.css');
      if (!vivo || !caja.current) return;
      const mapa = L.map(caja.current, { scrollWheelZoom: true });
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '© OpenStreetMap',
      }).addTo(mapa);
      const puntos: [number, number][] = [];
      for (const o of datos.ordenes) {
        const p: [number, number] = [o.latitud, o.longitud];
        puntos.push(p);
        L.circleMarker(p, {
          radius: 9,
          color: '#2b2622',
          weight: 1.5,
          fillColor: COLOR_ESTADO[o.estado],
          fillOpacity: 0.95,
        })
          .bindPopup(
            `<strong>Orden #${o.numero}</strong><br>${esc(o.cliente)} · ${esc(o.sitio)}<br>${NOMBRE_ESTADO[o.estado]}${o.tecnico ? ` · ${esc(o.tecnico)}` : ''}<br><a href="#/ordenes/${encodeURIComponent(o.id)}">Abrir orden</a>`,
          )
          .addTo(mapa);
      }
      for (const t of datos.tecnicos) {
        const p: [number, number] = [t.latitud, t.longitud];
        puntos.push(p);
        L.marker(p, {
          icon: L.divIcon({
            className: 'rt-mapa__tecnico',
            html: `<span>${esc(t.nombre.slice(0, 1).toUpperCase())}</span>`,
            iconSize: [28, 28],
          }),
        })
          .bindPopup(
            `<strong>${esc(t.nombre)}</strong><br>Última ubicación: ${esc(formatearFecha(t.cuando))}<br>Orden #${t.ordenNumero}`,
          )
          .addTo(mapa);
      }
      if (puntos.length === 1) mapa.setView(puntos[0]!, 15);
      else mapa.fitBounds(puntos, { padding: [30, 30] });
      cerrar = () => mapa.remove();
    })();
    return () => {
      vivo = false;
      cerrar();
    };
  }, [datos]);
  return (
    <div
      ref={caja}
      className="rt-mapa"
      role="img"
      aria-label="Mapa de órdenes y técnicos del día"
    />
  );
}

const esc = (t: string) =>
  t.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );

export function Mapa({ repo }: { repo: RepositorioDatos }) {
  const [dia, setDia] = useState(() => aDia(new Date()));
  const carga = useCarga(() => repo.mapaDelDia(dia), [repo, dia]);

  return (
    <section className="rt-pagina">
      <Encabezado titulo="Mapa del día" />
      <div className="rt-filtros">
        <Field
          etiqueta="Día"
          type="date"
          value={dia}
          onChange={(e) => e.target.value && setDia(e.target.value)}
        />
      </div>
      <Estado carga={carga}>
        {(m) =>
          m.ordenes.length === 0 && m.tecnicos.length === 0 ? (
            <Vacio titulo="Nada que mostrar este día">
              {m.sinCoordenadas > 0
                ? `Hay ${m.sinCoordenadas} ${m.sinCoordenadas === 1 ? 'orden' : 'órdenes'}, pero sus sitios no tienen ubicación. Agrégala en Clientes y sitios.`
                : 'No hay órdenes programadas ni ubicaciones de técnicos para este día.'}
            </Vacio>
          ) : (
            <>
              <ul className="rt-leyenda" aria-label="Colores por estado">
                {(Object.keys(COLOR_ESTADO) as EstadoOrden[]).map((e) => (
                  <li key={e}>
                    <span className="rt-leyenda__punto" style={{ background: COLOR_ESTADO[e] }} />
                    {NOMBRE_ESTADO[e]}
                  </li>
                ))}
                <li>
                  <span className="rt-leyenda__tecnico">T</span>Técnico (última ubicación)
                </li>
              </ul>
              {m.sinCoordenadas > 0 ? (
                <p className="rt-fila__detalle" role="status">
                  {m.sinCoordenadas} {m.sinCoordenadas === 1 ? 'orden no sale' : 'órdenes no salen'}{' '}
                  en el mapa porque su sitio no tiene ubicación.
                </p>
              ) : null}
              <MapaLeaflet datos={m} />
              <ul className="rt-lista" aria-label="Órdenes del día">
                {m.ordenes.map((o) => (
                  <li key={o.id} className="rt-fila">
                    <div className="rt-fila__texto">
                      <a className="rt-fila__titulo" href={`#/ordenes/${encodeURIComponent(o.id)}`}>
                        #{o.numero} · {o.cliente}
                      </a>
                      <span className="rt-fila__detalle">
                        {o.sitio} · {NOMBRE_ESTADO[o.estado]} · {o.tecnico ?? 'Sin técnico'}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )
        }
      </Estado>
    </section>
  );
}
