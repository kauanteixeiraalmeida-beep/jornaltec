create table if not exists public.jornatec_image_consents (
  id uuid primary key default gen_random_uuid(),
  student_name text not null check (char_length(btrim(student_name)) between 2 and 120),
  guardian_name text not null check (char_length(btrim(guardian_name)) between 2 and 120),
  relationship text not null default 'Responsável legal' check (char_length(btrim(relationship)) between 2 and 60),
  consent_status text not null default 'pending' check (consent_status in ('pending','granted','denied','revoked')),
  signed_on date,
  valid_until date,
  evidence_reference text not null default '' check (char_length(evidence_reference) <= 255),
  notes text not null default '' check (char_length(notes) <= 500),
  created_by uuid not null references auth.users(id),
  updated_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (valid_until is null or signed_on is null or valid_until >= signed_on)
);
alter table public.jornatec_image_consents enable row level security;
revoke all on public.jornatec_image_consents from anon, authenticated;
grant select, insert, update, delete on public.jornatec_image_consents to authenticated;
drop policy if exists jornatec_image_consents_creator_select on public.jornatec_image_consents;
create policy jornatec_image_consents_creator_select on public.jornatec_image_consents for select to authenticated using (public.jornatec_is_creator());
drop policy if exists jornatec_image_consents_creator_insert on public.jornatec_image_consents;
create policy jornatec_image_consents_creator_insert on public.jornatec_image_consents for insert to authenticated with check (public.jornatec_is_creator() and created_by = (select auth.uid()));
drop policy if exists jornatec_image_consents_creator_update on public.jornatec_image_consents;
create policy jornatec_image_consents_creator_update on public.jornatec_image_consents for update to authenticated using (public.jornatec_is_creator()) with check (public.jornatec_is_creator() and updated_by = (select auth.uid()));
drop policy if exists jornatec_image_consents_creator_delete on public.jornatec_image_consents;
create policy jornatec_image_consents_creator_delete on public.jornatec_image_consents for delete to authenticated using (public.jornatec_is_creator());
