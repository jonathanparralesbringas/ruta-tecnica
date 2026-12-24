import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';
import { CLAVE_DEMO, crearRepositorioSupabase } from '@ruta/core';
import { cargarImagenDeRed, generarPdfOrden } from '../../apps/panel/src/pdf';

/**
 * Prueba de punta a punta contra el Supabase real: crear orden, asignar, ejecutar con fotos y firma,
 * completar y generar el PDF. Gasta datos reales (deja una orden «PRUEBA E2E»), por eso no corre sola:
 *   E2E_VIVO=1 SUPABASE_URL=… SUPABASE_KEY=… npx vitest run tests/e2e
 */
const vivo = process.env.E2E_VIVO === '1';
const URL_ = process.env.SUPABASE_URL ?? '';
const KEY = process.env.SUPABASE_KEY ?? '';

// PNG de 1×1 píxel.
const PNG = Uint8Array.from(
  atob(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  ),
  (c) => c.charCodeAt(0),
);

async function sesion(rol: string): Promise<{ c: SupabaseClient; id: string; empresa: string }> {
  const c = createClient(URL_, KEY, { auth: { persistSession: false } });
  const r = await c.auth.signInWithPassword({
    email: `${rol}@demo.rutatecnica.test`,
    password: CLAVE_DEMO,
  });
  if (r.error) throw r.error;
  const id = r.data.user.id;
  const p = await c.from('perfiles').select('empresa_id').eq('id', id).single();
  return { c, id, empresa: String(p.data!.empresa_id) };
}

describe.skipIf(!vivo)('punta a punta contra Supabase real', () => {
  it('crea, asigna, ejecuta, completa y genera el PDF en menos de 5 s', async () => {
    const sup = await sesion('supervisor');
    const tec = await sesion('tecnico');
    const repo = crearRepositorioSupabase(sup.c, sup.empresa, sup.id);

    const [cliente] = await repo.listarClientes();
    const sitio = (await repo.listarSitios()).find((s) => s.clienteId === cliente!.id)!;
    const creada = await repo.crearOrden({
      clienteId: cliente!.id,
      sitioId: sitio.id,
      tecnicoId: tec.id,
      prioridad: 'normal',
      descripcion: 'PRUEBA E2E',
      programadaPara: '2027-02-01T10:00',
    });
    expect(creada.tecnicoId).toBe(tec.id);

    for (const estado of ['en_camino', 'en_ejecucion']) {
      const r = await tec.c.from('ordenes').update({ estado }).eq('id', creada.id);
      expect(r.error, estado).toBeNull();
    }
    const subir = async (nombre: string) => {
      const ruta = `${tec.empresa}/${creada.id}/${nombre}`;
      const r = await tec.c.storage
        .from('evidencias')
        .upload(ruta, PNG, { contentType: 'image/png' });
      expect(r.error, nombre).toBeNull();
      return ruta;
    };
    const foto = await subir('e2e-foto.png');
    const firma = await subir('e2e-firma.png');
    expect(
      (
        await tec.c.from('evidencias').insert({
          empresa_id: tec.empresa,
          orden_id: creada.id,
          tipo: 'foto',
          etiqueta: 'antes',
          ruta_archivo: foto,
          creada_por: tec.id,
        })
      ).error,
    ).toBeNull();
    expect(
      (
        await tec.c.from('evidencias').insert({
          empresa_id: tec.empresa,
          orden_id: creada.id,
          tipo: 'firma',
          ruta_archivo: firma,
          firmante: 'Cliente de prueba',
          creada_por: tec.id,
        })
      ).error,
    ).toBeNull();
    await tec.c
      .from('orden_materiales')
      .insert({ orden_id: creada.id, nombre: 'Cable', cantidad: 2, unidad: 'm' });
    await tec.c.from('comentarios').insert({ orden_id: creada.id, texto: 'PRUEBA E2E terminada' });
    expect(
      (await tec.c.from('ordenes').update({ estado: 'completada' }).eq('id', creada.id)).error,
    ).toBeNull();

    const detalle = await repo.obtenerOrden(creada.id);
    expect(detalle.estado).toBe('completada');
    expect(detalle.evidencias).toHaveLength(2);
    expect(detalle.comentarios).toHaveLength(1);

    const t0 = performance.now();
    const pdf = await generarPdfOrden(detalle, cargarImagenDeRed);
    expect(performance.now() - t0).toBeLessThan(5000);
    expect(pdf.size).toBeGreaterThan(3000);
    console.log(`E2E OK: orden #${detalle.numero}, PDF ${pdf.size} bytes`);
  }, 60_000);
});
