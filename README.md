# JornalTec V64.0

A V64 está em reconstrução na branch `v64-foundation`. A aplicação legada V63 foi preservada como base funcional enquanto os módulos são migrados. A branch `main` não foi alterada.

## Projeto Supabase conectado

- Projeto: `jornal claude`
- Project ref: `qzvkycvtdfaodswcauzr`
- Região: `us-east-2`
- URL: `https://qzvkycvtdfaodswcauzr.supabase.co`

A configuração do navegador e dos serviços modulares usa as variáveis `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`. O arquivo `.env.example` já contém a URL e a chave pública anon do projeto oficial. Essa chave é destinada ao cliente; as permissões continuam sendo aplicadas pelo Auth e pelas políticas RLS.

**Nunca use a chave `service_role` no frontend.**

## Executar localmente

Requisitos: Node.js 20 ou superior e npm.

```bash
cp .env.example .env.local
npm install
npm run check:syntax
npm run dev
```

O Vite exibirá o endereço local, normalmente `http://localhost:5173`.

Para gerar a versão de produção:

```bash
npm run build
npm run preview
```

O arquivo `.env.local` é ignorado pelo Git. Não o envie ao repositório.

## Estrutura

- `index.html`: aplicação V63 preservada, agora com configuração Supabase injetada pelo Vite.
- `src/core/`: configuração e contratos básicos compartilhados.
- `src/services/supabase/`: cliente modular e operações de autenticação.
- `sql/migrations/`: migrações aplicadas e versionadas para V64.
- `docs/AUDITORIA-SUPABASE-JORNAL-CLAUDE-V64.md`: auditoria do projeto oficial.
- `docs/STATUS-IMPLEMENTACAO-V64.md`: estado real do trabalho.

## Estado atual

A conexão do código com o projeto Supabase oficial está configurada e os nomes das dez RPCs utilizadas foram conferidos no banco. Cinco migrações V64 foram aplicadas no projeto oficial, sem apagar tabelas, buckets ou registros existentes.

A V64 ainda não é uma versão final de produção. A migração de todos os módulos para a arquitetura modular, os testes ponta a ponta pelo navegador e a validação do build ainda precisam ser concluídos. Consulte o relatório de auditoria antes de executar novas alterações no banco.

## Segurança

- Não coloque chaves administrativas no cliente.
- Não desative RLS para contornar erros.
- Toda nova tabela deve ter políticas RLS coerentes com os cargos.
- Toda alteração de banco deve ser versionada em `sql/migrations/` e verificada no projeto oficial.
- A branch `main` e a versão legada devem permanecer preservadas até a aprovação da nova versão.
