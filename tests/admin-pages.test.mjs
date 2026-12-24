import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const html = fs.readFileSync("index.html", "utf8");
const moduleSource = fs.readFileSync("src/modules/administration/advancedPages.js", "utf8");

test("admin routes beta and school-year archive to real screens", () => {
  assert.ok(html.includes("window.jtaRenderAdvancedAdminPage?.(id,c)"));
  assert.ok(html.includes('src="./src/modules/administration/advancedPages.js"'));
  assert.match(moduleSource, /id === "beta"/);
  assert.match(moduleSource, /id === "year"/);
});

test("beta screen reports capabilities without fake global toggles", () => {
  assert.match(moduleSource, /Não há alternância de flags beta persistentes no banco/);
  assert.match(moduleSource, /creatorContext\(\)/);
});

test("school-year export is creator-only, year-filtered and non-destructive", () => {
  assert.match(moduleSource, /Number\.isInteger\(year\)/);
  assert.match(moduleSource, /\.gte\(timeColumn, start\)\.lt\(timeColumn, end\)/);
  assert.match(moduleSource, /Nenhum registro foi apagado, movido ou alterado/);
  assert.match(moduleSource, /limite de 10\.000 registros por tabela/);
  assert.doesNotMatch(moduleSource, /\.delete\(/);
  assert.doesNotMatch(moduleSource, /\.update\(/);
});

test("year archive pagination is stable and accepts exactly 10,000 rows", () => {
  assert.match(moduleSource, /\.order\(timeColumn, \{ ascending: true \}\)\.order\("id", \{ ascending: true \}\)/);
  assert.match(moduleSource, /offset <= 10000/);
  assert.match(moduleSource, /if \(offset === 10000\)/);
  assert.match(moduleSource, /if \(data\?\.length\) throw new Error/);
});

test("media library distinguishes exact visible total from the 500-row sample", () => {
  assert.match(html, /count:'exact'/);
  assert.match(html, /const totalVisible=Number\.isFinite\(count\)\?count:rows\.length/);
  assert.match(html, /500 registros mais recentes/);
  assert.match(html, /busca e os filtros atuam somente nessa amostra/);
});

test("account administration exposes persisted role editing", () => {
  assert.match(html, /data-jta-role-form/);
  assert.match(html, /jtaSubmitRoleChange/);
  assert.match(html, /action:'update_role'/);
  assert.match(html, /Salvar cargo/);
});
