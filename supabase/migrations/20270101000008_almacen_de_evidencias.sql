-- Sprint 5 · Fotos en Supabase Storage: un bucket privado; el nombre del archivo empieza por
-- «empresa/orden/». Se puede subir y leer solo si la orden es visible para quien llama (RLS de
-- `ordenes`); nadie edita ni borra archivos desde la API.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('evidencias', 'evidencias', false, 5242880, array['image/jpeg', 'image/png'])
on conflict (id) do nothing;

create policy evidencias_archivos_leer on storage.objects
  for select to authenticated
  using (
    bucket_id = 'evidencias'
    and exists (
      select 1 from public.ordenes o
      where o.id::text = (storage.foldername(name))[2] and o.empresa_id::text = (storage.foldername(name))[1]
    )
  );

create policy evidencias_archivos_subir on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'evidencias'
    and exists (
      select 1 from public.ordenes o
      where o.id::text = (storage.foldername(name))[2] and o.empresa_id::text = (storage.foldername(name))[1]
    )
  );
