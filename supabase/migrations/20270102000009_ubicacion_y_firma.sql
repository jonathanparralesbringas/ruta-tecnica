-- Sprint 6 · Ubicación al llegar y al terminar, y firma del cliente.

-- ---------------------------------------------------------------- distancia
-- Fórmula de haversine en metros (sin PostGIS: basta para «¿está a más de 200 m del sitio?»).
create or replace function public.distancia_metros(lat1 numeric, lon1 numeric, lat2 numeric, lon2 numeric)
returns integer
language sql immutable
as $$
  select round(
    2 * 6371000 * asin(least(1, sqrt(
      power(sin(radians((lat2 - lat1)::float8) / 2), 2) +
      cos(radians(lat1::float8)) * cos(radians(lat2::float8)) * power(sin(radians((lon2 - lon1)::float8) / 2), 2)
    )))
  )::integer
$$;

-- ---------------------------------------------------------------- bitácora con ubicación
-- Al LLEGAR (→ en ejecución) y al TERMINAR (→ completada) se compara la ubicación enviada
-- (x-latitud / x-longitud) con la del sitio: a más de 200 m queda «fuera de rango». Sin ubicación
-- (permiso rechazado o sin señal GPS) el trabajo sigue, pero el evento lo dice (x-ubicacion).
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
begin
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

-- ---------------------------------------------------------------- firma
alter table public.evidencias add column firmante text check (firmante is null or length(trim(firmante)) between 1 and 120);
alter table public.ordenes add column motivo_sin_firma text check (motivo_sin_firma is null or length(motivo_sin_firma) <= 500);

create or replace function public.ordenes_limitar_tecnico()
returns trigger
language plpgsql
as $$
begin
  if public.mi_rol() = 'tecnico' then
    if (to_jsonb(new) - 'estado' - 'completada_en' - 'actualizado_en' - 'notas_tecnico' - 'motivo_sin_firma')
       is distinct from (to_jsonb(old) - 'estado' - 'completada_en' - 'actualizado_en' - 'notas_tecnico' - 'motivo_sin_firma') then
      raise exception 'Un técnico solo puede cambiar el estado, las notas y el motivo de la firma de su orden'
        using errcode = '42501';
    end if;
    if (new.notas_tecnico is distinct from old.notas_tecnico or new.motivo_sin_firma is distinct from old.motivo_sin_firma)
       and old.estado <> 'en_ejecucion' then
      raise exception 'Las notas y el motivo se escriben mientras la orden está en ejecución' using errcode = 'RT001';
    end if;
  end if;
  return new;
end;
$$;

-- Completar exige: pasos obligatorios resueltos Y firma del cliente (o el motivo de no tenerla).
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
  if new.estado = 'completada' and old.estado <> 'completada' then
    if exists (
      select 1 from public.orden_pasos p
      where p.orden_id = new.id and p.obligatorio and p.resultado = 'pendiente'
    ) then
      raise exception 'Faltan pasos obligatorios por completar' using errcode = 'RT001';
    end if;
    if length(trim(coalesce(new.motivo_sin_firma, ''))) = 0
       and not exists (select 1 from public.evidencias e where e.orden_id = new.id and e.tipo = 'firma') then
      raise exception 'Falta la firma del cliente (o el motivo para no tenerla)' using errcode = 'RT001';
    end if;
  end if;
  new.completada_en := case when new.estado = 'completada' then coalesce(new.completada_en, now()) else null end;
  return new;
end;
$$;

create or replace function public.evidencias_validar()
returns trigger
language plpgsql
as $$
begin
  if not exists (select 1 from public.ordenes o where o.id = new.orden_id) then
    raise exception 'No tienes acceso a esa orden' using errcode = '42501';
  end if;
  if new.tipo = 'foto' and (
    select count(*) from public.evidencias e where e.orden_id = new.orden_id and e.tipo = 'foto'
  ) >= 10 then
    raise exception 'Una orden admite hasta 10 fotos' using errcode = 'RT001';
  end if;
  if new.tipo = 'foto' and new.etiqueta is null then
    raise exception 'Cada foto lleva una etiqueta: antes, durante o después' using errcode = 'RT001';
  end if;
  if new.tipo = 'firma' then
    if new.firmante is null then
      raise exception 'Escribe el nombre de quien firma' using errcode = 'RT001';
    end if;
    if exists (select 1 from public.evidencias e where e.orden_id = new.orden_id and e.tipo = 'firma') then
      raise exception 'La orden ya tiene firma' using errcode = 'RT001';
    end if;
  elsif new.firmante is not null then
    raise exception 'Solo la firma lleva nombre de firmante' using errcode = 'RT001';
  end if;
  if public.mi_rol() = 'tecnico'
     and not exists (select 1 from public.ordenes o where o.id = new.orden_id and o.estado = 'en_ejecucion') then
    raise exception 'Las evidencias se agregan mientras la orden está en ejecución' using errcode = 'RT001';
  end if;
  if new.ruta_archivo not like new.empresa_id::text || '/' || new.orden_id::text || '/%' then
    raise exception 'La ruta del archivo no corresponde a la orden' using errcode = 'RT001';
  end if;
  return new;
end;
$$;
