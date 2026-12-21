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
