-- Ruta Técnica · datos de demostración (todo ficticio).
-- Requisito: haber creado los tres usuarios con `node scripts/seed-demo-users.mjs` (o tener usuarios con esos correos).
-- Uso: pegar en el editor SQL de Supabase (o `psql -f supabase/seed.sql`). Se puede ejecutar más de una vez:
-- si los datos ya están, no hace nada. Las fechas son relativas a hoy (hora de Lima), así la agenda siempre se ve viva.
-- Las fotos y firmas no se siembran: se toman desde el teléfono, que es justo lo que se quiere mostrar.

create or replace function pg_temp.cuando(dias int, hora numeric) returns timestamptz
language sql as $$
  select (date_trunc('day', now() at time zone 'America/Lima') + dias * interval '1 day' + hora * interval '1 hour')
         at time zone 'America/Lima'
$$;

do $$
declare
  v_admin uuid; v_super uuid; v_tec uuid; v_emp uuid;
  c1 uuid; c2 uuid; c3 uuid; c4 uuid; c5 uuid;
  s1 uuid; s2 uuid; s3 uuid; s4 uuid; s5 uuid; s6 uuid; s7 uuid;
  t_mant uuid; t_inst uuid; t_aire uuid; t_asc uuid;
  o uuid;
begin
  select id into v_admin from auth.users where email = 'admin@demo.rutatecnica.test';
  select id into v_super from auth.users where email = 'supervisor@demo.rutatecnica.test';
  select id into v_tec from auth.users where email = 'tecnico@demo.rutatecnica.test';
  if v_admin is null or v_super is null or v_tec is null then
    raise exception 'Faltan los usuarios demo. Crea primero con: node scripts/seed-demo-users.mjs';
  end if;
  select empresa_id into v_emp from public.perfiles where id = v_admin;

  if exists (select 1 from public.clientes where empresa_id = v_emp and nombre = 'Clínica San Felipe') then
    raise notice 'Los datos de demostración ya estaban: no se hizo nada.';
    return;
  end if;

  -- ---------------------------------------------------------------- catálogos
  insert into public.tipos_servicio (empresa_id, nombre) values (v_emp, 'Mantenimiento preventivo') returning id into t_mant;
  insert into public.tipos_servicio (empresa_id, nombre) values (v_emp, 'Instalación de internet') returning id into t_inst;
  insert into public.tipos_servicio (empresa_id, nombre) values (v_emp, 'Reparación de aire acondicionado') returning id into t_aire;
  insert into public.tipos_servicio (empresa_id, nombre) values (v_emp, 'Inspección de ascensor') returning id into t_asc;
  insert into public.tipo_servicio_pasos (tipo_servicio_id, orden, descripcion, obligatorio) values
    (t_mant, 1, 'Revisar el estado general del equipo', true),
    (t_mant, 2, 'Limpiar filtros y componentes', true),
    (t_mant, 3, 'Medir y anotar valores de funcionamiento', true),
    (t_mant, 4, 'Dejar el área ordenada', false),
    (t_inst, 1, 'Verificar el punto de instalación con el cliente', true),
    (t_inst, 2, 'Tender y fijar el cableado', true),
    (t_inst, 3, 'Configurar el equipo y probar velocidad', true),
    (t_inst, 4, 'Explicar el uso al cliente', false),
    (t_aire, 1, 'Diagnosticar la falla', true),
    (t_aire, 2, 'Revisar presión de gas y fugas', true),
    (t_aire, 3, 'Reparar o reemplazar la pieza', true),
    (t_aire, 4, 'Probar el enfriamiento 10 minutos', true),
    (t_aire, 5, 'Limpiar el área de trabajo', false),
    (t_asc, 1, 'Revisar puertas y sensores', true),
    (t_asc, 2, 'Probar frenos y paradas de emergencia', true),
    (t_asc, 3, 'Lubricar guías y revisar cables', true),
    (t_asc, 4, 'Firmar el registro de inspección', true);

  insert into public.clientes (empresa_id, nombre, telefono) values (v_emp, 'Clínica San Felipe', '01 555 0101') returning id into c1;
  insert into public.clientes (empresa_id, nombre, telefono) values (v_emp, 'Edificio Torre Miraflores', '01 555 0102') returning id into c2;
  insert into public.clientes (empresa_id, nombre, telefono) values (v_emp, 'Colegio Los Pinos', '01 555 0103') returning id into c3;
  insert into public.clientes (empresa_id, nombre, telefono) values (v_emp, 'Supermercado La Esquina', '01 555 0104') returning id into c4;
  insert into public.clientes (empresa_id, nombre, telefono) values (v_emp, 'Hotel Costa Azul', '01 555 0105') returning id into c5;

  insert into public.sitios (empresa_id, cliente_id, nombre, direccion, latitud, longitud, contacto_nombre, contacto_telefono)
    values (v_emp, c1, 'Sede principal', 'Av. Gregorio Escobedo 650, Jesús María', -12.0702, -77.0507, 'Marta Rojas', '999 111 001') returning id into s1;
  insert into public.sitios (empresa_id, cliente_id, nombre, direccion, latitud, longitud, contacto_nombre, contacto_telefono)
    values (v_emp, c2, 'Torre A', 'Av. Larco 1150, Miraflores', -12.1219, -77.0297, 'Julio Vega', '999 111 002') returning id into s2;
  insert into public.sitios (empresa_id, cliente_id, nombre, direccion, latitud, longitud, contacto_nombre, contacto_telefono)
    values (v_emp, c3, 'Local principal', 'Jr. Los Pinos 450, San Miguel', -12.0771, -77.0867, 'Rosa Quispe', '999 111 003') returning id into s3;
  insert into public.sitios (empresa_id, cliente_id, nombre, direccion, latitud, longitud, contacto_nombre, contacto_telefono)
    values (v_emp, c4, 'Tienda Surco', 'Av. Primavera 2100, Santiago de Surco', -12.1103, -76.9917, 'Pedro Salas', '999 111 004') returning id into s4;
  insert into public.sitios (empresa_id, cliente_id, nombre, direccion, latitud, longitud, contacto_nombre, contacto_telefono)
    values (v_emp, c4, 'Tienda Callao', 'Av. Sáenz Peña 300, Callao', -12.0566, -77.1181, 'Ana Torres', '999 111 005') returning id into s5;
  insert into public.sitios (empresa_id, cliente_id, nombre, direccion, latitud, longitud, contacto_nombre, contacto_telefono)
    values (v_emp, c5, 'Edificio principal', 'Malecón de la Reserva 615, Miraflores', -12.1269, -77.0314, 'Sofía Luna', '999 111 006') returning id into s6;
  -- este sitio no tiene coordenadas a propósito: así se ve cómo el mapa lo avisa
  insert into public.sitios (empresa_id, cliente_id, nombre, direccion, contacto_nombre, contacto_telefono)
    values (v_emp, c1, 'Consultorios Anexo', 'Calle Los Cedros 120, Jesús María', 'Luis Ramos', '999 111 007') returning id into s7;

  -- ---------------------------------------------------------------- órdenes (cada quien hace lo suyo, como en la vida real)
  perform set_config('request.jwt.claim.sub', v_super::text, false);

  -- 1. Completada hoy a tiempo
  o := public.crear_orden(c1, s1, t_mant, v_tec, 'normal', 'Mantenimiento mensual del sistema de climatización', pg_temp.cuando(0, 7));
  perform set_config('request.jwt.claim.sub', v_tec::text, false);
  update public.ordenes set estado = 'en_camino' where id = o;
  update public.ordenes set estado = 'en_ejecucion' where id = o;
  update public.orden_pasos set resultado = 'hecho' where orden_id = o;
  insert into public.orden_materiales (orden_id, nombre, cantidad, unidad) values (o, 'Filtro de aire', 4, 'u'), (o, 'Limpiador de serpentín', 1, 'l');
  update public.ordenes set notas_tecnico = 'Equipos en buen estado. Se cambiaron los filtros de las 4 unidades.',
    motivo_sin_firma = 'La administradora no estaba en el local al terminar' where id = o;
  update public.ordenes set estado = 'completada' where id = o;

  -- 2. Completada hoy a tiempo, con un problema reportado y ya atendido
  perform set_config('request.jwt.claim.sub', v_super::text, false);
  o := public.crear_orden(c2, s2, t_inst, v_tec, 'alta', 'Instalar punto de red para recepción', pg_temp.cuando(0, 8.5));
  perform set_config('request.jwt.claim.sub', v_tec::text, false);
  update public.ordenes set estado = 'en_camino' where id = o;
  update public.ordenes set estado = 'en_ejecucion' where id = o;
  insert into public.incidentes (orden_id, motivo) values (o, 'El ducto estaba obstruido; se pasó el cable por el techo falso');
  update public.orden_pasos set resultado = 'hecho' where orden_id = o;
  insert into public.orden_materiales (orden_id, nombre, cantidad, unidad) values (o, 'Cable UTP cat 6', 35, 'm'), (o, 'Conector RJ45', 2, 'u');
  update public.ordenes set notas_tecnico = 'Velocidad medida: 480 Mbps. Punto etiquetado como R-12.', motivo_sin_firma = 'El cliente pidió firmar luego por correo' where id = o;
  update public.ordenes set estado = 'completada' where id = o;
  perform set_config('request.jwt.claim.sub', v_super::text, false);
  update public.incidentes set resuelto_en = now() where orden_id = o;
  insert into public.comentarios (orden_id, texto) values (o, 'Gracias. Avisé al cliente del cambio de ruta.');

  -- 3. Completada hoy pero era de ayer (cuenta como fuera de fecha en el tablero)
  o := public.crear_orden(c3, s3, t_aire, v_tec, 'urgente', 'Aire acondicionado de la sala de profesores no enfría', pg_temp.cuando(-1, 15));
  perform set_config('request.jwt.claim.sub', v_tec::text, false);
  update public.ordenes set estado = 'en_camino' where id = o;
  update public.ordenes set estado = 'en_ejecucion' where id = o;
  update public.orden_pasos set resultado = 'hecho' where orden_id = o;
  insert into public.orden_materiales (orden_id, nombre, cantidad, unidad) values (o, 'Gas refrigerante R410A', 1.5, 'kg');
  update public.ordenes set notas_tecnico = 'Había una fuga pequeña en la unión; se soldó y se recargó el gas.', motivo_sin_firma = 'La directora estaba en una reunión' where id = o;
  update public.ordenes set estado = 'completada' where id = o;

  -- 4. Cancelada
  perform set_config('request.jwt.claim.sub', v_super::text, false);
  o := public.crear_orden(c4, s4, t_asc, null, 'baja', 'Inspección de montacargas', pg_temp.cuando(-1, 10));
  perform public.cancelar_orden(o, 'El cliente reprogramó la inspección para el próximo mes');

  -- 5. En ejecución ahora, con conversación
  o := public.crear_orden(c5, s6, t_mant, v_tec, 'normal', 'Mantenimiento de bombas del edificio', pg_temp.cuando(0, 10));
  perform set_config('request.jwt.claim.sub', v_tec::text, false);
  update public.ordenes set estado = 'en_camino' where id = o;
  update public.ordenes set estado = 'en_ejecucion' where id = o;
  update public.orden_pasos set resultado = 'hecho' where orden_id = o and orden <= 2;
  insert into public.comentarios (orden_id, texto) values (o, 'Llegué. Piden que no se corte el agua antes de las 12.');
  perform set_config('request.jwt.claim.sub', v_super::text, false);
  insert into public.comentarios (orden_id, texto) values (o, 'Entendido, empieza por la bomba 2 y deja la 1 para después de las 12.');

  -- 6 a 8. Asignadas, para que el técnico las vea en su agenda
  o := public.crear_orden(c1, s7, t_aire, v_tec, 'normal', 'Revisión de aire acondicionado del consultorio 3', pg_temp.cuando(0, 14));
  o := public.crear_orden(c4, s5, t_inst, v_tec, 'alta', 'Instalar punto de cobro adicional', pg_temp.cuando(0, 16.5));
  o := public.crear_orden(c2, s2, t_asc, v_tec, 'normal', 'Inspección mensual del ascensor B', pg_temp.cuando(1, 9));

  -- 9 y 10. Pendientes, sin técnico: el supervisor las asignará
  o := public.crear_orden(c3, s3, t_mant, null, 'normal', 'Mantenimiento de aulas del segundo piso', pg_temp.cuando(1, 11));
  o := public.crear_orden(c5, s6, t_aire, null, 'urgente', 'Aire de la suite presidencial no enciende', pg_temp.cuando(2, 9));

  perform set_config('request.jwt.claim.sub', '', false);
  raise notice 'Datos de demostración creados: 5 clientes, 7 sitios, 4 tipos de servicio y 10 órdenes.';
end $$;
