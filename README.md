# JornalTec — atualização V64

A V64 é uma **atualização incremental do JornalTec existente**. O objetivo é preservar a aplicação que já funciona, corrigir pontos específicos e melhorar a integração com o Supabase, sem reconstruir o produto do zero.

A versão publicada continua preservada na branch `main`. O trabalho de atualização acontece isoladamente na branch `v64-foundation`, para que nenhuma mudança incompleta substitua o aplicativo em uso.

## Supabase oficial

- Projeto: `jornal claude`
- Project ref: `qzvkycvtdfaodswcauzr`
- Região: `us-east-2`
- URL: `https://qzvkycvtdfaodswcauzr.supabase.co`

A aplicação legada e os serviços modulares usam a mesma configuração pública do Supabase, por meio de `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`. O arquivo `.env.example` contém a URL e a chave pública anon do projeto oficial. A chave anon é destinada ao cliente e continua sujeita ao Auth e às políticas RLS.

**Nunca coloque a chave `service_role` no navegador ou no repositório.**

## Executar no computador

Requisitos: Node.js 20 ou superior e npm.

```bash
git checkout v64-foundation
git pull origin v64-foundation
cp .env.example .env.local
npm install
npm run check:syntax
npm run dev
```

Para gerar e visualizar a versão de produção:

```bash
npm run build
npm run preview
```

O Vite usa a base `/jornaltec/` para manter os caminhos corretos quando o app for publicado no GitHub Pages. O arquivo `.env.local` é ignorado pelo Git.

## O que está sendo atualizado

- Preservação do aplicativo legado como base funcional.
- Centralização da configuração do Supabase.
- Correções incrementais de autenticação, dados, permissões e persistência.
- Verificações automáticas de sintaxe e build antes de publicar.
- Evolução gradual dos módulos, sem remover recursos existentes por suposição.

## Estado real

A conexão do código com o projeto Supabase oficial está configurada e os nomes das RPCs usadas pelo app foram conferidos no banco. Cinco migrações V64 foram aplicadas no projeto oficial, sem apagar tabelas, buckets ou registros existentes.

A validação automática de sintaxe e build está sendo preparada na branch `v64-foundation`. Ainda não há confirmação de teste ponta a ponta no navegador nem de publicação da V64 no endereço público. A branch `main` permanece intocada até a validação e aprovação da atualização.

## Segurança e preservação

- Não desativar RLS para contornar erros.
- Não expor chaves administrativas.
- Não executar arquivos SQL históricos em lote.
- Inspecionar políticas e funções antes de qualquer alteração no banco.
- Preservar dados, funcionalidades e a versão publicada durante a atualização.
