-- JornaTec V27: migração aditiva para Realtime e preservação de mensagens/comentários.
-- NÃO apaga tabelas, conversas, mensagens, comentários nem arquivos existentes.
-- Faça backup e execute uma vez no Supabase SQL Editor.

-- A sala pública é usada pelo HTML atual, portanto precisa ser um valor válido.
do $$
begin
  if to_regclass('public.chat_conversations') is not null then
    alter table public.chat_conversations drop constraint if exists chat_conversations_kind_check;
    alter table public.chat_conversations add constraint chat_conversations_kind_check
      check (kind in ('direct','group','public'));
  end if;
end $$;

-- Política de leitura: a sala pública pode ser descoberta; conversas privadas exigem associação.
drop policy if exists "chat conversation members can read" on public.chat_conversations;
create policy "chat conversation members can read" on public.chat_conversations
 for select to authenticated using (
   kind = 'public' or public.jornatec_is_chat_member(id,auth.uid())
 );

-- Função de proteção: não permite UPDATE/DELETE em mensagens/comentários já publicados.
create or replace function public.jornatec_preserve_published_record()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  raise exception 'Este registro publicado é permanente e não pode ser alterado nem apagado.' using errcode='55000';
end;
$$;

-- Remove a política de exclusão de mensagens da migração anterior e bloqueia via trigger.
drop policy if exists "sender deletes own message" on public.chat_messages;
drop trigger if exists jornatec_chat_messages_preserve on public.chat_messages;
create trigger jornatec_chat_messages_preserve
 before update or delete on public.chat_messages
 for each row execute function public.jornatec_preserve_published_record();

-- Comentários: protege a tabela usada pela versão atual do app, se ela existir.
do $$
begin
 if to_regclass('public.comments') is not null then
   drop trigger if exists jornatec_comments_preserve on public.comments;
   create trigger jornatec_comments_preserve
     before update or delete on public.comments
     for each row execute function public.jornatec_preserve_published_record();
 end if;
end $$;

-- Publica tabelas existentes no Supabase Realtime. Tabelas ausentes são ignoradas.
do $$
declare t text;
begin
  foreach t in array array['documents','events','interviews','comments','chat_messages','chat_conversations','chat_members'] loop
    if exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename=t) then
      null;
    elsif to_regclass('public.'||t) is not null then
      begin
        execute format('alter publication supabase_realtime add table public.%I',t);
      exception when duplicate_object then null;
      end;
    end if;
  end loop;
exception when undefined_object then
  raise notice 'A publicação supabase_realtime não existe; habilite Realtime no painel do Supabase.';
end $$;
