-- Applied in Supabase as 20261218000711_create_reader_suggestions_with_rls.sql
create table if not exists public.jornatec_reader_suggestions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 4 and 120),
  body text not null check (char_length(btrim(body)) between 10 and 3000),
  status text not null default 'new'
    check (status in ('new','in_review','accepted','rejected')),
  admin_note text,
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists jornatec_reader_suggestions_created_idx on public.jornatec_reader_suggestions (created_at desc);
create index if not exists jornatec_reader_suggestions_user_idx on public.jornatec_reader_suggestions (user_id, created_at desc);
alter table public.jornatec_reader_suggestions enable row level security;
grant select, insert, update on public.jornatec_reader_suggestions to authenticated;
create policy jt_reader_suggestions_read on public.jornatec_reader_suggestions for select to authenticated
  using ((select auth.uid()) = user_id or (select public.jornatec_can_administer_editorial()));
create policy jt_reader_suggestions_insert on public.jornatec_reader_suggestions for insert to authenticated
  with check ((select auth.uid()) = user_id and status = 'new' and reviewed_by is null and reviewed_at is null and admin_note is null);
create policy jt_reader_suggestions_admin_update on public.jornatec_reader_suggestions for update to authenticated
  using ((select public.jornatec_can_administer_editorial()))
  with check ((select public.jornatec_can_administer_editorial()));
