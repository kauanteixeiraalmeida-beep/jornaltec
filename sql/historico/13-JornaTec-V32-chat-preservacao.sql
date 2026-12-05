-- JornaTec V32: ajuste aditivo para sala pública e preservação de mensagens.
-- Faça backup antes. Não apaga tabelas nem registros existentes.
begin;

-- A interface usa kind='public'; a restrição antiga aceitava apenas direct/group.
alter table public.chat_conversations
  drop constraint if exists chat_conversations_kind_check;
alter table public.chat_conversations
  add constraint chat_conversations_kind_check
  check (kind in ('public','direct','group'));

-- Membros podem ler as conversas das quais participam; a sala pública pode ser descoberta.
drop policy if exists "chat conversation members can read" on public.chat_conversations;
create policy "chat conversation members can read" on public.chat_conversations
for select to authenticated using (
  kind = 'public' or public.jornatec_is_chat_member(id, auth.uid())
);

-- Remove a política antiga que permitia ao remetente excluir mensagens.
drop policy if exists "sender deletes own message" on public.chat_messages;

-- Bloqueia UPDATE/DELETE de mensagens no fluxo normal do banco.
create or replace function public.jornatec_prevent_chat_message_mutation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  raise exception 'Mensagens publicadas no JornaTec são permanentes. Envie uma nova mensagem para corrigir.';
end;
$$;
drop trigger if exists jornatec_chat_messages_immutable on public.chat_messages;
create trigger jornatec_chat_messages_immutable
before update or delete on public.chat_messages
for each row execute function public.jornatec_prevent_chat_message_mutation();

commit;

-- Nota: não executa DROP TABLE nem apaga conversas ou mensagens.
-- O trigger protege contra operações comuns; um administrador com privilégios de banco
-- pode alterar triggers/estrutura. Backups e controle de credenciais continuam necessários.
