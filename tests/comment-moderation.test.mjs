import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const html = fs.readFileSync("index.html", "utf8");
const migration = fs.readFileSync("sql/migrations/2026-12-20-comment-moderation.sql", "utf8");

test("comment moderation is wired into the admin interface", () => {
  assert.match(html, /data-jta-comment-moderate/);
  assert.match(html, /jornatec_moderate_comment/);
  assert.match(html, /jtaModerateComment\(moderateComment\)/);
  assert.match(html, /data-jta-comment-note/);
});

test("comment moderation is reversible, permission-checked and audited", () => {
  assert.match(migration, /is_hidden boolean not null default false/);
  assert.match(migration, /jornatec_can_administer_editorial\(\)/);
  assert.match(migration, /security definer/i);
  assert.match(migration, /jornatec_admin_audit/);
  assert.match(migration, /comment_restored/);
  assert.doesNotMatch(migration, /delete from public\.comments/i);
});
