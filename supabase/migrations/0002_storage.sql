-- Storage buckets: documents + mission photos. Paths are org-scoped: org/{...}
insert into storage.buckets (id, name, public) values
  ('documents', 'documents', false),
  ('mission-photos', 'mission-photos', false)
on conflict (id) do nothing;

-- Helpers
create or replace function storage_org_path(name text) returns text
language sql immutable as $$
  select split_part(name, '/', 1)
$$;

-- Documents: org members read; uploads authenticated (client/producer check in app layer)
create policy "documents read" on storage.objects
  for select using (
    bucket_id = 'documents'
    and storage_org_path(name) = current_org_id()::text
  );

create policy "documents insert" on storage.objects
  for insert with check (
    bucket_id = 'documents'
    and storage_org_path(name) = current_org_id()::text
    and auth.role() = 'authenticated'
  );

-- Mission photos: partner writes into own folder partnerId/..., org reads
create policy "mission photos insert" on storage.objects
  for insert with check (
    bucket_id = 'mission-photos'
    and auth.role() = 'authenticated'
    and split_part(name, '/', 2) = auth.uid()::text
  );

create policy "mission photos read" on storage.objects
  for select using (
    bucket_id = 'mission-photos'
    and storage_org_path(name) = current_org_id()::text
  );
