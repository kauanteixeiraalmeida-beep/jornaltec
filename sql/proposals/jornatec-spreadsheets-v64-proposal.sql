-- PROPOSTA NÃO APLICADA — planilhas persistentes do JornalTec V64.
-- Revisar antes de executar no projeto Supabase.
-- O cliente deve atualizar updated_at explicitamente a cada edição.
begin;

create table public.jornatec_spreadsheets (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 160),
  description text not null default '' check (char_length(description) <= 2000),
  workbook jsonb not null default '{"sheets":[]}'::jsonb
    check (jsonb_typeof(workbook) = 'object' and octet_length(workbook::text) <= 1048576),
  status text not null default 'draft'
    check (status in ('draft','published','archived')),
  is_public boolean not null default false,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint jornatec_spreadsheets_public_only_when_published
    check (not is_public or status = 'published')
);

create index jornatec_spreadsheets_owner_updated_idx
  on public.jornatec_spreadsheets (owner_id, updated_at desc);
create index jornatec_spreadsheets_public_updated_idx
  on public.jornatec_spreadsheets (updated_at desc)
  where is_public and status = 'published';

create table public.jornatec_spreadsheet_versions (
  id uuid primary key default gen_random_uuid(),
  spreadsheet_id uuid not null
    references public.jornatec_spreadsheets(id) on delete cascade,
  version_number integer not null check (version_number > 0),
  snapshot jsonb not null
    check (jsonb_typeof(snapshot) = 'object' and octet_length(snapshot::text) <= 1048576),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  unique (spreadsheet_id, version_number)
);

create index jornatec_spreadsheet_versions_parent_idx
  on public.jornatec_spreadsheet_versions (spreadsheet_id, version_number desc);

alter table public.jornatec_spreadsheets enable row level security;
alter table public.jornatec_spreadsheet_versions enable row level security;

-- GRANT expresso: tabelas novas no schema public não são automaticamente
-- expostas pela Data API em projetos sujeitos à política de 30/10/2026.
grant select on public.jornatec_spreadsheets to anon, authenticated;
grant insert, update, delete on public.jornatec_spreadsheets to authenticated;
grant select, insert on public.jornatec_spreadsheet_versions to authenticated;

create policy jornatec_spreadsheets_anon_published_read
  on public.jornatec_spreadsheets for select to anon
  using (is_public is true and status = 'published');

create policy jornatec_spreadsheets_authenticated_read
  on public.jornatec_spreadsheets for select to authenticated
  using (
    owner_id = (select auth.uid())
    or public.jornatec_can_administer_editorial()
    or (is_public is true and status = 'published')
  );

create policy jornatec_spreadsheets_insert_editorial
  on public.jornatec_spreadsheets for insert to authenticated
  with check (
    owner_id = (select auth.uid())
    and public.jornatec_can_publish()
  );

create policy jornatec_spreadsheets_update_owner_or_admin
  on public.jornatec_spreadsheets for update to authenticated
  using (
    owner_id = (select auth.uid())
    or public.jornatec_can_administer_editorial()
  )
  with check (
    owner_id = (select auth.uid())
    or public.jornatec_can_administer_editorial()
  );

create policy jornatec_spreadsheets_delete_editorial
  on public.jornatec_spreadsheets for delete to authenticated
  using (public.jornatec_can_delete_editorial_content());

create policy jornatec_spreadsheet_versions_read_owner_or_admin
  on public.jornatec_spreadsheet_versions for select to authenticated
  using (
    exists (
      select 1
      from public.jornatec_spreadsheets s
      where s.id = spreadsheet_id
        and (
          s.owner_id = (select auth.uid())
          or public.jornatec_can_administer_editorial()
        )
    )
  );

create policy jornatec_spreadsheet_versions_insert_owner_or_admin
  on public.jornatec_spreadsheet_versions for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and exists (
      select 1
      from public.jornatec_spreadsheets s
      where s.id = spreadsheet_id
        and (
          s.owner_id = (select auth.uid())
          or public.jornatec_can_administer_editorial()
        )
    )
  );

commit;
