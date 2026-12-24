// Crea una empresa de ejemplo y tres usuarios (técnico, supervisor, administrador) en TU proyecto de Supabase.
// Uso:  SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/seed-demo-users.mjs
// La llave de servicio da control total: úsala solo en tu equipo, nunca en las apps ni en el repositorio.
import { createClient } from '@supabase/supabase-js';

const url = process.env.SUPABASE_URL;
const llave = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !llave) {
  console.error('Faltan SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY.');
  process.exit(1);
}

const CLAVE = process.env.DEMO_PASSWORD ?? 'Demo-2026!';
const admin = createClient(url, llave, { auth: { persistSession: false } });

const { data: empresa, error: e1 } = await admin
  .from('empresas')
  .insert({ nombre: 'Servicios Técnicos Demo' })
  .select('id')
  .single();
if (e1) throw e1;

const usuarios = [
  ['tecnico@demo.rutatecnica.test', 'Carlos Mendoza', 'tecnico'],
  ['supervisor@demo.rutatecnica.test', 'Lucía Paredes', 'supervisor'],
  ['admin@demo.rutatecnica.test', 'Marco Quispe', 'admin'],
];

for (const [email, nombre, rol] of usuarios) {
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password: CLAVE,
    email_confirm: true,
  });
  if (error) throw error;
  const { error: ep } = await admin
    .from('perfiles')
    .insert({ id: data.user.id, empresa_id: empresa.id, nombre_completo: nombre, rol });
  if (ep) throw ep;
  console.log(`Creado ${rol}: ${email}`);
}
