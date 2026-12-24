-- Ruta Técnica · Políticas de acceso por rol (Sprint 2, US-006)
--
-- Reglas (todas en la base de datos; la interfaz solo las refleja):
--   técnico     ve y avanza SOLO sus órdenes asignadas (y el cliente/sitio de esas órdenes).
--   supervisor  ve y gestiona todo lo de SU empresa (clientes, sitios, órdenes, evidencias).
--   admin       lo del supervisor + usuarios y tipos de servicio.
--   usuario inactivo: no ve nada (solo puede leer su propio perfil para saber que está inactivo).
-- Nadie ve datos de otra empresa. Las evidencias y la bitácora no se pueden editar ni borrar.

-- ---------------------------------------------------------------- funciones de apoyo
-- SECURITY DEFINER para poder consultar `perfiles` sin que la propia política de
-- `perfiles` se llame a sí misma. Devuelven NULL si no hay sesión o el usuario está inactivo.
create or replace function public.mi_empresa()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select empresa_id from public.perfiles where id = auth.uid() and activo
$$;

create or replace function public.mi_rol()
returns public.rol_usuario
language sql
stable
security definer
set search_path = public
as $$
  select rol from public.perfiles where id = auth.uid() and activo
$$;

revoke all on function public.mi_empresa() from public;
revoke all on function public.mi_rol() from public;
grant execute on function public.mi_empresa() to authenticated;
grant execute on function public.mi_rol() to authenticated;

-- ---------------------------------------------------------------- empresas
create policy empresas_leer on public.empresas
  for select to authenticated
  using (id = public.mi_empresa());

-- ---------------------------------------------------------------- perfiles
-- (ya existe perfiles_leer_propio: cada persona lee su perfil)
create policy perfiles_leer_empresa on public.perfiles
  for select to authenticated
  using (empresa_id = public.mi_empresa() and public.mi_rol() in ('supervisor', 'admin'));

create policy perfiles_admin_actualizar on public.perfiles
  for update to authenticated
  using (empresa_id = public.mi_empresa() and public.mi_rol() = 'admin')
  with check (empresa_id = public.mi_empresa());

-- ---------------------------------------------------------------- clientes y sitios
create policy clientes_leer on public.clientes
  for select to authenticated
  using (
    empresa_id = public.mi_empresa()
    and (
      public.mi_rol() in ('supervisor', 'admin')
      or exists (select 1 from public.ordenes o where o.cliente_id = clientes.id and o.tecnico_id = auth.uid())
    )
  );

create policy clientes_crear on public.clientes
  for insert to authenticated
  with check (empresa_id = public.mi_empresa() and public.mi_rol() in ('supervisor', 'admin'));

create policy clientes_actualizar on public.clientes
  for update to authenticated
  using (empresa_id = public.mi_empresa() and public.mi_rol() in ('supervisor', 'admin'))
  with check (empresa_id = public.mi_empresa());

create policy clientes_borrar on public.clientes
  for delete to authenticated
  using (empresa_id = public.mi_empresa() and public.mi_rol() in ('supervisor', 'admin'));

create policy sitios_leer on public.sitios
  for select to authenticated
  using (
    empresa_id = public.mi_empresa()
    and (
      public.mi_rol() in ('supervisor', 'admin')
      or exists (select 1 from public.ordenes o where o.sitio_id = sitios.id and o.tecnico_id = auth.uid())
    )
  );

create policy sitios_crear on public.sitios
  for insert to authenticated
  with check (
    empresa_id = public.mi_empresa()
    and public.mi_rol() in ('supervisor', 'admin')
    and exists (select 1 from public.clientes c where c.id = cliente_id)
  );

create policy sitios_actualizar on public.sitios
  for update to authenticated
  using (empresa_id = public.mi_empresa() and public.mi_rol() in ('supervisor', 'admin'))
  with check (empresa_id = public.mi_empresa() and exists (select 1 from public.clientes c where c.id = cliente_id));

create policy sitios_borrar on public.sitios
  for delete to authenticated
  using (empresa_id = public.mi_empresa() and public.mi_rol() in ('supervisor', 'admin'));

-- ---------------------------------------------------------------- tipos de servicio y checklist
-- Todos los roles de la empresa los leen; solo el administrador los define.
create policy tipos_servicio_leer on public.tipos_servicio
  for select to authenticated
  using (empresa_id = public.mi_empresa());

create policy tipos_servicio_admin on public.tipos_servicio
  for all to authenticated
  using (empresa_id = public.mi_empresa() and public.mi_rol() = 'admin')
  with check (empresa_id = public.mi_empresa() and public.mi_rol() = 'admin');

create policy tipo_servicio_pasos_leer on public.tipo_servicio_pasos
  for select to authenticated
  using (exists (select 1 from public.tipos_servicio t where t.id = tipo_servicio_id));

create policy tipo_servicio_pasos_admin on public.tipo_servicio_pasos
  for all to authenticated
  using (public.mi_rol() = 'admin' and exists (select 1 from public.tipos_servicio t where t.id = tipo_servicio_id))
  with check (public.mi_rol() = 'admin' and exists (select 1 from public.tipos_servicio t where t.id = tipo_servicio_id));

-- ---------------------------------------------------------------- órdenes
create policy ordenes_leer on public.ordenes
  for select to authenticated
  using (
    empresa_id = public.mi_empresa()
    and (public.mi_rol() in ('supervisor', 'admin') or tecnico_id = auth.uid())
  );

create policy ordenes_crear on public.ordenes
  for insert to authenticated
  with check (
    empresa_id = public.mi_empresa()
    and public.mi_rol() in ('supervisor', 'admin')
    and exists (select 1 from public.clientes c where c.id = cliente_id)
    and exists (select 1 from public.sitios s where s.id = sitio_id and s.cliente_id = ordenes.cliente_id)
    and (tecnico_id is null or exists (
      select 1 from public.perfiles p where p.id = tecnico_id and p.empresa_id = public.mi_empresa() and p.rol = 'tecnico'))
  );

-- Supervisor/admin cambian lo que quieran dentro de su empresa; el técnico solo avanza
-- SUS órdenes (qué columnas puede tocar lo limita el disparador de más abajo).
create policy ordenes_actualizar on public.ordenes
  for update to authenticated
  using (
    empresa_id = public.mi_empresa()
    and (public.mi_rol() in ('supervisor', 'admin') or tecnico_id = auth.uid())
  )
  with check (
    empresa_id = public.mi_empresa()
    and (public.mi_rol() in ('supervisor', 'admin') or tecnico_id = auth.uid())
    and (tecnico_id is null or exists (
      select 1 from public.perfiles p where p.id = tecnico_id and p.empresa_id = public.mi_empresa() and p.rol = 'tecnico'))
  );
-- (no hay política de borrado: las órdenes se cancelan, no se eliminan)

create or replace function public.ordenes_limitar_tecnico()
returns trigger
language plpgsql
as $$
begin
  if public.mi_rol() = 'tecnico' then
    if (to_jsonb(new) - 'estado' - 'completada_en' - 'actualizado_en')
       is distinct from (to_jsonb(old) - 'estado' - 'completada_en' - 'actualizado_en') then
      raise exception 'Un técnico solo puede cambiar el estado de su orden'
        using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

create trigger ordenes_limitar_tecnico
  before update on public.ordenes
  for each row execute function public.ordenes_limitar_tecnico();

-- ---------------------------------------------------------------- pasos de la orden
-- La visibilidad hereda la de la orden (la subconsulta ya pasa por el RLS de `ordenes`).
create policy orden_pasos_leer on public.orden_pasos
  for select to authenticated
  using (exists (select 1 from public.ordenes o where o.id = orden_id));

create policy orden_pasos_crear on public.orden_pasos
  for insert to authenticated
  with check (public.mi_rol() in ('supervisor', 'admin') and exists (select 1 from public.ordenes o where o.id = orden_id));

create policy orden_pasos_actualizar on public.orden_pasos
  for update to authenticated
  using (exists (select 1 from public.ordenes o where o.id = orden_id))
  with check (exists (select 1 from public.ordenes o where o.id = orden_id));

create policy orden_pasos_borrar on public.orden_pasos
  for delete to authenticated
  using (public.mi_rol() in ('supervisor', 'admin') and exists (select 1 from public.ordenes o where o.id = orden_id));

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
  end if;
  return new;
end;
$$;

create trigger orden_pasos_limitar_tecnico
  before update on public.orden_pasos
  for each row execute function public.orden_pasos_limitar_tecnico();

-- ---------------------------------------------------------------- evidencias y bitácora
-- Solo se agregan; nunca se editan ni se borran desde la API.
create policy evidencias_leer on public.evidencias
  for select to authenticated
  using (exists (select 1 from public.ordenes o where o.id = orden_id));

create policy evidencias_crear on public.evidencias
  for insert to authenticated
  with check (
    empresa_id = public.mi_empresa()
    and creada_por = auth.uid()
    and exists (select 1 from public.ordenes o where o.id = orden_id)
  );

create policy eventos_orden_leer on public.eventos_orden
  for select to authenticated
  using (exists (select 1 from public.ordenes o where o.id = orden_id));

create policy eventos_orden_crear on public.eventos_orden
  for insert to authenticated
  with check (
    empresa_id = public.mi_empresa()
    and usuario_id = auth.uid()
    and exists (select 1 from public.ordenes o where o.id = orden_id)
  );
