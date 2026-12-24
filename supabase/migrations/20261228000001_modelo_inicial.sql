-- Ruta Técnica · Modelo de datos inicial (Sprint 1, US-003)
-- Las políticas de acceso por rol llegan en el Sprint 2 (US-006). Mientras tanto,
-- todas las tablas tienen RLS activado y NINGUNA política salvo leer el propio perfil:
-- por defecto nadie puede leer ni escribir nada.

-- ---------------------------------------------------------------- tipos
create type public.rol_usuario as enum ('tecnico', 'supervisor', 'admin');

create type public.estado_orden as enum (
  'pendiente', 'asignada', 'en_camino', 'en_ejecucion', 'completada', 'cancelada'
);

create type public.prioridad_orden as enum ('baja', 'normal', 'alta', 'urgente');

create type public.resultado_paso as enum ('pendiente', 'hecho', 'no_aplica', 'con_observacion');

create type public.tipo_evidencia as enum ('foto', 'firma');

create type public.etiqueta_foto as enum ('antes', 'durante', 'despues');

-- ---------------------------------------------------------------- utilidades
create or replace function public.tocar_actualizado_en()
returns trigger
language plpgsql
as $$
begin
  new.actualizado_en := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------- empresas y personas
create table public.empresas (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (length(trim(nombre)) > 0),
  creado_en timestamptz not null default now()
);

create table public.perfiles (
  id uuid primary key references auth.users (id) on delete cascade,
  empresa_id uuid not null references public.empresas (id) on delete restrict,
  nombre_completo text not null check (length(trim(nombre_completo)) > 0),
  telefono text,
  rol public.rol_usuario not null,
  activo boolean not null default true,
  creado_en timestamptz not null default now()
);
create index perfiles_empresa_idx on public.perfiles (empresa_id);

-- ---------------------------------------------------------------- clientes y sitios
create table public.clientes (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas (id) on delete restrict,
  nombre text not null check (length(trim(nombre)) > 0),
  documento text,
  correo text,
  telefono text,
  creado_en timestamptz not null default now()
);
create index clientes_empresa_idx on public.clientes (empresa_id);

create table public.sitios (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas (id) on delete restrict,
  cliente_id uuid not null references public.clientes (id) on delete cascade,
  nombre text not null check (length(trim(nombre)) > 0),
  direccion text not null,
  referencia text,
  latitud numeric(9, 6) check (latitud between -90 and 90),
  longitud numeric(9, 6) check (longitud between -180 and 180),
  contacto_nombre text,
  contacto_telefono text,
  creado_en timestamptz not null default now(),
  check ((latitud is null) = (longitud is null))
);
create index sitios_cliente_idx on public.sitios (cliente_id);
create index sitios_empresa_idx on public.sitios (empresa_id);

-- ---------------------------------------------------------------- tipos de servicio y checklist
create table public.tipos_servicio (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas (id) on delete restrict,
  nombre text not null check (length(trim(nombre)) > 0),
  descripcion text,
  duracion_estimada_min integer check (duracion_estimada_min > 0),
  activo boolean not null default true,
  creado_en timestamptz not null default now()
);
create index tipos_servicio_empresa_idx on public.tipos_servicio (empresa_id);

create table public.tipo_servicio_pasos (
  id uuid primary key default gen_random_uuid(),
  tipo_servicio_id uuid not null references public.tipos_servicio (id) on delete cascade,
  orden integer not null check (orden > 0),
  descripcion text not null check (length(trim(descripcion)) > 0),
  obligatorio boolean not null default true,
  unique (tipo_servicio_id, orden)
);

-- ---------------------------------------------------------------- órdenes de trabajo
create sequence public.ordenes_numero_seq;

create table public.ordenes (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas (id) on delete restrict,
  numero bigint not null default nextval('public.ordenes_numero_seq'),
  cliente_id uuid not null references public.clientes (id) on delete restrict,
  sitio_id uuid not null references public.sitios (id) on delete restrict,
  tipo_servicio_id uuid references public.tipos_servicio (id) on delete set null,
  tecnico_id uuid references public.perfiles (id) on delete set null,
  prioridad public.prioridad_orden not null default 'normal',
  estado public.estado_orden not null default 'pendiente',
  descripcion text,
  programada_para timestamptz not null,
  creada_por uuid references public.perfiles (id) on delete set null,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  completada_en timestamptz,
  unique (empresa_id, numero),
  -- Una orden asignada o más avanzada debe tener técnico.
  check (estado in ('pendiente', 'cancelada') or tecnico_id is not null),
  check ((estado = 'completada') = (completada_en is not null))
);
create index ordenes_empresa_estado_idx on public.ordenes (empresa_id, estado);
create index ordenes_tecnico_fecha_idx on public.ordenes (tecnico_id, programada_para);
create index ordenes_sitio_idx on public.ordenes (sitio_id);

create trigger ordenes_actualizado
  before update on public.ordenes
  for each row execute function public.tocar_actualizado_en();

create table public.orden_pasos (
  id uuid primary key default gen_random_uuid(),
  orden_id uuid not null references public.ordenes (id) on delete cascade,
  orden integer not null check (orden > 0),
  descripcion text not null check (length(trim(descripcion)) > 0),
  obligatorio boolean not null default true,
  resultado public.resultado_paso not null default 'pendiente',
  observacion text,
  unique (orden_id, orden)
);

-- ---------------------------------------------------------------- evidencias y bitácora
create table public.evidencias (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas (id) on delete restrict,
  orden_id uuid not null references public.ordenes (id) on delete cascade,
  tipo public.tipo_evidencia not null,
  etiqueta public.etiqueta_foto,
  ruta_archivo text not null,
  latitud numeric(9, 6),
  longitud numeric(9, 6),
  tomada_en timestamptz not null default now(),
  creada_por uuid references public.perfiles (id) on delete set null,
  check (tipo = 'foto' or etiqueta is null)
);
create index evidencias_orden_idx on public.evidencias (orden_id);

create table public.eventos_orden (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas (id) on delete restrict,
  orden_id uuid not null references public.ordenes (id) on delete cascade,
  tipo text not null,
  estado_anterior public.estado_orden,
  estado_nuevo public.estado_orden,
  usuario_id uuid references public.perfiles (id) on delete set null,
  latitud numeric(9, 6),
  longitud numeric(9, 6),
  detalle jsonb not null default '{}'::jsonb,
  creado_en timestamptz not null default now()
);
create index eventos_orden_idx on public.eventos_orden (orden_id, creado_en);

-- ---------------------------------------------------------------- seguridad por defecto
alter table public.empresas enable row level security;
alter table public.perfiles enable row level security;
alter table public.clientes enable row level security;
alter table public.sitios enable row level security;
alter table public.tipos_servicio enable row level security;
alter table public.tipo_servicio_pasos enable row level security;
alter table public.ordenes enable row level security;
alter table public.orden_pasos enable row level security;
alter table public.evidencias enable row level security;
alter table public.eventos_orden enable row level security;

-- Única política del Sprint 1: cada persona puede leer su propio perfil
-- (la app lo necesita para saber el rol justo después de iniciar sesión).
create policy perfiles_leer_propio on public.perfiles
  for select to authenticated
  using (id = auth.uid());
