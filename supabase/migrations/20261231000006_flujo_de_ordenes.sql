-- Ruta Técnica · Órdenes de principio a fin (Sprint 4: US-011, US-012, US-013, US-016)
--
-- 1. Observaciones del supervisor en la orden (US-016).
-- 2. Flujo de estados con transiciones válidas, hora de cierre automática y bitácora
--    automática de quién, cuándo y desde dónde cambió algo (US-012).
-- 3. Asignar / reasignar / cancelar como operaciones atómicas (US-011).
-- 4. Búsqueda con filtros y paginación (US-013).
-- La seguridad sigue siendo RLS: todo corre con los permisos de quien llama (SECURITY INVOKER).

alter table public.ordenes add column observaciones text;

-- ---------------------------------------------------------------- transiciones válidas
-- Avanzar en campo lo puede hacer el técnico (o un supervisor). Retroceder, reasignar y cancelar,
-- solo supervisor/admin. «Completada» y «Cancelada» son finales.
create or replace function public.transicion_permitida(
  p_de public.estado_orden, p_a public.estado_orden, p_rol public.rol_usuario
) returns boolean
language sql immutable
as $$
  select case
    when (p_de, p_a) in (('asignada', 'en_camino'), ('en_camino', 'en_ejecucion'), ('en_ejecucion', 'completada'))
      then p_rol is not null
    when p_rol in ('supervisor', 'admin')
      then (p_de, p_a) in (
        ('pendiente', 'asignada'), ('pendiente', 'cancelada'),
        ('asignada', 'pendiente'), ('asignada', 'cancelada'),
        ('en_camino', 'asignada'), ('en_camino', 'cancelada'),
        ('en_ejecucion', 'asignada'), ('en_ejecucion', 'cancelada'))
    else false
  end
$$;

-- Valida el cambio de estado y fija la hora de cierre. Quien llama sin sesión de usuario
-- (migraciones, mantenimiento con la llave de servicio) no pasa por esta validación.
create or replace function public.ordenes_validar_estado()
returns trigger
language plpgsql
as $$
begin
  if new.estado is distinct from old.estado
     and auth.uid() is not null
     and not public.transicion_permitida(old.estado, new.estado, public.mi_rol()) then
    raise exception 'No se puede pasar una orden de % a %', old.estado, new.estado using errcode = 'RT001';
  end if;
  new.completada_en := case when new.estado = 'completada' then coalesce(new.completada_en, now()) else null end;
  return new;
end;
$$;

create trigger ordenes_validar_estado
  before update on public.ordenes
  for each row execute function public.ordenes_validar_estado();

-- Bitácora automática. «Desde dónde»: la app o el panel mandan la cabecera x-origen
-- (y x-latitud / x-longitud si hay ubicación); PostgREST la expone en request.headers.
create or replace function public.ordenes_registrar_cambios()
returns trigger
language plpgsql
as $$
declare
  v_cab jsonb := coalesce(nullif(current_setting('request.headers', true), '')::jsonb, '{}'::jsonb);
  v_lat numeric;
  v_lon numeric;
  v_motivo text := nullif(current_setting('app.motivo', true), '');
begin
  begin
    v_lat := (v_cab ->> 'x-latitud')::numeric;
    v_lon := (v_cab ->> 'x-longitud')::numeric;
  exception when others then
    v_lat := null;
    v_lon := null;
  end;

  if new.estado is distinct from old.estado then
    insert into public.eventos_orden (empresa_id, orden_id, tipo, estado_anterior, estado_nuevo, usuario_id, latitud, longitud, detalle)
    values (
      new.empresa_id, new.id, 'estado_cambiado', old.estado, new.estado, auth.uid(), v_lat, v_lon,
      jsonb_strip_nulls(jsonb_build_object('origen', coalesce(v_cab ->> 'x-origen', 'desconocido'), 'motivo', v_motivo))
    );
  end if;

  if new.tecnico_id is distinct from old.tecnico_id then
    insert into public.eventos_orden (empresa_id, orden_id, tipo, usuario_id, detalle)
    values (
      new.empresa_id, new.id, 'tecnico_cambiado', auth.uid(),
      jsonb_strip_nulls(jsonb_build_object(
        'origen', coalesce(v_cab ->> 'x-origen', 'desconocido'),
        'tecnico_anterior', old.tecnico_id,
        'tecnico_anterior_nombre', (select nombre_completo from public.perfiles where id = old.tecnico_id),
        'tecnico_nuevo', new.tecnico_id,
        'tecnico_nuevo_nombre', (select nombre_completo from public.perfiles where id = new.tecnico_id)
      ))
    );
  end if;
  return null;
end;
$$;

create trigger ordenes_registrar_cambios
  after update on public.ordenes
  for each row execute function public.ordenes_registrar_cambios();

-- ---------------------------------------------------------------- crear orden (ahora con observaciones)
drop function public.crear_orden(uuid, uuid, uuid, uuid, public.prioridad_orden, text, timestamptz);

create or replace function public.crear_orden(
  p_cliente_id uuid,
  p_sitio_id uuid,
  p_tipo_servicio_id uuid,
  p_tecnico_id uuid,
  p_prioridad public.prioridad_orden,
  p_descripcion text,
  p_programada_para timestamptz,
  p_observaciones text default null
)
returns uuid
language plpgsql
as $$
declare
  v_orden uuid;
  v_estado public.estado_orden;
  v_cab jsonb := coalesce(nullif(current_setting('request.headers', true), '')::jsonb, '{}'::jsonb);
begin
  if public.mi_rol() not in ('supervisor', 'admin') then
    raise exception 'Solo un supervisor o administrador puede crear órdenes' using errcode = '42501';
  end if;
  if p_programada_para is null then
    raise exception 'Falta la fecha y hora programada' using errcode = '22004';
  end if;

  v_estado := case when p_tecnico_id is null then 'pendiente' else 'asignada' end;

  insert into public.ordenes (
    empresa_id, cliente_id, sitio_id, tipo_servicio_id, tecnico_id,
    prioridad, estado, descripcion, observaciones, programada_para, creada_por
  ) values (
    public.mi_empresa(), p_cliente_id, p_sitio_id, p_tipo_servicio_id, p_tecnico_id,
    coalesce(p_prioridad, 'normal'), v_estado, nullif(trim(p_descripcion), ''), nullif(trim(p_observaciones), ''),
    p_programada_para, auth.uid()
  )
  returning id into v_orden;

  if p_tipo_servicio_id is not null then
    insert into public.orden_pasos (orden_id, orden, descripcion, obligatorio)
    select v_orden, p.orden, p.descripcion, p.obligatorio
    from public.tipo_servicio_pasos p
    where p.tipo_servicio_id = p_tipo_servicio_id
    order by p.orden;
  end if;

  insert into public.eventos_orden (empresa_id, orden_id, tipo, estado_nuevo, usuario_id, detalle)
  values (
    public.mi_empresa(), v_orden, 'orden_creada', v_estado, auth.uid(),
    jsonb_strip_nulls(jsonb_build_object('tecnico_id', p_tecnico_id, 'origen', coalesce(v_cab ->> 'x-origen', 'desconocido')))
  );

  return v_orden;
end;
$$;

revoke all on function public.crear_orden(uuid, uuid, uuid, uuid, public.prioridad_orden, text, timestamptz, text) from public, anon;
grant execute on function public.crear_orden(uuid, uuid, uuid, uuid, public.prioridad_orden, text, timestamptz, text) to authenticated;

-- ---------------------------------------------------------------- asignar, reasignar, desasignar
-- p_tecnico_id = null deja la orden sin técnico (vuelve a «pendiente»).
-- Reasignar una orden que ya estaba en camino o en ejecución la deja «asignada»: el técnico nuevo empieza de cero.
create or replace function public.asignar_orden(p_orden_id uuid, p_tecnico_id uuid)
returns void
language plpgsql
as $$
declare
  v_orden public.ordenes%rowtype;
begin
  if public.mi_rol() not in ('supervisor', 'admin') then
    raise exception 'Solo un supervisor o administrador puede asignar órdenes' using errcode = '42501';
  end if;
  select * into v_orden from public.ordenes where id = p_orden_id for update;
  if not found then
    raise exception 'No se encontró la orden' using errcode = 'RT001';
  end if;
  if v_orden.estado in ('completada', 'cancelada') then
    raise exception 'No se puede cambiar el técnico de una orden %', case v_orden.estado when 'completada' then 'completada' else 'cancelada' end
      using errcode = 'RT001';
  end if;
  if p_tecnico_id is not distinct from v_orden.tecnico_id then
    raise exception 'La orden ya tiene ese técnico' using errcode = 'RT001';
  end if;
  if p_tecnico_id is not null and not exists (
    select 1 from public.perfiles p
    where p.id = p_tecnico_id and p.rol = 'tecnico' and p.activo and p.empresa_id = public.mi_empresa()
  ) then
    raise exception 'Elige un técnico activo' using errcode = 'RT001';
  end if;

  update public.ordenes
  set tecnico_id = p_tecnico_id,
      estado = case when p_tecnico_id is null then 'pendiente'::public.estado_orden else 'asignada'::public.estado_orden end
  where id = p_orden_id;
end;
$$;

-- ---------------------------------------------------------------- cancelar
create or replace function public.cancelar_orden(p_orden_id uuid, p_motivo text default null)
returns void
language plpgsql
as $$
declare
  v_estado public.estado_orden;
begin
  if public.mi_rol() not in ('supervisor', 'admin') then
    raise exception 'Solo un supervisor o administrador puede cancelar órdenes' using errcode = '42501';
  end if;
  select estado into v_estado from public.ordenes where id = p_orden_id for update;
  if not found then
    raise exception 'No se encontró la orden' using errcode = 'RT001';
  end if;
  if v_estado in ('completada', 'cancelada') then
    raise exception 'No se puede cancelar una orden %', case v_estado when 'completada' then 'completada' else 'ya cancelada' end
      using errcode = 'RT001';
  end if;
  perform set_config('app.motivo', coalesce(trim(p_motivo), ''), true);
  update public.ordenes set estado = 'cancelada' where id = p_orden_id;
  perform set_config('app.motivo', '', true);
end;
$$;

-- ---------------------------------------------------------------- búsqueda con filtros y paginación
-- `total` repite en cada fila cuántas órdenes cumplen el filtro (para armar las páginas).
create or replace function public.buscar_ordenes(
  p_estado public.estado_orden default null,
  p_tecnico_id uuid default null,
  p_prioridad public.prioridad_orden default null,
  p_cliente_id uuid default null,
  p_desde timestamptz default null,
  p_hasta timestamptz default null,
  p_texto text default null,
  p_limite integer default 25,
  p_desplazamiento integer default 0
)
returns table (
  id uuid, numero bigint,
  cliente_id uuid, cliente_nombre text,
  sitio_id uuid, sitio_nombre text,
  tipo_servicio_id uuid, tipo_servicio_nombre text,
  tecnico_id uuid, tecnico_nombre text,
  prioridad public.prioridad_orden, estado public.estado_orden,
  descripcion text, observaciones text, programada_para timestamptz,
  total bigint
)
language sql stable
as $$
  with q as (
    select nullif(trim(p_texto), '') as texto,
           '%' || replace(replace(replace(trim(coalesce(p_texto, '')), '\', '\\'), '%', '\%'), '_', '\_') || '%' as patron
  )
  select o.id, o.numero,
         o.cliente_id, c.nombre, o.sitio_id, s.nombre,
         o.tipo_servicio_id, t.nombre, o.tecnico_id, p.nombre_completo,
         o.prioridad, o.estado, o.descripcion, o.observaciones, o.programada_para,
         count(*) over ()
  from public.ordenes o
  join public.clientes c on c.id = o.cliente_id
  join public.sitios s on s.id = o.sitio_id
  left join public.tipos_servicio t on t.id = o.tipo_servicio_id
  left join public.perfiles p on p.id = o.tecnico_id
  cross join q
  where (p_estado is null or o.estado = p_estado)
    and (p_tecnico_id is null or o.tecnico_id = p_tecnico_id)
    and (p_prioridad is null or o.prioridad = p_prioridad)
    and (p_cliente_id is null or o.cliente_id = p_cliente_id)
    and (p_desde is null or o.programada_para >= p_desde)
    and (p_hasta is null or o.programada_para < p_hasta)
    and (q.texto is null
         or o.numero::text = q.texto
         or o.descripcion ilike q.patron
         or c.nombre ilike q.patron
         or s.nombre ilike q.patron
         or s.direccion ilike q.patron)
  order by o.numero desc
  limit least(greatest(coalesce(p_limite, 25), 1), 100)
  offset greatest(coalesce(p_desplazamiento, 0), 0)
$$;

revoke all on function public.transicion_permitida(public.estado_orden, public.estado_orden, public.rol_usuario) from public, anon;
revoke all on function public.asignar_orden(uuid, uuid) from public, anon;
revoke all on function public.cancelar_orden(uuid, text) from public, anon;
revoke all on function public.buscar_ordenes(public.estado_orden, uuid, public.prioridad_orden, uuid, timestamptz, timestamptz, text, integer, integer) from public, anon;
grant execute on function public.transicion_permitida(public.estado_orden, public.estado_orden, public.rol_usuario) to authenticated;
grant execute on function public.asignar_orden(uuid, uuid) to authenticated;
grant execute on function public.cancelar_orden(uuid, text) to authenticated;
grant execute on function public.buscar_ordenes(public.estado_orden, uuid, public.prioridad_orden, uuid, timestamptz, timestamptz, text, integer, integer) to authenticated;
