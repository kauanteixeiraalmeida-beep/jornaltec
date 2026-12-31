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

test("status de conta considera somente bloqueios ainda vigentes", () => {
  assert.ok(source.includes("const now=Date.now()"));
  assert.ok(source.includes("Date.parse(u.banned_until)"));
  assert.ok(source.includes("banExpiresAt>now"));
  assert.ok(source.includes('status:isCurrentlyBanned?"bloqueado"'));
  const now = Date.now();
  const activeBan = new Date(now + 60_000).toISOString();
  const expiredBan = new Date(now - 60_000).toISOString();
  assert.equal(Date.parse(activeBan) > now, true);
  assert.equal(Date.parse(expiredBan) > now, false);
});

test("alteração de cargo é restrita ao Criador e protege a conta Criador", () => {
  assert.ok(source.includes('if(action==="update_role")'));
  assert.ok(source.includes('if(!Number.isInteger(level)||level<1||level>5)'));
  assert.ok(source.includes('if(creatorAccount)return reply(403'));
  assert.ok(source.includes('jornatec_role_audit').toString());
  assert.ok(source.includes('new_level:level'));
});

test("alteração de cargo não é confirmada sem auditoria e tenta reversão protegida", () => {
  assert.ok(source.includes("const roleWriteAt=new Date().toISOString().replace("));
  assert.ok(source.includes('if(auditError){'));
  assert.ok(source.includes('.eq("updated_at",roleWriteAt).select("user_id")'));
  assert.ok(source.includes("if(rollback.error||!rollback.data?.length)"));
  assert.ok(source.includes("A alteração de cargo foi revertida porque não foi possível registrar o histórico."));
  assert.ok(source.includes("A linha foi alterada por outra operação."));
  assert.ok(source.includes('audit_warning:null'));
});

test("alteração de cargo exige usuário existente e nome válido", () => {
  assert.ok(source.includes('admin.auth.admin.getUserById(targetId)'));
  assert.ok(source.includes('if(!roleName||roleName.length>80)'));
  assert.ok(source.includes('action==="update_role"'));
});

test("convite é cancelado se a auditoria falhar e expõe falha de limpeza", () => {
  assert.ok(source.includes("if(auditError){"));
  assert.ok(source.includes("const cleanup=await cleanupInvitedUser(admin,invitedUser.id)"));
  assert.ok(source.includes("O convite foi cancelado porque não foi possível registrar o histórico de cargos."));
  assert.ok(source.includes("não foi possível remover a conta. Verifique esta conta manualmente."));
  assert.ok(source.includes("cleanup_warning:cleanup.message"));
});

test("falhas ao verificar Criador ou atribuir cargo limpam conta convidada", () => {
  assert.ok(source.includes("async function cleanupInvitedUser"));
  assert.ok(source.includes("if(creatorLookupError){const cleanup=await cleanupInvitedUser"));
  assert.ok(source.includes("if(creatorAccount){const cleanup=await cleanupInvitedUser"));
  assert.ok(source.includes("if(roleError){const cleanup=await cleanupInvitedUser"));
  assert.ok(source.includes("A atribuição do cargo falhou e a conta convidada não pôde ser removida."));
});

test("limpeza de convite preserva erros retornados ou lançados pela API", () => {
  assert.ok(source.includes("async function cleanupInvitedUser"));
  assert.ok(source.includes("try {"));
  assert.ok(source.includes("return error;"));
  assert.ok(source.includes("return error instanceof Error ? error : new Error("));
  assert.ok(source.includes("if(cleanup){"));
  assert.ok(source.includes("cleanup_warning:cleanup.message"));
  assert.ok(!source.includes("if(cleanup.error){"));
});

test("alteração de cargo usa comparação otimista e recusa gravação concorrente", () => {
  assert.ok(source.includes('admin.from("jornatec_user_roles").update(rolePayload).eq("user_id",targetId)'));
  assert.ok(source.includes('query.is("updated_at",null):query.eq("updated_at",oldRole.updated_at)'));
  assert.ok(source.includes('admin.from("jornatec_user_roles").insert({user_id:targetId,...rolePayload})'));
  assert.ok(source.includes('if(!roleWrite.data)return reply(409'));
  assert.ok(source.includes('roleWrite.error.code==="23505"'));
  assert.ok(source.includes("getRandomValues(new Uint16Array(1))"));
  assert.ok(!source.includes('upsert({user_id:targetId,level,role_name:roleName'));
});

test("corpo JSON inválido ou não objeto é recusado sem cair na listagem padrão", () => {
  assert.ok(source.includes('let body:Record<string,unknown>;try{const parsed=await req.json();'));
  assert.ok(source.includes('Array.isArray(parsed))return reply(400,{error:"O corpo da solicitação deve ser um objeto JSON."})'));
  assert.ok(source.includes('catch{return reply(400,{error:"Corpo JSON inválido."});}'));
  assert.ok(!source.includes('req.json().catch(()=>({}))'));
});

test("falhas inesperadas de banco ou Auth retornam HTTP 500, não erro de entrada 400", () => {
  assert.ok(source.includes('return reply(500,{error:error instanceof Error?error.message:"Falha interna ao processar a solicitação."})'));
});

test("alteração de cargo também protege qualquer registro já marcado como nível Criador", () => {
  assert.ok(source.includes('if(Number(oldRole?.level)===0)return reply(403'));
  assert.ok(source.includes('Contas com nível Criador são protegidas e não podem ter o cargo alterado.'));
});


test("listagem de cargos percorre todas as páginas sem truncar em 1.000 registros", () => {
  assert.ok(source.includes("async function listAllUserRoles"));
  assert.ok(source.includes('.from("jornatec_user_roles")'));
  assert.ok(source.includes('.order("user_id", { ascending: true })'));
  assert.ok(source.includes('.limit(perPage)'));
  assert.ok(source.includes('query.gt("user_id", cursor)'));
  assert.ok(source.includes("let cursor: string | null = null"));
  assert.ok(source.includes("page < 100"));
  assert.ok(source.includes("if (batch.length < perPage) return roles"));
  assert.ok(source.includes("listAllUserRoles(admin)"));
  assert.ok(!source.includes('.range(from, from + perPage - 1)'));
});


test("auditoria de cargos registra autor, conta-alvo e valores anteriores e novos", () => {
  const updateAudit = source.match(/admin\.from\("jornatec_role_audit"\)\.insert\(\{actor_id:userData\.user\.id,target_user_id:targetId,old_level:oldRole\?\.level\?\?5,new_level:level,old_role_name:oldRole\?\.role_name\?\?"Leitor \(padrão\)",new_role_name:roleName\}\)/);
  const inviteAudit = source.match(/admin\.from\("jornatec_role_audit"\)\.insert\(\{actor_id:userData\.user\.id,target_user_id:invitedUser\.id,old_level:null,new_level:level,old_role_name:null,new_role_name:roleName\}\)/);
  assert.ok(updateAudit, "A alteração precisa guardar autor, alvo e os cargos anterior/novo.");
  assert.ok(inviteAudit, "O convite precisa guardar autor, conta-alvo e cargo concedido.");
});

test("convite não é considerado concluído antes de validar e auditar o cargo", () => {
  const inviteStart = source.indexOf('if(action==="invite")');
  const auditWrite = source.indexOf('admin.from("jornatec_role_audit").insert', inviteStart);
  const success = source.indexOf('return reply(200,{ok:true,user:{id:invitedUser.id', inviteStart);
  assert.ok(inviteStart >= 0 && auditWrite > inviteStart && success > auditWrite);
  assert.ok(source.indexOf("if(roleError)", inviteStart) < auditWrite);
  assert.ok(source.indexOf("if(auditError)", auditWrite) < success);
});


test("Edge Function exige método POST e valida a identidade antes de usar privilégios administrativos", () => {
  const methodGuard = source.indexOf('if (req.method !== "POST")');
  const tokenGuard = source.indexOf('if(!token)return reply(401');
  const identityCheck = source.indexOf('userClient.auth.getUser(token)');
  const creatorCheck = source.indexOf('userClient.rpc("jornatec_is_creator")');
  const adminClient = source.indexOf('createClient(url,service');
  assert.ok(methodGuard >= 0 && tokenGuard > methodGuard);
  assert.ok(identityCheck > tokenGuard);
  assert.ok(creatorCheck > identityCheck);
  assert.ok(adminClient > creatorCheck, "O cliente service_role só pode ser criado depois da validação do Criador.");
});

test("Edge Function rejeita ações desconhecidas sem executar operações administrativas", () => {
  assert.ok(source.includes('return reply(400,{error:"Ação não reconhecida."})'));
  assert.ok(source.includes('if(action==="list")'));
  assert.ok(source.includes('if(action==="update_role")'));
  assert.ok(source.includes('if(action==="invite")'));
});

test("Edge Function trata preflight CORS sem executar operações protegidas", () => {
  const preflight = source.indexOf('if (req.method === "OPTIONS")');
  const methodGuard = source.indexOf('if (req.method !== "POST")');
  const auth = source.indexOf('req.headers.get("Authorization")');
  assert.ok(preflight >= 0 && methodGuard > preflight && auth > methodGuard);
  assert.ok(source.includes('"Access-Control-Allow-Methods":"POST, OPTIONS"'));
});
