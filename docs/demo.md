# Demostración

## Datos de ejemplo

`supabase/seed.sql` crea una empresa ficticia lista para mostrar: 5 clientes, 7 sitios (uno sin coordenadas, a propósito), 4 tipos de servicio con checklist y **10 órdenes en todos los estados** (completadas, en ejecución, asignadas, pendientes y una cancelada) con bitácora, materiales, un incidente atendido y comentarios. Las fechas son relativas a hoy, así la agenda siempre se ve viva.

1. `SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… DEMO_PASSWORD=… node scripts/seed-demo-users.mjs` (crea los tres usuarios). La contraseña la eliges tú, de 12 caracteres o más; el script rechaza la del modo de ejemplo porque es pública.
2. Pega `supabase/seed.sql` en el editor SQL de Supabase y ejecútalo. Se puede correr otra vez: si ya están los datos, no hace nada.
3. `tests/db/seed_demo.test.ts` comprueba que el script produce justo lo anterior.

Las fotos y firmas no se siembran: se toman con el teléfono, que es lo que se quiere mostrar.

## Video (2:20)

[Ver el video](https://github.com/JonanParrals/JonanParrals/blob/main/videos/Ruta-Tecnica.mp4). Sigue una orden de principio a fin: la supervisora la crea, el técnico la hace (parte de ella sin internet), se envía sola al volver la señal y se revisa en el panel.

Cómo está hecho:

- **Panel:** grabado en Chrome en el modo de ejemplo.
- **App:** no es la grabación de un teléfono. Las pantallas, los modelos y la cola sin conexión son los de la app, ejecutados en la computadora con Robolectric; el servidor, las fotos y los datos son ficticios.
- **Voz:** sintética.

## Panel en línea

Está en <https://ruta-tecnica.vercel.app>, en modo de ejemplo: no se conecta a Supabase y cada visita empieza con los mismos datos ficticios.

Se sube a mano: construye el panel con `VITE_MODO_DEMO=1` y arrastra a Vercel un ZIP con el contenido de `apps/panel/dist`. `vercel.json` queda listo por si algún día se conecta el repositorio.
