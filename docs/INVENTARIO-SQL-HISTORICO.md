# Inventário dos SQLs históricos

O manifesto completo (`MANIFESTO-SQL.csv`) lista as 64 ocorrências nos ZIPs, com caminho original, tamanho e SHA-256. A pasta `historico/` mantém uma cópia de cada um dos 23 conteúdos distintos.

| Arquivo preservado | Tabelas criadas | Funções criadas | Policies |
|---|---|---|---:|
| `01-MIGRACAO-V58.2-leitores-e-cargos.sql` | — | `jornatec_set_default_reader_role` | 0 |
| `02-MIGRACAO-SUPABASE.sql` | — | — | 2 |
| `03-MIGRACAO-SUPABASE.sql` | — | — | 4 |
| `04-MIGRACAO-SUPABASE.sql` | — | — | 4 |
| `05-JornalTec-V59-migracao-supabase.sql` | — | `jornatec_guard_user_level`, `jornatec_has_internal_access`, `jornatec_can_publish`, `jornatec_chat_directory` | 10 |
| `06-MIGRACAO-SUPABASE.sql` | — | `jornatec_can_delete_editorial_content` | 9 |
| `07-MIGRACAO-SUPABASE.sql` | — | `jornatec_can_delete_editorial_content`, `jornatec_can_delete_editorial_content` | 14 |
| `08-MIGRACAO-V62.4-AREA-ADMINISTRATIVA.sql` | `jornatec_editorial_queue`, `jornatec_editorial_versions`, `jornatec_editorial_trash`, `jornatec_admin_audit` | `jornatec_can_delete_editorial_content`, `jornatec_current_access_level`, `jornatec_can_administer_editorial`, `jornatec_can_review_editorial`, `jornatec_transition_editorial_item`, `jornatec_save_editorial_version`, `jornatec_move_editorial_to_trash`, `jornatec_restore_editorial_from_trash`, `jornatec_mark_due_editorial_items_published` | 14 |
| `09-MIGRACAO-V62.8-CORRECAO-EVENTOS-REALTIME.sql` | — | `jornatec_delete_event` | 0 |
| `10-MIGRACAO-V62.9-EXCLUSAO-EVENTOS.sql` | — | `jornatec_delete_event` | 0 |
| `11-JornaTec-chat-diretorio-migration.sql` | — | `jornatec_chat_directory` | 0 |
| `12-JornaTec-V27-Realtime-preservacao.sql` | — | `jornatec_preserve_published_record` | 1 |
| `13-JornaTec-V32-chat-preservacao.sql` | — | `jornatec_prevent_chat_message_mutation` | 1 |
| `14-JornaTec-Supabase-SQL-FINAL.sql` | `profiles`, `documents`, `categories`, `events`, `event_options`, `event_votes`, `comments`, `publication_settings` | `cast_event_vote`, `handle_new_user` | 32 |
| `15-JornaTec-Supabase-SQL-FINAL-v2.sql` | `profiles`, `documents`, `categories`, `events`, `event_options`, `event_votes`, `comments`, `publication_settings` | `cast_event_vote`, `handle_new_user` | 32 |
| `16-JornaTec-Supabase-SQL-FINAL-v3.sql` | `profiles`, `documents`, `categories`, `events`, `event_options`, `event_votes`, `comments`, `publication_settings`, `notifications` | `cast_event_vote`, `handle_new_user`, `notify_new_document`, `notify_new_event` | 37 |
| `17-JornaTec-Supabase-SQL-FINAL-v4.sql` | `profiles`, `documents`, `categories`, `events`, `event_options`, `event_votes`, `comments`, `publication_settings`, `notifications` | `cast_event_vote`, `handle_new_user`, `notify_new_document`, `notify_new_event` | 37 |
| `18-JornaTec-Supabase-SQL-UNICO.sql` | `profiles`, `documents`, `categories`, `events`, `event_options`, `event_votes`, `comments`, `publication_settings` | `handle_new_user` | 33 |
| `19-JornaTec-Supabase-SQL-UNICO-CORRIGIDO.sql` | `profiles`, `documents`, `categories`, `events`, `event_options`, `event_votes`, `comments`, `publication_settings` | `handle_new_user` | 33 |
| `20-JornaTec-Chat-migracao-Supabase.sql` | `chat_conversations`, `chat_members`, `chat_messages` | `jornatec_is_chat_member` | 12 |
| `21-JornaTec-Chat-migracao-Supabase.sql` | `chat_conversations`, `chat_members`, `chat_messages` | `jornatec_is_chat_member` | 12 |
| `22-JornaTec-Chat-migracao-Supabase.sql` | `chat_conversations`, `chat_members`, `chat_messages` | `jornatec_is_chat_member` | 11 |
| `23-JornaTec-Chat-migracao-Supabase.sql` | `chat_conversations`, `chat_members`, `chat_messages` | `jornatec_is_chat_member`, `jornatec_keep_chat_messages_immutable` | 10 |

## Atenção à sequência

- Os SQLs `FINAL`, `FINAL-v2`, `FINAL-v3`, `FINAL-v4` e `UNICO` são snapshots históricos da primeira geração; não são uma migração segura para reaplicar por cima de um banco que já evoluiu.
- As migrações V27/V32 modificam políticas e triggers de preservação de chat/comentários. Precisam ser avaliadas junto com a política de moderação desejada.
- As migrações V62.4/V62.5 criam fila editorial, versões, lixeira e auditoria. A própria migração comenta que publicação agendada depende de Edge Function/cron no servidor.
- V62.8 e V62.9 substituem a mesma função `jornatec_delete_event`; V62.9 é posterior, mas a regra de autorização precisa ser reconciliada com o nível 0 e a função `jornatec_is_creator()` instalada.
- V58.2 introduz o nível 5 (Leitores), embora algumas partes da interface trabalhem com a hierarquia antiga 0–4. A autorização V64 deve contemplar o nível 5.

## Limite desta análise

Os SQLs são fontes históricas de alterações, não um dump atual do schema. A existência de uma tabela ou policy num script não comprova que ela está instalada agora, nem que o conteúdo atual do banco coincide com a migração.