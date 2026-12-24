-- Sprint 8: avisos, incidentes, hora real de los cambios sin conexión y tablero de indicadores.

-- Guarda también la hora real (x-ocurrio-en) de los cambios hechos sin conexión.
create or replace function public.ordenes_registrar_cambios()
returns trigger
language plpgsql
as $$
declare
  v_cab jsonb := coalesce(nullif(current_setting('request.headers', true), '')::jsonb, '{}'::jsonb);
  v_lat numeric;
  v_lon numeric;
  v_motivo text := nullif(current_setting('app.motivo', true), '');
  v_sitio record;
  v_dist integer;
  v_control boolean := false;
  v_ocurrio timestamptz;
begin
  -- Hora real de un cambio hecho sin conexión: solo se acepta de un técnico, sin futuro y de hasta 7 días atrás.
  begin
    v_ocurrio := (v_cab ->> 'x-ocurrio-en')::timestamptz;
  exception when others then
    v_ocurrio := null;
  end;
  if v_ocurrio is not null and (public.mi_rol() is distinct from 'tecnico' or v_ocurrio > now() + interval '5 minutes' or v_ocurrio < now() - interval '7 days') then
    v_ocurrio := null;
  end if;
  if v_ocurrio is not null and v_ocurrio > now() - interval '1 minute' then
    v_ocurrio := null; -- llegó al momento: no hace falta aclararlo
  end if;
  begin
    v_lat := (v_cab ->> 'x-latitud')::numeric;
    v_lon := (v_cab ->> 'x-longitud')::numeric;
    if v_lat not between -90 and 90 or v_lon not between -180 and 180 then
      v_lat := null;
      v_lon := null;
    end if;
  exception when others then
    v_lat := null;
    v_lon := null;
  end;
  if (v_lat is null) <> (v_lon is null) then
    v_lat := null;
    v_lon := null;
  end if;

  if new.estado is distinct from old.estado then
    v_control := new.estado in ('en_ejecucion', 'completada') and auth.uid() is not null and public.mi_rol() = 'tecnico';
    if v_control and v_lat is not null then
      select latitud, longitud into v_sitio from public.sitios where id = new.sitio_id;
      if v_sitio.latitud is not null then
        v_dist := public.distancia_metros(v_lat, v_lon, v_sitio.latitud, v_sitio.longitud);
      end if;
    end if;
    insert into public.eventos_orden (empresa_id, orden_id, tipo, estado_anterior, estado_nuevo, usuario_id, latitud, longitud, detalle)
    values (
      new.empresa_id, new.id, 'estado_cambiado', old.estado, new.estado, auth.uid(), v_lat, v_lon,
      jsonb_strip_nulls(jsonb_build_object(
        'origen', coalesce(v_cab ->> 'x-origen', 'desconocido'),
        'motivo', v_motivo,
        'ocurrio_en', v_ocurrio,
        'distancia_m', v_dist,
        'fuera_de_rango', case when v_dist is null then null else v_dist > 200 end,
        'sin_ubicacion', case when v_control and v_lat is null then true end,
        'ubicacion', case when v_control and v_lat is null then nullif(v_cab ->> 'x-ubicacion', '') end
      ))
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

-- ---------------------------------------------------------------- avisos (notificaciones)
-- Una fila por aviso y por persona. Hoy la app las lee al sincronizar y las muestra como notificación
-- del teléfono; el panel las muestra en su campana. Enviar además por push (FCM) solo cambia el reparto.
create table public.notificaciones (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas (id) on delete cascade,
  usuario_id uuid not null references public.perfiles (id) on delete cascade,
  tipo text not null check (tipo in ('orden_asignada', 'orden_reasignada', 'orden_cancelada', 'orden_completada', 'incidente')),
  orden_id uuid references public.ordenes (id) on delete cascade,
  titulo text not null,
  cuerpo text not null,
  creada_en timestamptz not null default now(),
  leida_en timestamptz
);
create index notificaciones_usuario_idx on public.notificaciones (usuario_id, creada_en desc);
alter table public.notificaciones enable row level security;
revoke all on public.notificaciones from authenticated, anon;
grant select on public.notificaciones to authenticated;
grant update (leida_en) on public.notificaciones to authenticated;
grant all on public.notificaciones to service_role;

create policy notificaciones_leer on public.notificaciones
  for select to authenticated using (usuario_id = auth.uid());
create policy notificaciones_marcar on public.notificaciones
  for update to authenticated using (usuario_id = auth.uid()) with check (usuario_id = auth.uid());

-- Quién recibe: el técnico cuando le asignan, le quitan o cancelan su orden; los supervisores y admins
-- cuando se completa. Nadie recibe aviso de lo que hizo él mismo.
create or replace function public.ordenes_notificar()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_num bigint := new.numero;
begin
  if new.tecnico_id is distinct from old.tecnico_id then
    if new.tecnico_id is not null and new.tecnico_id is distinct from v_actor then
      insert into public.notificaciones (empresa_id, usuario_id, tipo, orden_id, titulo, cuerpo)
      values (new.empresa_id, new.tecnico_id, 'orden_asignada', new.id, 'Nueva orden #' || v_num, 'Te asignaron la orden #' || v_num || '.');
    end if;
    if old.tecnico_id is not null and old.tecnico_id is distinct from v_actor then
      insert into public.notificaciones (empresa_id, usuario_id, tipo, orden_id, titulo, cuerpo)
      values (new.empresa_id, old.tecnico_id, 'orden_reasignada', new.id, 'Orden #' || v_num || ' reasignada', 'La orden #' || v_num || ' pasó a otro técnico. Si tenías cambios sin enviar, revísalos.');
    end if;
  end if;
  if new.estado = 'cancelada' and old.estado <> 'cancelada' and new.tecnico_id is not null and new.tecnico_id is distinct from v_actor then
    insert into public.notificaciones (empresa_id, usuario_id, tipo, orden_id, titulo, cuerpo)
    values (new.empresa_id, new.tecnico_id, 'orden_cancelada', new.id, 'Orden #' || v_num || ' cancelada', 'Cancelaron la orden #' || v_num || '. Lo que hiciste sin enviar quedará aparte para que lo revises.');
  end if;
  if new.estado = 'completada' and old.estado <> 'completada' then
    insert into public.notificaciones (empresa_id, usuario_id, tipo, orden_id, titulo, cuerpo)
    select new.empresa_id, p.id, 'orden_completada', new.id, 'Orden #' || v_num || ' completada',
           coalesce((select nombre_completo from public.perfiles where id = new.tecnico_id), 'Un técnico') || ' completó la orden #' || v_num || '.'
    from public.perfiles p
    where p.empresa_id = new.empresa_id and p.rol in ('supervisor', 'admin') and p.id is distinct from v_actor;
  end if;
  return null;
end;
$$;

create trigger ordenes_notificar
  after update on public.ordenes
  for each row execute function public.ordenes_notificar();

-- Una orden creada ya con técnico también le avisa a ese técnico.
create or replace function public.ordenes_notificar_alta()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.tecnico_id is not null and new.tecnico_id is distinct from auth.uid() then
    insert into public.notificaciones (empresa_id, usuario_id, tipo, orden_id, titulo, cuerpo)
    values (new.empresa_id, new.tecnico_id, 'orden_asignada', new.id, 'Nueva orden #' || new.numero, 'Te asignaron la orden #' || new.numero || '.');
  end if;
  return null;
end;
$$;

create trigger ordenes_notificar_alta
  after insert on public.ordenes
  for each row execute function public.ordenes_notificar_alta();

-- ---------------------------------------------------------------- incidentes
create table public.incidentes (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas (id) on delete cascade,
  orden_id uuid not null references public.ordenes (id) on delete cascade,
  motivo text not null check (length(trim(motivo)) between 3 and 500),
  creado_por uuid references public.perfiles (id) on delete set null,
  creado_en timestamptz not null default now(),
  resuelto_en timestamptz,
  resuelto_por uuid references public.perfiles (id) on delete set null
);
create index incidentes_orden_idx on public.incidentes (orden_id, creado_en);
alter table public.incidentes enable row level security;
revoke all on public.incidentes from authenticated, anon;
grant select, insert on public.incidentes to authenticated;
grant update (resuelto_en) on public.incidentes to authenticated;
grant all on public.incidentes to service_role;

create policy incidentes_leer on public.incidentes
  for select to authenticated using (exists (select 1 from public.ordenes o where o.id = orden_id));
create policy incidentes_crear on public.incidentes
  for insert to authenticated with check (exists (select 1 from public.ordenes o where o.id = orden_id));
create policy incidentes_resolver on public.incidentes
  for update to authenticated
  using (public.mi_rol() in ('supervisor', 'admin') and exists (select 1 from public.ordenes o where o.id = orden_id))
  with check (public.mi_rol() in ('supervisor', 'admin') and exists (select 1 from public.ordenes o where o.id = orden_id));

create or replace function public.incidentes_validar()
returns trigger
language plpgsql
as $$
declare
  v_orden record;
begin
  select empresa_id, estado into v_orden from public.ordenes where id = coalesce(new.orden_id, old.orden_id);
  if tg_op = 'INSERT' then
    if v_orden.estado in ('completada', 'cancelada') then
      raise exception 'No se reportan incidentes en una orden %', case v_orden.estado when 'completada' then 'completada' else 'cancelada' end using errcode = 'RT001';
    end if;
    new.empresa_id := v_orden.empresa_id;
    new.creado_por := auth.uid();
    new.motivo := trim(new.motivo);
    new.resuelto_en := null;
    new.resuelto_por := null;
  else
    new.resuelto_por := case when new.resuelto_en is null then null else auth.uid() end;
  end if;
  return new;
end;
$$;
create trigger incidentes_validar
  before insert or update on public.incidentes
  for each row execute function public.incidentes_validar();

create or replace function public.incidentes_notificar()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_num bigint;
begin
  select numero into v_num from public.ordenes where id = new.orden_id;
  insert into public.notificaciones (empresa_id, usuario_id, tipo, orden_id, titulo, cuerpo)
  select new.empresa_id, p.id, 'incidente', new.orden_id, 'Incidente en la orden #' || v_num,
         coalesce((select nombre_completo from public.perfiles where id = new.creado_por), 'Un técnico') || ': ' || new.motivo
  from public.perfiles p
  where p.empresa_id = new.empresa_id and p.rol in ('supervisor', 'admin') and p.id is distinct from new.creado_por;
  return null;
end;
$$;
create trigger incidentes_notificar
  after insert on public.incidentes
  for each row execute function public.incidentes_notificar();

-- ---------------------------------------------------------------- tablero
-- Indicadores de las órdenes programadas entre dos fechas (hora de Lima). Corre con los permisos de
-- quien pregunta, así que cada persona solo cuenta lo que ya puede ver.
--  · cumplimiento: completadas el día programado o antes / completadas.
--  · minutos_promedio: de la primera vez en ejecución a la hora de completarse.
create or replace function public.tablero(p_desde date, p_hasta date)
returns jsonb
language plpgsql
stable
set search_path = public
as $$
begin
  if p_desde is null or p_hasta is null or p_desde > p_hasta then
    raise exception 'El rango de fechas no es válido' using errcode = 'RT001';
  end if;
  if p_hasta - p_desde > 366 then
    raise exception 'El rango máximo es de un año' using errcode = 'RT001';
  end if;
  return (
    with o as (
      select x.*, (x.programada_para at time zone 'America/Lima')::date as dia
      from public.ordenes x
      where (x.programada_para at time zone 'America/Lima')::date between p_desde and p_hasta
    ),
    ini as (
      select e.orden_id, min(e.creado_en) as t
      from public.eventos_orden e join o on o.id = e.orden_id
      where e.estado_nuevo = 'en_ejecucion'
      group by e.orden_id
    )
    select jsonb_build_object(
      'total', (select count(*) from o),
      'por_estado', coalesce((select jsonb_object_agg(estado, n) from (select estado, count(*) as n from o group by estado) z), '{}'::jsonb),
      'completadas', (select count(*) from o where estado = 'completada'),
      'a_tiempo', (select count(*) from o where estado = 'completada' and (completada_en at time zone 'America/Lima')::date <= dia),
      'minutos_promedio', (
        select round(avg(extract(epoch from (o.completada_en - ini.t)) / 60)::numeric, 1)
        from o join ini on ini.orden_id = o.id
        where o.estado = 'completada' and o.completada_en >= ini.t
      ),
      'por_tecnico', coalesce((
        select jsonb_agg(jsonb_build_object('tecnico_id', t.tecnico_id, 'nombre', t.nombre, 'total', t.total, 'completadas', t.comp) order by t.total desc, t.nombre)
        from (
          select o.tecnico_id, p.nombre_completo as nombre, count(*) as total, count(*) filter (where o.estado = 'completada') as comp
          from o left join public.perfiles p on p.id = o.tecnico_id
          where o.tecnico_id is not null
          group by o.tecnico_id, p.nombre_completo
        ) t
      ), '[]'::jsonb)
    )
  );
end;
$$;
revoke all on function public.tablero(date, date) from public;
grant execute on function public.tablero(date, date) to authenticated, service_role;
