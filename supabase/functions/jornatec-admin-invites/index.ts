import { createClient } from "https://esm.sh/@supabase/supabase-js@2.89.0";

const cors = {"Access-Control-Allow-Origin":"https://kauanteixeiraalmeida-beep.github.io","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json"};
function reply(status: number, body: unknown) { return new Response(JSON.stringify(body), { status, headers: cors }); }
async function cleanupInvitedUser(admin: ReturnType<typeof createClient>, userId: string) {
  try {
    const { error } = await admin.auth.admin.deleteUser(userId);
    return error;
  } catch (error) {
    return error instanceof Error ? error : new Error("Falha inesperada ao remover a conta convidada.");
  }
}
async function listAllAuthUsers(admin: ReturnType<typeof createClient>) {
  const users: any[] = [];
  const perPage = 1000;
  for (let page = 1; page <= 100; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage });
    if (error) throw error;
    const batch = data.users || [];
    users.push(...batch);
    if (batch.length < perPage) return users;
  }
  throw new Error("A listagem ultrapassou o limite de segurança de 100 mil contas; refine a consulta antes de continuar.");
}
async function listAllUserRoles(admin: ReturnType<typeof createClient>) {
  const roles: any[] = [];
  const perPage = 1000;
  let cursor: string | null = null;
  for (let page = 0; page < 100; page++) {
    let query = admin
      .from("jornatec_user_roles")
      .select("user_id,level,role_name")
      .order("user_id", { ascending: true })
      .limit(perPage);
    if (cursor) query = query.gt("user_id", cursor);
    const { data, error } = await query;
    if (error) throw error;
    const batch = data || [];
    roles.push(...batch);
    if (batch.length < perPage) return roles;
    cursor = batch[batch.length - 1].user_id;
  }
  throw new Error("A listagem ultrapassou o limite de segurança de 100 mil cargos; refine a consulta antes de continuar.");
}
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply(405, { error: "Método não permitido." });
  try {
    const url=Deno.env.get("SUPABASE_URL"), anon=Deno.env.get("SUPABASE_ANON_KEY"), service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if(!url||!anon||!service) throw new Error("Configuração segura do Supabase incompleta.");
    const token=(req.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"");if(!token)return reply(401,{error:"Sessão obrigatória."});
    const userClient=createClient(url,anon,{global:{headers:{Authorization:`Bearer ${token}`}},auth:{persistSession:false,autoRefreshToken:false}});
    const {data:userData,error:userError}=await userClient.auth.getUser(token);if(userError||!userData.user)return reply(401,{error:"Sessão inválida ou expirada."});
    const {data:isCreator,error:creatorError}=await userClient.rpc("jornatec_is_creator");if(creatorError)throw creatorError;if(isCreator!==true)return reply(403,{error:"Somente a conta Criador pode gerenciar convites."});
    const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});let body:Record<string,unknown>;try{const parsed=await req.json();if(!parsed||typeof parsed!=="object"||Array.isArray(parsed))return reply(400,{error:"O corpo da solicitação deve ser um objeto JSON."});body=parsed as Record<string,unknown>;}catch{return reply(400,{error:"Corpo JSON inválido."});}const action=String(body.action||"list");
    if(action==="list"){
      const [authUsers,roles]=await Promise.all([listAllAuthUsers(admin),listAllUserRoles(admin)]);
      const roleMap=new Map((roles||[]).map((r:any)=>[r.user_id,r]));
      const now=Date.now();const users=authUsers.map((u:any)=>{const role:any=roleMap.get(u.id);const banExpiresAt=u.banned_until?Date.parse(u.banned_until):NaN;const isCurrentlyBanned=Number.isFinite(banExpiresAt)&&banExpiresAt>now;return{id:u.id,email:u.email||"",created_at:u.created_at,last_sign_in_at:u.last_sign_in_at,invited_at:u.invited_at,confirmed_at:u.email_confirmed_at,level:role?.level??5,role_name:role?.role_name||"Leitor (padrão)",status:isCurrentlyBanned?"bloqueado":u.email_confirmed_at?"ativo":u.invited_at?"convite pendente":"não confirmado"};}).sort((a:any,b:any)=>String(b.created_at).localeCompare(String(a.created_at)));
      return reply(200,{users});
    }
    if(action==="update_role"){
      const targetId=String(body.user_id||"").trim(),roleName=String(body.role_name||"").trim(),level=Number(body.level);
      if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(targetId))return reply(400,{error:"Identificador de conta inválido."});
      if(!Number.isInteger(level)||level<1||level>5)return reply(400,{error:"O nível deve estar entre 1 e 5. O nível Criador é reservado."});
      if(!roleName||roleName.length>80)return reply(400,{error:"Informe um cargo de até 80 caracteres."});
      const [{data:target,error:targetError},{data:creatorAccount,error:creatorLookupError},{data:oldRole,error:oldRoleError}]=await Promise.all([
        admin.auth.admin.getUserById(targetId),
        admin.from("jornatec_creator_account").select("user_id").eq("user_id",targetId).maybeSingle(),
        admin.from("jornatec_user_roles").select("user_id,level,role_name,assigned_by,updated_at").eq("user_id",targetId).maybeSingle()
      ]);
      if(targetError)throw targetError;if(!target?.user) return reply(404,{error:"Conta não encontrada."});
      if(creatorLookupError)throw creatorLookupError;if(creatorAccount)return reply(403,{error:"A conta Criador é protegida e não pode ser alterada."});
      if(oldRoleError)throw oldRoleError;
      if(Number(oldRole?.level)===0)return reply(403,{error:"Contas com nível Criador são protegidas e não podem ter o cargo alterado."});
      // Timestamp com precisão adicional para identificar exclusivamente esta escrita
      // durante a eventual reversão após falha de auditoria.
      const roleWriteAt=new Date().toISOString().replace(/\.(\d{3})Z$/,(_,ms)=>'.'+ms+String(crypto.getRandomValues(new Uint16Array(1))[0]%1000).padStart(3,'0')+'Z');
      const rolePayload={level,role_name:roleName,assigned_by:userData.user.id,updated_at:roleWriteAt};
      const roleWrite=oldRole
        ? await (()=>{let query=admin.from("jornatec_user_roles").update(rolePayload).eq("user_id",targetId);query=oldRole.updated_at===null?query.is("updated_at",null):query.eq("updated_at",oldRole.updated_at);return query.select("user_id").maybeSingle();})()
        : await admin.from("jornatec_user_roles").insert({user_id:targetId,...rolePayload}).select("user_id").maybeSingle();
      if(roleWrite.error){
        if(roleWrite.error.code==="23505")return reply(409,{error:"O cargo foi alterado por outra operação. Atualize a lista e tente novamente."});
        throw roleWrite.error;
      }
      if(!roleWrite.data)return reply(409,{error:"O cargo mudou desde a consulta. Atualize a lista antes de tentar novamente."});
      const {error:auditError}=await admin.from("jornatec_role_audit").insert({actor_id:userData.user.id,target_user_id:targetId,old_level:oldRole?.level??5,new_level:level,old_role_name:oldRole?.role_name??"Leitor (padrão)",new_role_name:roleName});
      if(auditError){
        // Reverte apenas se a linha ainda tiver o timestamp gravado por esta
        // solicitação, evitando sobrescrever uma alteração concorrente.
        const rollback=oldRole
          ? await admin.from("jornatec_user_roles").update({level:oldRole.level,role_name:oldRole.role_name,assigned_by:oldRole.assigned_by,updated_at:oldRole.updated_at}).eq("user_id",targetId).eq("updated_at",roleWriteAt).select("user_id")
          : await admin.from("jornatec_user_roles").delete().eq("user_id",targetId).eq("updated_at",roleWriteAt).select("user_id");
        if(rollback.error||!rollback.data?.length){
          console.error("Falha ao reverter cargo sem auditoria:",rollback.error?.message||"A linha mudou antes da reversão.");
          return reply(500,{error:"O histórico de cargos falhou e não foi possível confirmar a reversão. Verifique o cargo da conta antes de tentar novamente.",audit_warning:auditError.message,rollback_warning:rollback.error?.message||"A linha foi alterada por outra operação."});
        }
        return reply(500,{error:"A alteração de cargo foi revertida porque não foi possível registrar o histórico.",audit_warning:auditError.message});
      }
      return reply(200,{ok:true,user:{id:targetId,email:target.user.email||"",level,role_name:roleName},audit_warning:null});
    }
    if(action==="invite"){
      const email=String(body.email||"").trim().toLowerCase(),roleName=String(body.role_name||"").trim(),level=Number(body.level),displayName=String(body.display_name||"").trim();
      if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254)return reply(400,{error:"Informe um e-mail válido."});
      if(!Number.isInteger(level)||level<1||level>5)return reply(400,{error:"Escolha um nível de acesso entre 1 e 5. O nível Criador não pode ser convidado."});
      if(!roleName||roleName.length>80||displayName.length>100)return reply(400,{error:"Informe um cargo de até 80 caracteres e um nome de até 100 caracteres."});
      const {data:invited,error:inviteError}=await admin.auth.admin.inviteUserByEmail(email,{data:displayName?{display_name:displayName}:{},redirectTo:"https://kauanteixeiraalmeida-beep.github.io/jornaltec/"});if(inviteError)throw inviteError;
      const invitedUser=invited.user;if(!invitedUser?.id)throw new Error("O Supabase não retornou o identificador da conta convidada.");
      const {data:creatorAccount,error:creatorLookupError}=await admin.from("jornatec_creator_account").select("user_id").eq("user_id",invitedUser.id).maybeSingle();
      if(creatorLookupError){const cleanup=await cleanupInvitedUser(admin,invitedUser.id);return reply(500,{error:cleanup?"Não foi possível verificar a proteção da conta nem remover o convite. Verifique a conta manualmente.":"Não foi possível verificar a proteção da conta; o convite foi removido.",lookup_warning:creatorLookupError.message,cleanup_warning:cleanup?.message||null,user_id:cleanup?invitedUser.id:null});}
      if(creatorAccount){const cleanup=await cleanupInvitedUser(admin,invitedUser.id);return reply(403,{error:cleanup?"A conta Criador não pode ser convidada e a limpeza falhou. Verifique a conta manualmente.":"A conta Criador não pode ser convidada; o convite foi removido.",cleanup_warning:cleanup?.message||null,user_id:cleanup?invitedUser.id:null});}
      const {error:roleError}=await admin.from("jornatec_user_roles").upsert({user_id:invitedUser.id,level,role_name:roleName,assigned_by:userData.user.id,updated_at:new Date().toISOString()},{onConflict:"user_id"});
      if(roleError){const cleanup=await cleanupInvitedUser(admin,invitedUser.id);return reply(500,{error:cleanup?"A atribuição do cargo falhou e a conta convidada não pôde ser removida. Verifique-a manualmente.":"A atribuição do cargo falhou; a conta convidada foi removida.",role_warning:roleError.message,cleanup_warning:cleanup?.message||null,user_id:cleanup?invitedUser.id:null});}
      const {error:auditError}=await admin.from("jornatec_role_audit").insert({actor_id:userData.user.id,target_user_id:invitedUser.id,old_level:null,new_level:level,old_role_name:null,new_role_name:roleName});if(auditError){
        const cleanup=await cleanupInvitedUser(admin,invitedUser.id);
        if(cleanup){
          console.error("Falha na auditoria e na remoção do convite:",auditError.message,cleanup.message);
          return reply(500,{error:"O convite foi criado, mas a auditoria falhou e não foi possível remover a conta. Verifique esta conta manualmente.",audit_warning:auditError.message,cleanup_warning:cleanup.message,user_id:invitedUser.id});
        }
        return reply(500,{error:"O convite foi cancelado porque não foi possível registrar o histórico de cargos.",audit_warning:auditError.message,cleanup_warning:null});
      }
      return reply(200,{ok:true,user:{id:invitedUser.id,email,level,role_name:roleName,status:"convite enviado"},audit_warning:null});
    }
    return reply(400,{error:"Ação não reconhecida."});
  }catch(error){console.error("jornatec-admin-invites:",error);return reply(500,{error:error instanceof Error?error.message:"Falha interna ao processar a solicitação."});}
});
