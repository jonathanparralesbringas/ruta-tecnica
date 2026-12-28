import { jsPDF } from 'jspdf';
import {
  NOMBRE_ESTADO,
  NOMBRE_ETIQUETA,
  NOMBRE_PRIORIDAD,
  NOMBRE_RESULTADO,
  describirEvento,
  describirUbicacion,
  type DetalleOrden,
  type EtiquetaFoto,
} from '@ruta/core';

/** Una imagen lista para el PDF: la dirección de datos y su tipo. */
export interface ImagenPdf {
  datos: string;
  formato: 'JPEG' | 'PNG';
}

/** Cómo se trae una imagen por su dirección; `null` si no se pudo (el PDF sigue sin ella). */
export type CargarImagen = (url: string) => Promise<ImagenPdf | null>;

const MARGEN = 15;
const ANCHO = 210;
const ALTO = 297;
const UTIL = ANCHO - MARGEN * 2;

const fecha = (iso: string) =>
  new Intl.DateTimeFormat('es-PE', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'America/Lima',
  }).format(new Date(iso));

/** Descarga una imagen del navegador y la convierte a datos. Para el PDF de verdad (en las pruebas se inyecta otra). */
/** jsPDF solo acepta PNG y JPEG: lo demás (por ejemplo, los SVG del modo de ejemplo) se dibuja y se pasa a PNG. */
async function aPng(url: string): Promise<string> {
  const img = new Image();
  img.src = url;
  await img.decode();
  const lienzo = document.createElement('canvas');
  lienzo.width = img.naturalWidth || 640;
  lienzo.height = img.naturalHeight || 480;
  const ctx = lienzo.getContext('2d');
  if (!ctx) throw new Error('Sin lienzo para convertir la imagen');
  ctx.drawImage(img, 0, 0, lienzo.width, lienzo.height);
  return lienzo.toDataURL('image/png');
}

export const cargarImagenDeRed: CargarImagen = async (url) => {
  try {
    const r = await fetch(url);
    if (!r.ok) return null;
    const blob = await r.blob();
    const datos = await new Promise<string>((ok, mal) => {
      const lector = new FileReader();
      lector.onload = () => ok(String(lector.result));
      lector.onerror = () => mal(lector.error);
      lector.readAsDataURL(blob);
    });
    if (blob.type === 'image/png') return { datos, formato: 'PNG' };
    if (blob.type === 'image/jpeg') return { datos, formato: 'JPEG' };
    return { datos: await aPng(datos), formato: 'PNG' };
  } catch {
    return null;
  }
};

/**
 * La letra del PDF solo tiene los signos de Windows-1252. Un signo ajeno (una flecha, un emoji en un comentario)
 * estropea la línea entera, así que las flechas se escriben «a» y lo demás se quita.
 */
export const paraPdf = (t: string): string =>
  t
    .replace(/\s*→\s*/g, ' a ')
    .replace(/[^\n\x20-\x7E\u00A0-\u00FF€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ]/gu, '')
    .replace(/ {2,}/g, ' ');

/**
 * El informe de la orden para entregar al cliente: datos del cliente y del sitio, el trabajo hecho (checklist,
 * materiales, notas), las fotos, la firma y el historial con fecha y hora.
 */
export async function generarPdfOrden(
  o: DetalleOrden,
  cargar: CargarImagen,
  ahora: Date = new Date(),
): Promise<Blob> {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  let y = MARGEN;

  const hoja = () => {
    doc.addPage();
    y = MARGEN;
  };
  const espacio = (alto: number) => {
    if (y + alto > ALTO - MARGEN - 8) hoja();
  };
  const texto = (
    t: string,
    opciones: {
      tam?: number;
      negrita?: boolean;
      color?: [number, number, number];
      sangria?: number;
    } = {},
  ) => {
    const { tam = 10, negrita = false, color = [30, 30, 30], sangria = 0 } = opciones;
    doc.setFont('helvetica', negrita ? 'bold' : 'normal');
    doc.setFontSize(tam);
    doc.setTextColor(...color);
    const lineas = doc.splitTextToSize(paraPdf(t), UTIL - sangria) as string[];
    const alto = tam * 0.45;
    for (const l of lineas) {
      espacio(alto);
      doc.text(l, MARGEN + sangria, y + alto * 0.8);
      y += alto + 0.8;
    }
  };
  const titulo = (t: string) => {
    espacio(14);
    y += 4;
    doc.setDrawColor(200, 90, 40);
    doc.setLineWidth(0.5);
    doc.line(MARGEN, y + 5.5, MARGEN + UTIL, y + 5.5);
    texto(t, { tam: 13, negrita: true, color: [120, 50, 20] });
    y += 2;
  };
  const campo = (etiqueta: string, valor: string | null | undefined) => {
    if (!valor) return;
    texto(`${etiqueta}: ${valor}`);
  };

  // Cabecera
  texto('Ruta Técnica', { tam: 9, color: [120, 120, 120] });
  texto(`Orden de trabajo n.º ${o.numero}`, { tam: 20, negrita: true });
  texto(`${NOMBRE_ESTADO[o.estado]} · Prioridad ${NOMBRE_PRIORIDAD[o.prioridad].toLowerCase()}`, {
    color: [90, 90, 90],
  });

  titulo('Datos del servicio');
  campo('Cliente', o.clienteNombre);
  campo('Sitio', o.sitioNombre);
  campo('Dirección', o.sitioDireccion);
  campo('Tipo de servicio', o.tipoServicioNombre);
  campo('Técnico', o.tecnicoNombre);
  campo('Programada para', fecha(o.programadaPara));
  const llegada = o.eventos.find(
    (e) => e.estadoNuevo === 'en_ejecucion' && e.tipo === 'estado_cambiado',
  );
  const cierre = o.eventos.find(
    (e) => e.estadoNuevo === 'completada' && e.tipo === 'estado_cambiado',
  );
  campo('Inicio del trabajo', llegada ? fecha(llegada.ocurrioEn ?? llegada.creadoEn) : null);
  campo('Fin del trabajo', cierre ? fecha(cierre.ocurrioEn ?? cierre.creadoEn) : null);
  campo('Descripción', o.descripcion);
  campo('Indicaciones', o.observaciones);

  if (o.pasos.length > 0) {
    titulo('Checklist');
    for (const p of o.pasos) {
      texto(
        `${p.descripcion}${p.obligatorio ? '' : ' (opcional)'} — ${NOMBRE_RESULTADO[p.resultado]}`,
      );
      if (p.observacion) texto(p.observacion, { sangria: 5, color: [90, 90, 90] });
    }
  }

  if (o.materiales.length > 0) {
    titulo('Materiales usados');
    for (const m of o.materiales)
      texto(`${m.nombre} · ${m.cantidad}${m.unidad ? ` ${m.unidad}` : ''}`);
  }

  if (o.notasTecnico) {
    titulo('Notas del técnico');
    texto(o.notasTecnico);
  }

  if (o.incidentes.length > 0) {
    titulo('Incidentes reportados');
    for (const i of o.incidentes) {
      texto(`${i.motivo}`);
      texto(
        `${fecha(i.creadoEn)}${i.creadoPorNombre ? ` · ${i.creadoPorNombre}` : ''}${i.resueltoEn ? ` · atendido ${fecha(i.resueltoEn)}` : ' · pendiente'}`,
        { sangria: 5, color: [90, 90, 90], tam: 9 },
      );
    }
  }

  // Fotos, agrupadas por etiqueta, dos por fila
  const fotos = o.evidencias.filter((e) => e.tipo === 'foto');
  if (fotos.length > 0) {
    // El título, la etiqueta y la primera fila van juntos: no se deja un rótulo solo al pie de la hoja.
    const ALTO_FILA = 77;
    espacio(14 + 6 + ALTO_FILA);
    titulo('Fotos');
    const etiquetas: EtiquetaFoto[] = ['antes', 'durante', 'despues'];
    const lado = (UTIL - 6) / 2;
    for (const et of etiquetas) {
      const delGrupo = fotos.filter((f) => f.etiqueta === et);
      if (delGrupo.length === 0) continue;
      espacio(6 + ALTO_FILA);
      texto(NOMBRE_ETIQUETA[et], { negrita: true });
      for (let i = 0; i < delGrupo.length; i += 2) {
        const fila = await Promise.all(delGrupo.slice(i, i + 2).map((f) => cargar(f.url)));
        const medidas = fila.map((img) => {
          if (!img) return { w: lado, h: 12 };
          const p = doc.getImageProperties(img.datos);
          const w = Math.min(lado, (p.width / p.height) * 70);
          return { w, h: w * (p.height / p.width) };
        });
        const alto = Math.max(...medidas.map((m) => m.h)) + 7;
        espacio(alto);
        fila.forEach((img, k) => {
          const x = MARGEN + k * (lado + 6);
          if (img) doc.addImage(img.datos, img.formato, x, y, medidas[k]!.w, medidas[k]!.h);
          else {
            doc.setFontSize(8);
            doc.setTextColor(150, 150, 150);
            doc.text('(foto no disponible)', x, y + 6);
          }
          const f = delGrupo[i + k]!;
          doc.setFontSize(8);
          doc.setTextColor(110, 110, 110);
          doc.text(fecha(f.tomadaEn), x, y + medidas[k]!.h + 4);
        });
        y += alto;
      }
    }
  }

  const firma = o.evidencias.find((e) => e.tipo === 'firma');
  if (firma || o.motivoSinFirma) {
    titulo('Conformidad del cliente');
    if (firma) {
      const img = await cargar(firma.url);
      texto(`Firmó ${firma.firmante ?? 'el cliente'} · ${fecha(firma.tomadaEn)}`);
      if (img) {
        const p = doc.getImageProperties(img.datos);
        const w = Math.min(80, (p.width / p.height) * 35);
        const h = w * (p.height / p.width);
        espacio(h + 3);
        doc.addImage(img.datos, img.formato, MARGEN, y, w, h);
        y += h + 3;
      }
    } else {
      texto(`Se completó sin firma. Motivo: ${o.motivoSinFirma}`);
    }
  }

  if (o.comentarios.length > 0) {
    titulo('Comentarios');
    for (const c of o.comentarios) {
      texto(`${c.autorNombre ?? 'Alguien'} · ${fecha(c.creadoEn)}`, {
        tam: 9,
        color: [90, 90, 90],
      });
      texto(c.texto, { sangria: 5 });
    }
  }

  titulo('Historial');
  for (const e of o.eventos) {
    texto(
      `${fecha(e.ocurrioEn ?? e.creadoEn)} · ${describirEvento(e)}${e.usuarioNombre ? ` (${e.usuarioNombre})` : ''}`,
      { tam: 9 },
    );
    const u = describirUbicacion(e);
    if (u) texto(u.texto, { tam: 9, sangria: 5, color: u.alerta ? [163, 43, 34] : [90, 90, 90] });
  }

  // Pie con número de página en todas las hojas
  const paginas = doc.getNumberOfPages();
  for (let i = 1; i <= paginas; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(140, 140, 140);
    doc.text(`Orden n.º ${o.numero} · generado el ${fecha(ahora.toISOString())}`, MARGEN, ALTO - 8);
    doc.text(`Página ${i} de ${paginas}`, ANCHO - MARGEN, ALTO - 8, { align: 'right' });
  }
  return doc.output('blob');
}

/** Nombre del archivo: «orden-12-torre-centro.pdf». */
export function nombreArchivoPdf(o: Pick<DetalleOrden, 'numero' | 'clienteNombre'>): string {
  const limpio = o.clienteNombre
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);
  return `orden-${o.numero}${limpio ? `-${limpio}` : ''}.pdf`;
}
