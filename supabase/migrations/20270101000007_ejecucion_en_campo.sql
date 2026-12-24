-- Sprint 5 · Ejecución en campo.
-- Pasos, notas, materiales y fotos solo se tocan mientras la orden está EN EJECUCIÓN, y una orden
-- no se completa si quedan pasos obligatorios sin resolver. Todo se decide aquí, en la base de datos,
-- para que ningún cliente (app, panel, un script) pueda saltarse las reglas.

-- ---------------------------------------------------------------- notas del técnico
alter table public.ordenes add column notas_tecnico text check (notas_tecnico is null or length(notas_tecnico) <= 4000);

create or replace function public.ordenes_limitar_tecnico()
returns trigger
language plpgsql
as $$
begin
  if public.mi_rol() = 'tecnico' then
    if (to_jsonb(new) - 'estado' - 'completada_en' - 'actualizado_en' - 'notas_tecnico')
       is distinct from (to_jsonb(old) - 'estado' - 'completada_en' - 'actualizado_en' - 'notas_tecnico') then
      raise exception 'Un técnico solo puede cambiar el estado y las notas de su orden'
        using errcode = '42501';
    end if;
    if new.notas_tecnico is distinct from old.notas_tecnico and old.estado <> 'en_ejecucion' then
      raise exception 'Las notas se escriben mientras la orden está en ejecución' using errcode = 'RT001';
    end if;
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------- completar exige los pasos obligatorios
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
  if new.estado = 'completada' and old.estado <> 'completada'
     and exists (
       select 1 from public.orden_pasos p
       where p.orden_id = new.id and p.obligatorio and p.resultado = 'pendiente'
     ) then
    raise exception 'Faltan pasos obligatorios por completar' using errcode = 'RT001';
  end if;
  new.completada_en := case when new.estado = 'completada' then coalesce(new.completada_en, now()) else null end;
  return new;
end;
$$;

-- ---------------------------------------------------------------- pasos
create or replace function public.orden_pasos_limitar_tecnico()
returns trigger
language plpgsql
as $$
begin
  if public.mi_rol() = 'tecnico' then
    if (to_jsonb(new) - 'resultado' - 'observacion') is distinct from (to_jsonb(old) - 'resultado' - 'observacion') then
      raise exception 'Un técnico solo puede marcar el resultado y la observación de un paso'
        using errcode = '42501';
    end if;
    if not exists (select 1 from public.ordenes o where o.id = new.orden_id and o.estado = 'en_ejecucion') then
      raise exception 'Los pasos se marcan mientras la orden está en ejecución' using errcode = 'RT001';
    end if;
  end if;
  if new.resultado = 'con_observacion' and length(trim(coalesce(new.observacion, ''))) = 0 then
    raise exception 'Escribe la observación del paso' using errcode = 'RT001';
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------- materiales
create table public.orden_materiales (
  id uuid primary key default gen_random_uuid(),
  orden_id uuid not null references public.ordenes (id) on delete cascade,
  nombre text not null check (length(trim(nombre)) between 1 and 120),
  cantidad numeric(10, 2) not null check (cantidad > 0),
  unidad text check (unidad is null or length(unidad) <= 20),
  creado_en timestamptz not null default now(),
  creado_por uuid references public.perfiles (id) on delete set null default auth.uid()
);
create index orden_materiales_orden_idx on public.orden_materiales (orden_id);
alter table public.orden_materiales enable row level security;
grant select, insert, update, delete on public.orden_materiales to authenticated;
grant select, insert, update, delete on public.orden_materiales to service_role;

create policy materiales_leer on public.orden_materiales
  for select to authenticated
  using (exists (select 1 from public.ordenes o where o.id = orden_id));
create policy materiales_crear on public.orden_materiales
  for insert to authenticated
  with check (exists (select 1 from public.ordenes o where o.id = orden_id));
create policy materiales_actualizar on public.orden_materiales
  for update to authenticated
  using (exists (select 1 from public.ordenes o where o.id = orden_id))
  with check (exists (select 1 from public.ordenes o where o.id = orden_id));
create policy materiales_borrar on public.orden_materiales
  for delete to authenticated
  using (exists (select 1 from public.ordenes o where o.id = orden_id));

create or replace function public.materiales_validar()
returns trigger
language plpgsql
as $$
declare
  v_orden uuid := coalesce(new.orden_id, old.orden_id);
begin
  if public.mi_rol() = 'tecnico'
     and not exists (select 1 from public.ordenes o where o.id = v_orden and o.estado = 'en_ejecucion') then
    raise exception 'Los materiales se registran mientras la orden está en ejecución' using errcode = 'RT001';
  end if;
  if tg_op = 'UPDATE' and new.orden_id is distinct from old.orden_id then
    raise exception 'Un material no cambia de orden' using errcode = 'RT001';
  end if;
  return coalesce(new, old);
end;
$$;

create trigger materiales_validar
  before insert or update or delete on public.orden_materiales
  for each row execute function public.materiales_validar();

-- ---------------------------------------------------------------- fotos
-- Hasta 10 por orden; un técnico solo las agrega con la orden en ejecución; la ruta debe ser
-- «empresa/orden/archivo» para que las políticas de Storage (migración 0008) puedan comprobarla.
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

create trigger evidencias_validar
  before insert on public.evidencias
  for each row execute function public.evidencias_validar();
