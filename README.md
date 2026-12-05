# JornalTec V64.0 — Reconstrução Completa

Esta é a área de trabalho inicial da V64.0. A V63.0 original foi preservada em `index.html`; a primeira entrega prepara execução local, validação sintática e documentação da auditoria.

## Requisitos

- Node.js 20 ou superior
- npm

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

- `index.html`: base funcional V63.0 preservada nesta etapa.
- `docs/AUDITORIA-INICIAL-V64.md`: achados confirmados na auditoria.
- `docs/LEIA-ME-V63.0-ORIGINAL.txt`: instruções originais da versão de partida.
- `sql/historico/`: 23 conteúdos SQL distintos extraídos do histórico recebido.
- `tests/check-inline-js.mjs`: validação sintática dos scripts inline.

## Segurança e banco

Não coloque `service_role` no frontend ou neste repositório. O arquivo `.env.example` é apenas referência para a futura modularização; a V63.0 ainda preserva a configuração pública original dentro do HTML. A consolidação final do SQL depende da comparação com o schema atualmente instalado no Supabase.

## Estado da entrega

A V64.0 ainda não está completa. Esta etapa é uma base executável e auditável, não uma declaração de que todos os módulos planejados já foram implementados. Consulte `docs/AUDITORIA-INICIAL-V64.md`.

> Nota desta etapa: a validação sintática dos scripts inline passou. A instalação de dependências não terminou neste ambiente; por isso, o build Vite ainda precisa ser executado após `npm install` em uma máquina com acesso ao registro npm.
