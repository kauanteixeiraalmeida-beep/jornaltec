import fs from "node:fs";
import assert from "node:assert/strict";

const html = fs.readFileSync("index.html", "utf8");

function functionBody(source, signature) {
  const start = source.indexOf(signature);
  assert.notEqual(start, -1, `Função não encontrada: ${signature}`);
  const end = source.indexOf("\n}", start);
  assert.notEqual(end, -1, `Fim da função não encontrado: ${signature}`);
  return source.slice(start, end + 2);
}

const publicDocuments = functionBody(html, "async function loadPublicDocuments(){");
assert.match(
  publicDocuments,
  /\.eq\(['"]is_public['"],\s*true\)/,
  "O portal deve filtrar explicitamente documentos públicos, além de depender do RLS."
);

const enterSession = functionBody(html, "async function enterSession(user){");
assert.match(enterSession, /if\(me===user\.id\)return;/, "A sessão já ativa não deve ser inicializada novamente.");
assert.match(enterSession, /if\(enteringSession\)\{/, "A inicialização de sessão precisa ser protegida contra chamadas simultâneas.");

const restoreStart = html.indexOf("async function restoreSession(force=false){");
assert.notEqual(restoreStart, -1, "Função restoreSession não encontrada.");
const restoreEnd = html.indexOf("\n}", restoreStart);
const restoreSession = html.slice(restoreStart, restoreEnd + 2);
assert.match(
  restoreSession,
  /if\(me===session\.user\.id\)return;/,
  "A restauração de sessão não deve reinicializar a mesma conta em pageshow/visibilitychange."
);

console.log("OK: proteções de sessão e leitura pública verificadas.");

const pollInsert = html.match(/\.from\(["']event_options["']\)\.insert\(([^;]+)\)/);
assert.ok(pollInsert, "A criação de enquetes deve inserir suas opções.");
assert.match(
  pollInsert[1],
  /map\(\(text,position\)=>\(\{event_id:ins\.data\.id,text,position\}\)\)/,
  "Cada opção precisa salvar sua posição explícita."
);
const nestedPollQueries = [...html.matchAll(/\.from\(['"]events['"]\)\.select\([^;]*event_options[^;]*\)/g)].map(match => match[0]);
assert.ok(nestedPollQueries.length >= 3, "As telas pública, interna e administrativa devem carregar as opções das enquetes.");
for (const query of nestedPollQueries) {
  assert.match(query, /\.order\(['"]position['"],\s*\{referencedTable:\s*['"]event_options['"]/);
  assert.match(query, /\.order\(['"]id['"],\s*\{referencedTable:\s*['"]event_options['"]/);
}
console.log("OK: ordem de opções das enquetes verificada.");

const pollMigration = fs.readFileSync(
  "sql/migrations/2026-12-06-v64-stable-poll-option-order.sql",
  "utf8"
);
assert.match(pollMigration, /add column if not exists position integer/);
assert.match(pollMigration, /order by position, id/);

const permissionMigration = fs.readFileSync(
  "sql/migrations/2026-12-06-v64-null-safe-editorial-permissions.sql",
  "utf8"
);
assert.match(permissionMigration, /coalesce\(public\.jornatec_current_access_level\(\), -1\)/);
assert.match(permissionMigration, /select u\.id, 5, 'Leitores', null/);
console.log("OK: migrações de enquetes e permissões verificadas.");
