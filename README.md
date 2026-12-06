# JornalTec V64.0 — Reconstrução Completa

Esta é a área de trabalho inicial da V64.0. A V63.0 original foi preservada em `index.html`; a primeira entrega prepara execução local, validação sintática e documentação da auditoria.

## Requisitos

- Node.js 20 ou superior
- npm

## Conexão com o Supabase oficial

A aplicação está configurada para o projeto `jornal claude` (`qzvkycvtdfaodswcauzr`). A URL e a chave pública anon ficam em variáveis de ambiente; o Vite injeta os valores no HTML e os serviços em `src/services/supabase/` usam as mesmas variáveis. O arquivo `.env.example` contém somente a configuração pública. Nunca use `service_role` no navegador.

Antes de iniciar localmente, copie `.env.example` para `.env.local`. O `.env.local` é ignorado pelo Git.

## Executar localmente

```bash
npm install
npm run check:syntax
npm run dev
```

O Vite exibirá o endereço local no terminal (normalmente `http://localhost:5173`).

## Gerar build

```bash
npm run build
npm run preview
```

## Estrutura

- `index.html`: aplicação legada V63 preservada e servida pelo Vite, agora lendo a conexão Supabase por variáveis de ambiente.
- `docs/AUDITORIA-INICIAL-V64.md`: achados confirmados na auditoria.
- `docs/LEIA-ME-V63.0-ORIGINAL.txt`: instruções originais da versão de partida.
- `sql/historico/`: 23 conteúdos SQL distintos extraídos do histórico recebido.
- `tests/check-inline-js.mjs`: validação sintática dos scripts inline.

## Segurança e banco

Não coloque `service_role` no frontend ou neste repositório. O HTML e os serviços modulares usam `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`; a chave anon é pública por definição e as permissões reais dependem de RLS. As políticas e funções do projeto oficial foram auditadas e as correções aplicadas estão documentadas em `docs/AUDITORIA-SUPABASE-JORNAL-CLAUDE-V64.md`.

## Estado da entrega

A V64.0 ainda não está completa. Esta etapa é uma base executável e auditável, não uma declaração de que todos os módulos planejados já foram implementados. Consulte `docs/AUDITORIA-INICIAL-V64.md`.

> Nota desta etapa: a validação sintática dos scripts inline passou. A instalação de dependências não terminou neste ambiente; por isso, o build Vite ainda precisa ser executado após `npm install` em uma máquina com acesso ao registro npm.

## Auditoria do projeto Supabase oficial

O projeto oficial confirmado é `jornal claude` (`qzvkycvtdfaodswcauzr`). A auditoria e a primeira correção aplicada estão documentadas em [docs/AUDITORIA-SUPABASE-JORNAL-CLAUDE-V64.md](docs/AUDITORIA-SUPABASE-JORNAL-CLAUDE-V64.md). A migração corrigiu a validação do cargo Leitores (nível 5) e restringiu a execução anônima de funções privilegiadas. A V64 continua em desenvolvimento e ainda não deve ser considerada pronta para produção.
