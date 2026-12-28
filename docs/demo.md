# Demostración

## Datos de ejemplo

`supabase/seed.sql` crea una empresa ficticia lista para mostrar: 5 clientes, 7 sitios (uno sin coordenadas, a propósito), 4 tipos de servicio con checklist y **10 órdenes en todos los estados** (completadas, en ejecución, asignadas, pendientes y una cancelada) con bitácora, materiales, un incidente atendido y comentarios. Las fechas son relativas a hoy, así la agenda siempre se ve viva.

1. `SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… DEMO_PASSWORD=… node scripts/seed-demo-users.mjs` (crea los tres usuarios). La contraseña la eliges tú, de 12 caracteres o más; el script rechaza la del modo de ejemplo porque es pública.
2. Pega `supabase/seed.sql` en el editor SQL de Supabase y ejecútalo. Se puede correr otra vez: si ya están los datos, no hace nada.
3. `tests/db/seed_demo.test.ts` comprueba que el script produce justo lo anterior.

Las fotos y firmas no se siembran: se toman con el teléfono, que es lo que se quiere mostrar.

## Guion del video (3 a 4 minutos)

| Tiempo    | Dispositivo | Qué se muestra                                                                                                     |
| --------- | ----------- | ------------------------------------------------------------------------------------------------------------------ |
| 0:00–0:20 | Panel       | Presentación: el problema (órdenes en papel y WhatsApp) y las dos herramientas                                     |
| 0:20–0:50 | Panel       | Supervisor entra, crea una orden y se la asigna al técnico                                                         |
| 0:50–1:20 | Teléfono    | El técnico recibe el aviso, abre su agenda y pulsa «Salí hacia el sitio» y «Llegué e inicio el trabajo»            |
| 1:20–2:10 | Teléfono    | Checklist, dos fotos, material, notas y firma en pantalla                                                          |
| 2:10–2:50 | Teléfono    | **Modo avión**: termina la orden sin internet, se ve «Sin conexión · 1 por enviar»; apaga el modo avión y se envía |
| 2:50–3:30 | Panel       | La orden completada: fotos, firma, ubicación, historial; descarga el PDF                                           |
| 3:30–4:00 | Panel       | Tablero y mapa del día; cierre                                                                                     |

Grábalo con la grabación de pantalla del teléfono y la del navegador (Win+G en Windows). No hace falta editar mucho: tres cortes y una voz clara.
