// Función de borde de Supabase: crea un usuario (cuenta + perfil) para un administrador.
// Necesita la llave de servicio, que NUNCA debe estar en el navegador: por eso vive aquí.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { generarClaveTemporal, manejar } from './logica.ts';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });

  const admin = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    {
      auth: { persistSession: false, autoRefreshToken: false },
    },
  );

  let cuerpo: unknown = null;
  try {
    cuerpo = await req.json();
  } catch {
    /* cuerpo vacío o inválido: la lógica lo trata como datos faltantes */
  }

  const r = await manejar(
    { metodo: req.method, autorizacion: req.headers.get('Authorization'), cuerpo },
    {
      async autenticar(token) {
        const { data, error } = await admin.auth.getUser(token);
        return error || !data.user ? null : data.user.id;
      },
      async leerPerfil(id) {
        const { data } = await admin
          .from('perfiles')
          .select('empresa_id, rol, activo')
          .eq('id', id)
          .maybeSingle();
        return data;
      },
      async crearCuenta(correo, clave) {
        const { data, error } = await admin.auth.admin.createUser({
          email: correo,
          password: clave,
          email_confirm: true,
        });
        if (error || !data.user) {
          return {
            error: /already|registered|exists/i.test(error?.message ?? '') ? 'duplicado' : 'otro',
          };
        }
        return { id: data.user.id };
      },
      async guardarPerfil(perfil) {
        const { data, error } = await admin
          .from('perfiles')
          .insert(perfil)
          .select('id, nombre_completo, correo, rol, activo')
          .single();
        return error ? null : data;
      },
      async borrarCuenta(id) {
        await admin.auth.admin.deleteUser(id);
      },
      generarClave: () => generarClaveTemporal(),
    },
  );
  return new Response(JSON.stringify(r.cuerpo), {
    status: r.status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });
});
