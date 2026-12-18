create table if not exists public.jornatec_site_settings (
  id boolean primary key default true check (id),
  public_title text not null default 'JornalTec' check (char_length(btrim(public_title)) between 2 and 80),
  tagline text not null default 'Portal Escolar e Central de Comunicação' check (char_length(btrim(tagline)) between 2 and 180),
  homepage_message text not null default '' check (char_length(homepage_message) <= 500),
  homepage_highlights jsonb not null default '[]'::jsonb check (jsonb_typeof(homepage_highlights) = 'array' and jsonb_array_length(homepage_highlights) <= 6),
  theme text not null default 'classic' check (theme in ('classic','light','dark')),
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table public.jornatec_site_settings enable row level security;
revoke all on public.jornatec_site_settings from anon, authenticated;
grant select on public.jornatec_site_settings to anon, authenticated;
grant update (public_title, tagline, homepage_message, homepage_highlights, theme, updated_by, updated_at) on public.jornatec_site_settings to authenticated;
drop policy if exists jornatec_site_settings_public_read on public.jornatec_site_settings;
create policy jornatec_site_settings_public_read on public.jornatec_site_settings for select to anon, authenticated using (true);
drop policy if exists jornatec_site_settings_creator_update on public.jornatec_site_settings;
create policy jornatec_site_settings_creator_update on public.jornatec_site_settings for update to authenticated using (public.jornatec_is_creator()) with check (public.jornatec_is_creator());
insert into public.jornatec_site_settings (id) values (true) on conflict (id) do nothing;
