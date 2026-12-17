# JornalTec — versão V64

O JornalTec é uma plataforma de comunicação escolar com portal público, área autenticada, publicações, eventos, enquetes, chat e ferramentas administrativas.

## Publicação

- **Site:** https://kauanteixeiraalmeida-beep.github.io/jornaltec/
- **Branch publicada:** `main`
- **Build:** Vite, com saída em `dist/`
- **Publicação:** GitHub Actions, pelo workflow `.github/workflows/deploy-pages.yml`

O workflow valida a sintaxe, executa os testes administrativos, compila a aplicação e verifica a configuração pública do Supabase antes de publicar. Ele também aguarda o processo legado do GitHub Pages para impedir que o artefato Jekyll substitua a versão compilada pelo Vite.

## Executar localmente

Requisitos: Node.js 20 ou superior e npm.

```bash
git checkout main
git pull origin main
cp .env.example .env.local
npm install
npm run check:syntax
npm run test:admin
npm run dev
```

Para validar a versão de produção:

```bash
npm run build
npm run preview
```

O Vite usa a base `/jornaltec/`, necessária para os caminhos do GitHub Pages. O arquivo `.env.local` é ignorado pelo Git.

## Supabase

- Projeto oficial: `jornal claude`
- Project ref: `qzvkycvtdfaodswcauzr`
- Região: `us-east-2`
- URL: `https://qzvkycvtdfaodswcauzr.supabase.co`

O `.env.example` contém somente a configuração pública destinada ao navegador. **Nunca coloque a chave `service_role` ou qualquer segredo administrativo no frontend ou no repositório.**

## Estado verificado em 17/12/2026

- Os testes de sintaxe e contratos administrativos passaram.
- O build Vite de produção passou e confirmou a substituição das variáveis públicas.
- A publicação pelo workflow Vite foi concluída com sucesso no commit `841ec0dd489cec89c1e3d8790dbb2ee6bffd42b9`.
- A auditoria somente leitura encontrou 11 publicações com 11 arquivos correspondentes no bucket `documents`, além de registros de eventos e chat.
- Ainda falta um teste ponta a ponta no navegador com contas reais. Portanto, não se afirma que todos os módulos estejam completos ou que todos os fluxos tenham sido validados.

Consulte `docs/REVISAO-INTEGRAL-JORNALTEC-V64.md` para o inventário das páginas administrativas e a lista de funcionalidades parciais ou ainda não conectadas.

## Segurança e preservação

- Manter RLS habilitado.
- Não executar os arquivos SQL históricos em lote.
- Não remover tabelas, buckets ou dados para contornar falhas.
- Revisar funções privilegiadas e políticas antes de alterar o banco.
- Fazer mudanças incrementais e validar antes de publicar.
