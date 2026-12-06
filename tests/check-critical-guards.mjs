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
