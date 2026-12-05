-- JornaTec Chat — migração aditiva. Não apaga nem altera tabelas existentes.
-- Execute no Supabase SQL Editor. Bucket privado para anexos de até 20 MB.
create extension if not exists pgcrypto;

create table if not exists public.chat_conversations (
  id uuid primary key default gen_random_uuid(),
  title text not null default 'Conversa',
  kind text not null default 'direct' check (kind in ('direct','group')),
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create table if not exists public.chat_members (
  conversation_id uuid not null references public.chat_conversations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('owner','moderator','member')),
  joined_at timestamptz not null default now(),
  primary key (conversation_id,user_id)
);
create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.chat_conversations(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  body text not null default '' check (char_length(body) <= 5000),
  attachment_name text,
  attachment_path text,
  attachment_type text,
  attachment_size bigint check (attachment_size is null or attachment_size <= 20971520),
  created_at timestamptz not null default now(),
  constraint chat_message_has_content check (length(trim(body)) > 0 or attachment_path is not null)
);
-- Compatibilidade com instalações anteriores: permite sala pública na coluna kind.
do $$
declare c record;
begin
  for c in
    select conname from pg_constraint
    where conrelid='public.chat_conversations'::regclass
      and contype='c'
      and pg_get_constraintdef(oid) ilike '%kind%'
  loop
    execute format('alter table public.chat_conversations drop constraint %I', c.conname);
  end loop;
  alter table public.chat_conversations
    add constraint chat_conversations_kind_check check (kind in ('public','direct','group'));
end $$;

create index if not exists chat_members_user_idx on public.chat_members(user_id);
create index if not exists chat_messages_conversation_created_idx on public.chat_messages(conversation_id,created_at);

-- Função SECURITY DEFINER evita recursão entre políticas RLS das tabelas de chat.
create or replace function public.jornatec_is_chat_member(p_conversation_id uuid, p_user_id uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.chat_members m
    where m.conversation_id = p_conversation_id and m.user_id = p_user_id
  );
$$;
revoke all on function public.jornatec_is_chat_member(uuid,uuid) from public;
grant execute on function public.jornatec_is_chat_member(uuid,uuid) to authenticated;

alter table public.chat_conversations enable row level security;
alter table public.chat_members enable row level security;
alter table public.chat_messages enable row level security;

drop policy if exists "chat conversation members can read" on public.chat_conversations;
create policy "chat conversation members can read" on public.chat_conversations
 for select to authenticated using (
   (kind = 'public' or public.jornatec_is_chat_member(id,auth.uid()))
 );
drop policy if exists "authenticated can create own chat" on public.chat_conversations;
create policy "authenticated can create own chat" on public.chat_conversations
 for insert to authenticated with check (created_by=auth.uid());
drop policy if exists "creator can delete own empty chat" on public.chat_conversations;
-- Conversas de chat não podem ser apagadas pelo cliente; mensagens e histórico devem ser preservados.

drop policy if exists "members can read chat membership" on public.chat_members;
create policy "members can read chat membership" on public.chat_members
 for select to authenticated using (
   user_id=auth.uid() or public.jornatec_is_chat_member(conversation_id,auth.uid())
 );
drop policy if exists "conversation creator adds members" on public.chat_members;
create policy "conversation creator adds members" on public.chat_members
 for insert to authenticated with check (
   user_id=auth.uid() or exists(select 1 from public.chat_conversations c where c.id=conversation_id and c.created_by=auth.uid())
 );
drop policy if exists "member can leave chat" on public.chat_members;
create policy "member can leave chat" on public.chat_members for delete to authenticated using (user_id=auth.uid());

drop policy if exists "chat members read messages" on public.chat_messages;
create policy "chat members read messages" on public.chat_messages for select to authenticated using (
 public.jornatec_is_chat_member(conversation_id,auth.uid())
);
drop policy if exists "members send as themselves" on public.chat_messages;
create policy "members send as themselves" on public.chat_messages for insert to authenticated with check (
 sender_id=auth.uid() and public.jornatec_is_chat_member(conversation_id,auth.uid())
);
-- Mensagens publicadas são permanentes: remover a política de exclusão criada pela migração anterior.
drop policy if exists "sender deletes own message" on public.chat_messages;
-- Impede alterações/exclusões por caminhos normais do banco, inclusive quando há política permissiva antiga.
create or replace function public.jornatec_keep_chat_messages_immutable()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  raise exception 'Mensagens do JornaTec são permanentes e não podem ser editadas ou apagadas.' using errcode='42501';
end; $$;
drop trigger if exists jornatec_chat_messages_no_update_delete on public.chat_messages;
create trigger jornatec_chat_messages_no_update_delete
before update or delete on public.chat_messages
for each row execute function public.jornatec_keep_chat_messages_immutable();
-- Evita que a exclusão de uma conversa apague mensagens por cascata.
do $$ declare fk record; begin
  for fk in select conname from pg_constraint where conrelid='public.chat_messages'::regclass and contype='f'
    and confrelid='public.chat_conversations'::regclass loop
    execute format('alter table public.chat_messages drop constraint %I',fk.conname);
  end loop;
  alter table public.chat_messages add constraint chat_messages_conversation_id_fkey
    foreign key (conversation_id) references public.chat_conversations(id) on delete restrict;
end $$;

-- Bucket privado. Re-run safe: updates existing bucket config but never deletes files.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('jornatec-chat','jornatec-chat',false,20971520,
 array['image/jpeg','image/png','image/webp','image/gif','audio/mpeg','audio/mp4','audio/ogg','audio/webm','audio/wav','application/pdf','text/plain','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.ms-excel','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','application/vnd.oasis.opendocument.text','application/vnd.oasis.opendocument.spreadsheet'])
on conflict (id) do update set public=false,file_size_limit=20971520,allowed_mime_types=excluded.allowed_mime_types;

drop policy if exists "chat members read own conversation files" on storage.objects;
create policy "chat members read own conversation files" on storage.objects for select to authenticated using (
 bucket_id='jornatec-chat' and public.jornatec_is_chat_member((storage.foldername(name))[1]::uuid,auth.uid())
);
drop policy if exists "chat members upload to own folder" on storage.objects;
create policy "chat members upload to own folder" on storage.objects for insert to authenticated with check (
 bucket_id='jornatec-chat' and (storage.foldername(name))[2]=auth.uid()::text and public.jornatec_is_chat_member((storage.foldername(name))[1]::uuid,auth.uid())
);
drop policy if exists "chat members delete own files" on storage.objects;
create policy "chat members delete own files" on storage.objects for delete to authenticated using (
 bucket_id='jornatec-chat' and (storage.foldername(name))[2]=auth.uid()::text and public.jornatec_is_chat_member((storage.foldername(name))[1]::uuid,auth.uid())
);

-- Habilita publicação realtime para atualizações ao vivo, sem alterar tabelas antigas.
do $$ begin
 if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='chat_messages') then
  alter publication supabase_realtime add table public.chat_messages;
 end if;
exception when undefined_object then null;
end $$;
