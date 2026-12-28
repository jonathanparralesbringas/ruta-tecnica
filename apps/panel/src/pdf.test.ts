import { describe, expect, it } from 'vitest';
import { USUARIOS_DEMO, crearRepositorioDemo, type DetalleOrden } from '@ruta/core';
import { generarPdfOrden, nombreArchivoPdf, paraPdf, type CargarImagen } from './pdf';

// PNG de 1×1 píxel.
const PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

async function detalle(id: string): Promise<DetalleOrden> {
  const u = USUARIOS_DEMO.find((x) => x.perfil.rol === 'supervisor')!;
  const sesion = { userId: u.userId, email: u.email, perfil: u.perfil };
  return crearRepositorioDemo(sesion).obtenerOrden(id);
}

const texto = async (b: Blob) =>
  new TextDecoder('latin1').decode(new Uint8Array(await b.arrayBuffer()));

describe('PDF de la orden', () => {
  it('genera un PDF válido de la orden completada, con fotos y firma, en menos de 5 segundos', async () => {
    const o = await detalle('o3');
    const pedidas: string[] = [];
    const cargar: CargarImagen = async (url) => {
      pedidas.push(url);
      return { datos: PNG, formato: 'PNG' };
    };
    const t0 = performance.now();
    const pdf = await generarPdfOrden(o, cargar, new Date('2027-01-05T15:00:00Z'));
    expect(performance.now() - t0).toBeLessThan(5000);
    expect(pdf.type).toBe('application/pdf');
    const crudo = await texto(pdf);
    expect(crudo.startsWith('%PDF-')).toBe(true);
    expect(pedidas.length).toBe(o.evidencias.length);
    expect(pdf.size).toBeGreaterThan(3000);
  });

  it('sigue sin la imagen si no se pudo bajar y no se cae', async () => {
    const o = await detalle('o3');
    const pdf = await generarPdfOrden(o, async () => null);
    expect((await texto(pdf)).startsWith('%PDF-')).toBe(true);
  });

  it('una orden sin nada en campo también sale', async () => {
    const o = await detalle('o1');
    const pdf = await generarPdfOrden(o, async () => null);
    expect(pdf.size).toBeGreaterThan(1000);
  });

  it('los signos que la letra del PDF no tiene no estropean la línea', async () => {
    expect(paraPdf('Estado: Asignada → En camino')).toBe('Estado: Asignada a En camino');
    expect(paraPdf('Listo 👍 «18 °C» — señal, ñandú…')).toBe('Listo «18 °C» — señal, ñandú…');
    // Una línea con signos ajenos se guarda con dos bytes por letra; en el informe no debe quedar ninguna.
    const pdf = await generarPdfOrden(await detalle('o3'), async () => null);
    expect(await texto(pdf)).toContain('Estado: En camino a En ejecuci');
  });

  it('el nombre del archivo es limpio', () => {
    expect(nombreArchivoPdf({ numero: 12, clienteNombre: 'Clínica  Sol & Mar S.A.' })).toBe(
      'orden-12-clinica-sol-mar-s-a.pdf',
    );
    expect(nombreArchivoPdf({ numero: 3, clienteNombre: '***' })).toBe('orden-3.pdf');
  });
});
