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

test("dashboard catches service and Supabase failures instead of leaving an endless loader", () => {
  const start = html.indexOf("async function jtaLoadDashboard(host){");
  const end = html.indexOf("\nasync function ", start + 20);
  assert.ok(start >= 0 && end > start, "A rotina do painel deve existir.");
  const dashboard = html.slice(start, end);
  assert.match(dashboard, /try\{/);
  assert.match(dashboard, /catch\(error\)/);
  assert.match(dashboard, /Não foi possível carregar o painel administrativo/);
  assert.match(dashboard, /adminEscape\(error\?\.message\|\|error/);
  assert.match(dashboard, /data-jta-refresh/);
});

test("health diagnostic reuses one Supabase client and offers a retry action", () => {
  const start = html.indexOf("async function jtaLoadHealth(host){");
  const end = html.indexOf("\nasync function ", start + 20);
  assert.ok(start >= 0 && end > start, "O diagnóstico de saúde deve existir.");
  const health = html.slice(start, end);
  assert.match(health, /const sb=await requireSB\(\)/);
  assert.match(health, /data-jta-health-refresh/);
  assert.match(html, /const refreshHealth=e\.target\.closest\('\[data-jta-health-refresh\]'\);if\(refreshHealth\)jtaLoadHealth/);
  assert.match(health, /catch\(e\)/);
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

test("year archive labels the unverified role-audit table as optional and marks partial exports", () => {
  assert.match(moduleSource, /\["jornatec_role_audit", "created_at", "Histórico de cargos", true\]/);
  assert.match(moduleSource, /optional = false/);
  assert.match(moduleSource, /if \(!optional\) throw error/);
  assert.match(moduleSource, /complete: unavailable\.length === 0/);
  assert.match(moduleSource, /unavailable_tables:/);
  assert.match(moduleSource, /Arquivo parcial:/);
  assert.match(moduleSource, /tabela\(s\) opcional\(is\) indisponível\(is\)/);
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

test("site settings are visible only to the Creator and grouped by site identity", () => {
  assert.match(html, /window\.jtAdminCurrentLevel=level/);
  assert.match(html, /items\.filter\(\(\[id\]\)=>id!=='settings'\|\|window\.jtAdminCurrentLevel===0\)/);
  assert.match(html, /if\(level!==0\)\{host\.innerHTML=.*?Configurações do site/s);
  assert.match(html, /data-jta-site-settings-form/);
  assert.match(html, /Nome e apresentação do JornalTec/);
  assert.match(html, /Página inicial e comunicados/);
  assert.match(html, /Aparência e identidade visual/);
  assert.match(html, /Aplicação e segurança/);
  assert.match(html, /public_title:title,tagline,homepage_message:message,homepage_highlights:highlights,theme/);
});

test("media kind metrics use a distinct helper and avoid duplicate count declarations", () => {
  assert.match(html, /const countByKind=k=>rows\.filter\(r=>kindOf\(r\)===k\)\.length/);
  assert.doesNotMatch(html, /const count=k=>rows\.filter\(r=>kindOf\(r\)===k\)\.length/);
});

test("site settings catalog separates persisted fields from controls awaiting real integration", () => {
  assert.match(html, /Central de configurações do site/);
  assert.match(html, /Identidade e marca/);
  assert.match(html, /SEO e compartilhamento/);
  assert.match(html, /Comunidade e conteúdo/);
  assert.match(html, /Arquivos e armazenamento/);
  assert.match(html, /Segurança e operação/);
  assert.match(html, /Proteção contra configurações falsas/);
});

test("site settings expansion proposal keeps private controls behind Creator-only RLS", () => {
  const proposal = fs.readFileSync("sql/proposals/2026-12-24-site-settings-expansion-proposal.sql", "utf8");
  assert.match(proposal, /alter table public\.jornatec_site_settings[\s\S]*add column if not exists logo_url/);
  assert.match(proposal, /create table if not exists public\.jornatec_site_controls/);
  assert.match(proposal, /alter table public\.jornatec_site_controls enable row level security/);
  assert.match(proposal, /revoke all on public\.jornatec_site_controls from public, anon, authenticated/);
  assert.match(proposal, /using \(public\.jornatec_is_creator\(\)\)/);
  assert.match(proposal, /with check \(public\.jornatec_is_creator\(\)\)/);
  assert.match(proposal, /case[\s\S]*when jsonb_typeof\(social_links\) = 'array'[\s\S]*else false[\s\S]*end/);
  assert.match(proposal, /case[\s\S]*when jsonb_typeof\(allowed_upload_types\) = 'array'[\s\S]*else false[\s\S]*end/);
  assert.doesNotMatch(proposal, /jsonb_typeof\(social_links\) = 'array' and jsonb_array_length/);
  assert.doesNotMatch(proposal, /jsonb_typeof\(allowed_upload_types\) = 'array' and jsonb_array_length/);
  assert.doesNotMatch(proposal, /to anon[\s\S]*jornatec_site_controls/);
});

test("classic site theme stays light even when the device prefers dark mode", () => {
  assert.ok(html.includes('@media (prefers-color-scheme:dark){:root:not([data-theme="light"]):not([data-theme="classic"]){'));
  assert.ok(html.includes("document.documentElement.dataset.theme=data.theme==='dark'?'dark':data.theme==='light'?'light':'classic'"));
});

test("portal includes static metadata fallback for crawlers before client settings load", () => {
  assert.ok(html.includes('<meta name="description" content="JornalTec — notícias, edições, entrevistas e informações da comunidade escolar.">'));
  assert.ok(html.includes('<meta property="og:type" content="website">'));
  assert.ok(html.includes('<meta property="og:title" content="JornalTec — Portal Escolar">'));
  assert.ok(html.includes('<meta property="og:description" content="Notícias, edições, entrevistas e informações da comunidade escolar.">'));
  assert.ok(html.includes('<meta name="twitter:card" content="summary">'));
  assert.ok(html.includes('<meta name="twitter:title" content="JornalTec — Portal Escolar">'));
  assert.ok(html.includes('<meta name="twitter:description" content="Notícias, edições, entrevistas e informações da comunidade escolar.">'));
});

test("public site title and tagline update document title and share metadata", () => {
  assert.match(html, /document\.title=publicTitle\+' — '\+publicTagline/);
  assert.match(html, /setMeta\('meta\[name="description"\]','content',publicTagline\)/);
  assert.match(html, /setMeta\('meta\[property="og:title"\]','content',publicTitle\)/);
  assert.match(html, /setMeta\('meta\[property="og:description"\]','content',publicTagline\)/);
  assert.match(html, /setMeta\('meta\[name="twitter:title"\]','content',publicTitle\)/);
  assert.match(html, /setMeta\('meta\[name="twitter:description"\]','content',publicTagline\)/);
});

test("auditoria sinaliza quando o limite de 200 registros por tabela oculta histórico antigo", () => {
  assert.ok(html.includes("jtaQueryTable('jornatec_admin_audit','*',201)"));
  assert.ok(html.includes("jtaQueryTable('jornatec_role_audit','*',201)"));
  assert.ok(html.includes("adminFetched.length>200"));
  assert.ok(html.includes("roleHasMore=rawRoles.length>200"));
  assert.ok(html.includes("Limite de 200 registros mais recentes por tabela atingido"));
  assert.ok(html.includes("Exibindo até 200 registros mais recentes por tabela."));
});

test("proposta de histórico de cargos preserva dados e restringe leitura ao Criador", () => {
  const proposal = fs.readFileSync("sql/proposals/2026-12-24-role-audit-table-proposal.sql", "utf8");
  assert.ok(proposal.includes("create table if not exists public.jornatec_role_audit"));
  assert.ok(proposal.includes("add column if not exists actor_id"));
  assert.ok(proposal.includes("add column if not exists target_user_id"));
  assert.ok(proposal.includes("alter table public.jornatec_role_audit enable row level security"));
  assert.ok(proposal.includes("grant select on table public.jornatec_role_audit to authenticated"));
  assert.ok(proposal.includes("revoke all on table public.jornatec_role_audit from public, anon, authenticated"));
  assert.ok(proposal.includes("coalesce(public.jornatec_is_creator(), false)"));
  assert.ok(proposal.includes("from pg_policies"));
  assert.ok(proposal.includes("do $role_audit$") && proposal.includes("$role_audit$;"), "O bloco DO deve usar delimitador SQL válido.");
  assert.ok(!/grant\\s+(insert|update|delete|all)\\s+on\\s+table\\s+public\\.jornatec_role_audit\\s+to\\s+authenticated/i.test(proposal));
  assert.ok(proposal.includes("PROPOSTA NÃO APLICADA"));
  assert.ok(!/truncate\\s+table|drop\\s+table|delete\\s+from\\s+public\\.jornatec_role_audit/i.test(proposal));
});

test("editorial trash hides cross-author restores until the server guard is verified", () => {
  assert.match(html, /const isCreator=level===0/);
  assert.match(html, /const visibleRows=level===4\?rows\.filter\(r=>r\.snapshot\?\.submitted_by===me\):rows/);
  assert.match(html, /active&&isCreator\?/);
  assert.match(html, /restauração por publicadores fica bloqueada até a proteção de autoria ser confirmada/);
  assert.match(html, /A interface não substitui a validação de permissões no servidor/);
});

test("restore-trash SQL proposal blocks level-4 cross-author and null-owner restores", () => {
  const proposal = fs.readFileSync("sql/proposals/jornatec-restore-trash-owner-guard-v64.sql", "utf8");
  assert.match(proposal, /drop policy if exists jt_editorial_trash_read/);
  assert.match(proposal, /public\.jornatec_current_access_level\(\) = 0/);
  assert.match(proposal, /snapshot->>'submitted_by' = auth\.uid\(\)::text/);
  assert.match(proposal, /v_level not in \(0, 4\)/);
  assert.match(proposal, /v_item\.submitted_by is distinct from auth\.uid\(\)/i);
  assert.match(proposal, /restored_at is null/);
  assert.match(proposal, /expires_at > now\(\)/);
  assert.match(proposal, /insert into public\.jornatec_admin_audit/);
  assert.match(proposal, /PROPOSTA NÃO APLICADA|proposta/i);
});

test("trash retention proposal purges only expired unrestored rows in audited service batches", () => {
  const proposal = fs.readFileSync("sql/proposals/jornatec-editorial-trash-retention-v65.sql", "utf8");
  assert.match(proposal, /PROPOSTA NÃO APLICADA/);
  assert.match(proposal, /auth\.role\(\).*service_role/s);
  assert.match(proposal, /restored_at is null[\s\S]*expires_at <= now\(\)/);
  assert.match(proposal, /for update skip locked/i);
  assert.match(proposal, /least\(coalesce\(p_batch_size, 500\), 500\)/);
  assert.match(proposal, /expired_trash_purged/);
  assert.match(proposal, /jornatec_admin_audit/);
  assert.match(proposal, /pg_cron ausente/);
  assert.doesNotMatch(proposal, /delete from public\.jornatec_editorial_queue/i);
  assert.doesNotMatch(proposal, /delete from storage\./i);
});

test("conta Criador aparece protegida e não recebe formulário de alteração de cargo", () => {
  assert.match(html, /Number\(u\.level\)===0\?'<span class=\\?"jta-tag\\?"\>Conta Criador protegida/);
  assert.match(html, /Conta Criador protegida/);
});


test("role audit proposal grants explicit insert and identity-sequence access to service_role", () => {
  const proposal = fs.readFileSync("sql/proposals/2026-12-24-role-audit-table-proposal.sql", "utf8");
  assert.ok(proposal.includes("grant insert on table public.jornatec_role_audit to service_role"));
  assert.ok(proposal.includes("pg_get_serial_sequence('public.jornatec_role_audit', 'id')"));
  assert.ok(proposal.includes("grant usage, select on sequence %s to service_role"));
  assert.ok(proposal.includes("grant select on table public.jornatec_role_audit to authenticated"));
});


test("site settings revalidates Creator session before saving and checks all public fields", () => {
  const start=html.indexOf("async function jtaSaveSiteSettings(form)");
  const end=html.indexOf("async function jtaLoadPublicSiteSettings()",start);
  assert.ok(start>=0 && end>start,"A rotina de salvamento deve existir.");
  const save=html.slice(start,end);
  assert.match(save,/const level=await fetchAccessLevel\(\);if\(level!==0\)/);
  assert.match(save,/await sb\.auth\.getUser\(\)/);
  assert.match(save,/user\.id!==me/);
  assert.match(save,/title\.length<2\|\|title\.length>80/);
  assert.match(save,/tagline\.length<2\|\|tagline\.length>180/);
  assert.match(save,/message\.length>500/);
  assert.match(save,/highlights\.length>6/);
  assert.match(save,/highlights\.some\(v=>v\.length>100\)/);
  assert.match(save,/!\['classic','light','dark'\]\.includes\(theme\)/);
  assert.match(save,/\.eq\('id',true\)\.select\('id'\)/);
  assert.match(save,/if\(!data\?\.length\)throw new Error/);
});

test("public site settings use text-only DOM rendering and update share metadata safely", () => {
  const start=html.indexOf("async function jtaLoadPublicSiteSettings()");
  const end=html.indexOf("async function jtaLoadAdminSuggestions(",start);
  assert.ok(start>=0 && end>start,"A rotina pública de configurações deve existir.");
  const loader=html.slice(start,end);
  assert.match(loader,/title\.textContent=publicTitle/);
  assert.match(loader,/tagline\.textContent=publicTagline/);
  assert.match(loader,/message\.textContent=data\.homepage_message/);
  assert.match(loader,/chip\.textContent=v/);
  assert.match(loader,/replaceChildren\(\.\.\.chips\)/);
  assert.doesNotMatch(loader,/\.innerHTML\s*=/);
  assert.match(loader,/meta\[name="description"\]/);
  assert.match(loader,/meta\[property="og:title"\]/);
  assert.match(loader,/meta\[name="twitter:description"\]/);
});

test("site settings do not activate unimplemented operational controls from the catalog", () => {
  const start=html.indexOf("async function jtaLoadSiteSettings(host)");
  const end=html.indexOf("async function jtaSaveSiteSettings(form)",start);
  assert.ok(start>=0 && end>start);
  const page=html.slice(start,end);
  assert.match(page,/Aguardando estrutura/);
  assert.match(page,/Aguardando integração/);
  assert.match(page,/A proposta SQL está no repositório, mas ainda não foi aplicada ao Supabase/);
  assert.doesNotMatch(page,/name="maintenance_mode"/);
  assert.doesNotMatch(page,/name="comments_enabled"/);
  assert.doesNotMatch(page,/name="max_upload_mb"/);
});


test("auditoria em tempo real também atualiza quando o histórico de cargos muda", () => {
  assert.ok(html.includes("audit:['jornatec_admin_audit','jornatec_role_audit']"));
  assert.ok(html.includes("'jornatec_editorial_trash','jornatec_admin_audit','jornatec_role_audit','categories'"));
});


test("listagem e alteração de cargos permanecem restritas ao Criador", () => {
  const start=html.indexOf("async function loadAdminUsers(host)");
  const end=html.indexOf("async function loadAdminTeam(host)",start);
  assert.ok(start>=0 && end>start,"A tela de usuários deve existir.");
  const page=html.slice(start,end);
  assert.match(page,/if\(level!==0\)/);
  assert.match(page,/jornatec_list_user_roles/);
  assert.match(page,/n===0\?'Criador'/);
  assert.match(page,/n===0\?'disabled':''/);
  assert.match(page,/Criador — reservado/);
  assert.match(page,/data-jta-role-save/);
  assert.doesNotMatch(page,/input[^>]+name=["']email["']/i);
  assert.doesNotMatch(page,/name=["']password["']/i);
});


test("tela de convites exige Criador e não oferece nível Criador no formulário", () => {
  const start=html.indexOf("async function jtaLoadInvites(host)");
  const end=html.indexOf("async function jtaSubmitRoleChange(form)",start);
  assert.ok(start>=0 && end>start,"A tela de convites deve existir.");
  const page=html.slice(start,end);
  assert.match(page,/if\(level!==0\)/);
  assert.match(page,/jornatec-admin-invites/);
  assert.match(page,/action:'list'/);
  assert.match(page,/data-jta-invite-form/);
  const submitStart=html.indexOf("async function jtaSubmitInvite(form)");
  const submitEnd=html.indexOf("async function jtaLoadSiteSettings(host)",submitStart);
  assert.ok(submitStart>=0 && submitEnd>submitStart,"O envio de convite deve existir.");
  assert.match(html.slice(submitStart,submitEnd),/action:'invite'/);
  assert.match(page,/value="5">5 · Leitor/);
  assert.doesNotMatch(page,/option[^>]+value="0"/);
  assert.match(page,/Conta Criador protegida/);
  assert.match(page,/data-jta-invites-refresh/);
});

test("tela de convites distingue último acesso de sessões ativas", () => {
  const start=html.indexOf("async function jtaLoadSessions(host)");
  const end=html.indexOf("async function jtaLoadInvites(host)",start);
  assert.ok(start>=0 && end>start,"A tela de acessos deve existir.");
  const page=html.slice(start,end);
  assert.match(page,/last_sign_in_at/);
  assert.match(page,/Não representa uma lista de sessões ativas/);
  assert.match(page,/encerramento remoto de sessões/);
});


test("configurações públicas aplicam título e descrição sem inserir conteúdo como HTML", () => {
  const start=html.indexOf("async function jtaLoadPublicSiteSettings()");
  const end=html.indexOf("async function jtaLoadAdminSuggestions(host)",start);
  assert.ok(start>=0 && end>start,"A aplicação das configurações públicas deve existir.");
  const loader=html.slice(start,end);
  assert.match(loader,/title\.textContent=publicTitle/);
  assert.match(loader,/tagline\.textContent=publicTagline/);
  assert.match(loader,/document\.title=publicTitle\+' — '\+publicTagline/);
  assert.match(loader,/setMeta\('meta\[name="description"\]'/);
  assert.match(loader,/setMeta\('meta\[property="og:title"\]'/);
  assert.match(loader,/setMeta\('meta\[name="twitter:title"\]'/);
  assert.match(loader,/chip\.textContent=v/);
  assert.match(loader,/highlights\.replaceChildren\(\.\.\.chips\)/);
  assert.doesNotMatch(loader,/highlights\.innerHTML\s*=/);
  assert.match(loader,/message\.textContent=data\.homepage_message/);
  assert.match(loader,/document\.documentElement\.dataset\.theme/);
  assert.doesNotMatch(loader,/message\.innerHTML\s*=/);
});

test("falha ao carregar configurações públicas não interrompe o portal", () => {
  const start=html.indexOf("async function jtaLoadPublicSiteSettings()");
  const end=html.indexOf("async function jtaLoadAdminSuggestions(host)",start);
  assert.ok(start>=0 && end>start);
  const loader=html.slice(start,end);
  assert.match(loader,/catch\(e\)\{console\.warn\('JornalTec: não foi possível carregar as configurações públicas\.'/);
  assert.match(loader,/if\(!supabaseClient\)return/);
});
