-- PROPOSTA (nao aplicada): ampliacao segura das configuracoes do JornalTec.
-- Revisar a estrutura real do projeto antes de aplicar.
-- As colunas publicas abaixo nao devem conter segredos; a leitura publica ja existe
-- em jornatec_site_settings e serve ao portal sem login.

alter table public.jornatec_site_settings
  add column if not exists logo_url text not null default '' check (char_length(logo_url) <= 2048),
  add column if not exists favicon_url text not null default '' check (char_length(favicon_url) <= 2048),
  add column if not exists footer_text text not null default '' check (char_length(footer_text) <= 500),
  add column if not exists contact_email text not null default '' check (char_length(contact_email) <= 254),
  add column if not exists seo_title text not null default '' check (char_length(seo_title) <= 80),
  add column if not exists seo_description text not null default '' check (char_length(seo_description) <= 320),
  add column if not exists social_links jsonb not null default '[]'::jsonb
    check (
      case
        when jsonb_typeof(social_links) = 'array'
          then jsonb_array_length(social_links) <= 8
        else false
      end
    );

-- Permissao UPDATE por coluna: a policy existente jornatec_site_settings_creator_update
-- continua sendo a barreira de linha e valida public.jornatec_is_creator().
grant update (
  logo_url, favicon_url, footer_text, contact_email,
  seo_title, seo_description, social_links
) on public.jornatec_site_settings to authenticated;

-- Configuracoes operacionais/privadas nunca devem compartilhar a tabela publica,
-- pois jornatec_site_settings possui leitura para anon e authenticated.
create table if not exists public.jornatec_site_controls (
  id boolean primary key default true check (id),
  comments_enabled boolean not null default true,
  maintenance_mode boolean not null default false,
  maintenance_message text not null default 'O JornalTec esta em manutencao. Voltaremos em breve.'
    check (char_length(maintenance_message) <= 500),
  max_upload_mb integer not null default 20 check (max_upload_mb between 1 and 100),
  allowed_upload_types jsonb not null default '["image/*","video/*","audio/*","application/pdf"]'::jsonb
    check (
      case
        when jsonb_typeof(allowed_upload_types) = 'array'
          then jsonb_array_length(allowed_upload_types) <= 30
        else false
      end
    ),
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

alter table public.jornatec_site_controls enable row level security;
revoke all on public.jornatec_site_controls from public, anon, authenticated;
grant select on public.jornatec_site_controls to authenticated;
grant update (
  comments_enabled, maintenance_mode, maintenance_message,
  max_upload_mb, allowed_upload_types, updated_by, updated_at
) on public.jornatec_site_controls to authenticated;

drop policy if exists jornatec_site_controls_creator_read on public.jornatec_site_controls;
create policy jornatec_site_controls_creator_read
  on public.jornatec_site_controls for select to authenticated
  using (public.jornatec_is_creator());

drop policy if exists jornatec_site_controls_creator_update on public.jornatec_site_controls;
create policy jornatec_site_controls_creator_update
  on public.jornatec_site_controls for update to authenticated
  using (public.jornatec_is_creator())
  with check (public.jornatec_is_creator());

insert into public.jornatec_site_controls (id)
values (true)
on conflict (id) do nothing;

-- Intencionalmente nao ha SELECT para anon nem policy publica nesta tabela.
-- Nenhuma rotina de manutencao, comentarios ou upload passa a obedecer estes valores
-- ate que a aplicacao implemente e teste cada ponto de enforcement.
