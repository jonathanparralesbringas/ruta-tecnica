-- Ruta Técnica · Catálogos y creación de órdenes (Sprint 3: US-008, US-010, US-014)
--
-- Las dos funciones de abajo son SECURITY INVOKER (el valor por defecto): se ejecutan con los permisos
-- de quien llama, así que las políticas RLS del Sprint 2 siguen mandando. Existen para que cada
-- operación sea ATÓMICA: o se guarda todo (orden + checklist + bitácora) o no se guarda nada.

-- ---------------------------------------------------------------- correo en el perfil
-- El correo vive en auth.users, que la API no deja leer. Se guarda aquí para que el
-- administrador vea a quién pertenece cada cuenta.
alter table public.perfiles add column correo text;

-- ---------------------------------------------------------------- crear orden con su checklist
create or replace function public.crear_orden(
  p_cliente_id uuid,
  p_sitio_id uuid,
  p_tipo_servicio_id uuid,
  p_tecnico_id uuid,
  p_prioridad public.prioridad_orden,
  p_descripcion text,
  p_programada_para timestamptz
)
returns uuid
language plpgsql
as $$
declare
  v_orden uuid;
  v_estado public.estado_orden;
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
    prioridad, estado, descripcion, programada_para, creada_por
  ) values (
    public.mi_empresa(), p_cliente_id, p_sitio_id, p_tipo_servicio_id, p_tecnico_id,
    coalesce(p_prioridad, 'normal'), v_estado, nullif(trim(p_descripcion), ''), p_programada_para, auth.uid()
  )
  returning id into v_orden;

  -- El checklist del tipo de servicio se COPIA a la orden: si después se edita el tipo,
  -- las órdenes ya creadas no cambian.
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
    jsonb_build_object('tecnico_id', p_tecnico_id)
  );

  return v_orden;
end;
$$;

-- ---------------------------------------------------------------- crear tipo de servicio con sus pasos
-- p_pasos: [{"descripcion": "...", "obligatorio": true}, ...] en el orden en que se ejecutan.
create or replace function public.crear_tipo_servicio(
  p_nombre text,
  p_descripcion text,
  p_duracion_estimada_min integer,
  p_pasos jsonb
)
returns uuid
language plpgsql
as $$
declare
  v_tipo uuid;
begin
  if public.mi_rol() <> 'admin' then
    raise exception 'Solo un administrador puede definir tipos de servicio' using errcode = '42501';
  end if;
  if jsonb_typeof(coalesce(p_pasos, '[]'::jsonb)) <> 'array' then
    raise exception 'Los pasos deben ser una lista' using errcode = '22023';
  end if;

  insert into public.tipos_servicio (empresa_id, nombre, descripcion, duracion_estimada_min)
  values (public.mi_empresa(), p_nombre, nullif(trim(p_descripcion), ''), p_duracion_estimada_min)
  returning id into v_tipo;

  insert into public.tipo_servicio_pasos (tipo_servicio_id, orden, descripcion, obligatorio)
  select v_tipo, t.n, t.paso ->> 'descripcion', coalesce((t.paso ->> 'obligatorio')::boolean, true)
  from jsonb_array_elements(coalesce(p_pasos, '[]'::jsonb)) with ordinality as t(paso, n);

  return v_tipo;
end;
$$;

revoke all on function public.crear_orden(uuid, uuid, uuid, uuid, public.prioridad_orden, text, timestamptz) from public, anon;
revoke all on function public.crear_tipo_servicio(text, text, integer, jsonb) from public, anon;
grant execute on function public.crear_orden(uuid, uuid, uuid, uuid, public.prioridad_orden, text, timestamptz) to authenticated;
grant execute on function public.crear_tipo_servicio(text, text, integer, jsonb) to authenticated;

-- ---------------------------------------------------------------- una orden solo usa tipos de SU empresa
-- Las políticas del Sprint 2 no comprobaban tipo_servicio_id: una orden podía apuntar al tipo de
-- otra empresa. Se reemplazan agregando esa condición (un tipo ajeno no es visible para quien llama).
drop policy ordenes_crear on public.ordenes;
create policy ordenes_crear on public.ordenes
  for insert to authenticated
  with check (
    empresa_id = public.mi_empresa()
    and public.mi_rol() in ('supervisor', 'admin')
    and exists (select 1 from public.clientes c where c.id = cliente_id)
    and exists (select 1 from public.sitios s where s.id = sitio_id and s.cliente_id = ordenes.cliente_id)
    and (tipo_servicio_id is null or exists (select 1 from public.tipos_servicio t where t.id = tipo_servicio_id))
    and (tecnico_id is null or exists (
      select 1 from public.perfiles p where p.id = tecnico_id and p.empresa_id = public.mi_empresa() and p.rol = 'tecnico'))
  );

drop policy ordenes_actualizar on public.ordenes;
create policy ordenes_actualizar on public.ordenes
  for update to authenticated
  using (
    empresa_id = public.mi_empresa()
    and (public.mi_rol() in ('supervisor', 'admin') or tecnico_id = auth.uid())
  )
  with check (
    empresa_id = public.mi_empresa()
    and (public.mi_rol() in ('supervisor', 'admin') or tecnico_id = auth.uid())
    and (tipo_servicio_id is null or exists (select 1 from public.tipos_servicio t where t.id = tipo_servicio_id))
    and (tecnico_id is null or exists (
      select 1 from public.perfiles p where p.id = tecnico_id and p.empresa_id = public.mi_empresa() and p.rol = 'tecnico'))
  );
