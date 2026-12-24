-- Sprint 9: comentarios en la orden y datos del mapa del día.

-- ---------------------------------------------------------------- comentarios
-- Técnico y supervisor se escriben dentro de la orden. Solo se agregan: no se editan ni se borran.
-- El id lo elige quien escribe, así un comentario hecho sin conexión no se duplica al reenviarse.
create table public.comentarios (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas (id) on delete cascade,
  orden_id uuid not null references public.ordenes (id) on delete cascade,
  autor_id uuid references public.perfiles (id) on delete set null,
  texto text not null check (length(trim(texto)) between 1 and 1000),
  creado_en timestamptz not null default now()
);
create index comentarios_orden_idx on public.comentarios (orden_id, creado_en);
alter table public.comentarios enable row level security;
revoke all on public.comentarios from authenticated, anon;
grant select, insert on public.comentarios to authenticated;
grant all on public.comentarios to service_role;

create policy comentarios_leer on public.comentarios
  for select to authenticated using (exists (select 1 from public.ordenes o where o.id = orden_id));
create policy comentarios_crear on public.comentarios
  for insert to authenticated with check (exists (select 1 from public.ordenes o where o.id = orden_id));

create or replace function public.comentarios_validar()
returns trigger
language plpgsql
as $$
declare
  v_empresa uuid;
begin
  select empresa_id into v_empresa from public.ordenes where id = new.orden_id;
  new.empresa_id := v_empresa;
  new.autor_id := auth.uid();
  new.texto := trim(new.texto);
  new.creado_en := now();
  return new;
end;
$$;
create trigger comentarios_validar
  before insert on public.comentarios
  for each row execute function public.comentarios_validar();

alter table public.notificaciones drop constraint notificaciones_tipo_check;
alter table public.notificaciones add constraint notificaciones_tipo_check
  check (tipo in ('orden_asignada', 'orden_reasignada', 'orden_cancelada', 'orden_completada', 'incidente', 'comentario'));

-- Un comentario avisa a la otra parte: del técnico a los supervisores y admins; de la coordinación, al técnico.
create or replace function public.comentarios_notificar()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_orden record;
  v_autor record;
begin
  select numero, tecnico_id into v_orden from public.ordenes where id = new.orden_id;
  select nombre_completo, rol into v_autor from public.perfiles where id = new.autor_id;
  if v_autor.rol = 'tecnico' then
    insert into public.notificaciones (empresa_id, usuario_id, tipo, orden_id, titulo, cuerpo)
    select new.empresa_id, p.id, 'comentario', new.orden_id, 'Comentario en la orden #' || v_orden.numero,
           v_autor.nombre_completo || ': ' || left(new.texto, 200)
    from public.perfiles p
    where p.empresa_id = new.empresa_id and p.rol in ('supervisor', 'admin') and p.id is distinct from new.autor_id;
  elsif v_orden.tecnico_id is not null and v_orden.tecnico_id is distinct from new.autor_id then
    insert into public.notificaciones (empresa_id, usuario_id, tipo, orden_id, titulo, cuerpo)
    values (new.empresa_id, v_orden.tecnico_id, 'comentario', new.orden_id, 'Comentario en la orden #' || v_orden.numero,
            coalesce(v_autor.nombre_completo, 'Coordinación') || ': ' || left(new.texto, 200));
  end if;
  return null;
end;
$$;
create trigger comentarios_notificar
  after insert on public.comentarios
  for each row execute function public.comentarios_notificar();

-- ---------------------------------------------------------------- mapa del día
-- Los sitios de las órdenes de un día (hora de Lima) y la última ubicación registrada de cada técnico ese día
-- (la que mandó al llegar o al terminar). Corre con los permisos de quien pregunta.
create or replace function public.mapa_del_dia(p_dia date)
returns jsonb
language plpgsql
stable
set search_path = public
as $$
begin
  if p_dia is null then
    raise exception 'Elige un día' using errcode = 'RT001';
  end if;
  return (
    with o as (
      select x.id, x.numero, x.estado, x.tecnico_id, c.nombre as cliente, s.nombre as sitio, s.latitud, s.longitud,
             p.nombre_completo as tecnico
      from public.ordenes x
      join public.clientes c on c.id = x.cliente_id
      join public.sitios s on s.id = x.sitio_id
      left join public.perfiles p on p.id = x.tecnico_id
      where (x.programada_para at time zone 'America/Lima')::date = p_dia
    ),
    ult as (
      select distinct on (e.usuario_id) e.usuario_id, e.latitud, e.longitud, e.creado_en, e.orden_id
      from public.eventos_orden e
      join public.perfiles u on u.id = e.usuario_id and u.rol = 'tecnico'
      where e.latitud is not null and (e.creado_en at time zone 'America/Lima')::date = p_dia
      order by e.usuario_id, e.creado_en desc
    )
    select jsonb_build_object(
      'ordenes', coalesce((select jsonb_agg(jsonb_build_object(
          'id', o.id, 'numero', o.numero, 'estado', o.estado, 'cliente', o.cliente, 'sitio', o.sitio,
          'latitud', o.latitud, 'longitud', o.longitud, 'tecnico', o.tecnico) order by o.numero)
        from o where o.latitud is not null), '[]'::jsonb),
      'sin_coordenadas', (select count(*) from o where o.latitud is null),
      'tecnicos', coalesce((select jsonb_agg(jsonb_build_object(
          'id', u.usuario_id, 'nombre', p.nombre_completo, 'latitud', u.latitud, 'longitud', u.longitud,
          'cuando', u.creado_en, 'orden_numero', ord.numero) order by p.nombre_completo)
        from ult u
        join public.perfiles p on p.id = u.usuario_id
        join public.ordenes ord on ord.id = u.orden_id), '[]'::jsonb)
    )
  );
end;
$$;
revoke all on function public.mapa_del_dia(date) from public;
grant execute on function public.mapa_del_dia(date) to authenticated, service_role;
