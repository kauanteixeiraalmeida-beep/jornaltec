import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../supabase/functions/jornatec-admin-invites/index.ts", import.meta.url), "utf8");

test("Edge Function extrai corretamente o token Bearer", () => {
  assert.ok(source.includes('replace(/^Bearer\\s+/i,"")'));
  assert.ok(!source.includes('replace(/^Bearer\\\\s+/i,"")'));
  const authorization = "Bearer eyJhbGciOi...";
  assert.equal(authorization.replace(/^Bearer\s+/i, ""), "eyJhbGciOi...");
});

test("Edge Function aceita e-mails válidos sem excluir a letra s", () => {
  assert.ok(source.includes('/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/'));
  assert.ok(!source.includes('/^[^\\\\s@]+@[^\\\\s@]+\\\\.[^\\\\s@]+$/'));
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  assert.equal(emailPattern.test("redacao.escolar@example.com"), true);
  assert.equal(emailPattern.test("usuario@gmail.com"), true);
  assert.equal(emailPattern.test("email-invalido"), false);
});

test("Edge Function percorre todas as páginas de contas do Auth", () => {
  assert.ok(source.includes("async function listAllAuthUsers"));
  assert.ok(source.includes("listUsers({ page, perPage })"));
  assert.ok(source.includes("if (batch.length < perPage) return users"));
  assert.ok(source.includes("page <= 100"));
  assert.ok(!source.includes("listUsers({page:1,perPage:1000})"));
});
