import fs from "node:fs";
import assert from "node:assert/strict";

const html = fs.readFileSync("index.html", "utf8");

assert.match(html, /function withTimeout\(promise,ms,message\)/, "Consultas e downloads do portal precisam de limite de tempo para não deixar carregamentos presos.");
assert.match(html, /publicObjectLoads=new Map\(\)/, "Downloads em andamento precisam de cache compartilhado para evitar requisições duplicadas.");
assert.match(html, /if\(publicObjectLoads\.has\(d\.id\)\)return publicObjectLoads\.get\(d\.id\)/, "A mesma publicação não deve ser baixada várias vezes simultaneamente.");
assert.match(html, /storage\.from\('documents'\)\.download\(d\.storage_path\),15000/, "Downloads de arquivos públicos precisam expirar com erro visível.");
assert.match(html, /Capa indisponível/, "Falhas de miniaturas não podem deixar o placeholder carregando indefinidamente.");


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

const publishedManager = functionBody(html, "async function jtaLoadPublished(host, filter='all', search=''){");
assert.ok(publishedManager.includes("jtaQueryTable('documents','*',500)"), "A gestão de publicações deve consultar os documentos reais.");
assert.match(publishedManager, /is_public!==false/, "A gestão deve distinguir publicações públicas e privadas.");
assert.match(publishedManager, /data-jta-doc-visibility/, "A gestão deve oferecer controle de visibilidade.");
assert.match(publishedManager, /data-jta-doc-edit/, "A gestão deve oferecer edição dos metadados do documento.");
const adminActionsStart = html.indexOf("async function jtaHandleAdminAction(target){");
const adminActionsEnd = html.indexOf("\nfunction jtaLoadDashboard", adminActionsStart);
assert.notEqual(adminActionsStart, -1, "Ações administrativas não encontradas.");
const adminActions = html.slice(adminActionsStart, adminActionsEnd);
assert.match(adminActions, /update\(\{is_public:nextPublic\}\)/, "A visibilidade deve ser salva no Supabase.");
assert.match(adminActions, /update\(\{title:title\.trim\(\),section:section\.trim\(\)\|\|null\}\)/, "Os metadados devem ser salvos no Supabase.");
console.log("OK: gerenciamento administrativo de publicações verificado.");

const adminUsersStart = html.indexOf("async function loadAdminUsers(host){");
const adminUsersEnd = html.indexOf("\nasync function saveAdminUserRole", adminUsersStart);
assert.notEqual(adminUsersStart, -1, "Gerenciamento de usuários não encontrado.");
assert.notEqual(adminUsersEnd, -1, "Fim do gerenciamento de usuários não encontrado.");
const adminUsers = html.slice(adminUsersStart, adminUsersEnd);
assert.ok(adminUsers.includes("5:'Leitores'"), "A tela administrativa deve reconhecer o nível 5 como Leitores.");
assert.ok(adminUsers.includes("n<=5"), "A validação visual deve aceitar os níveis de 0 a 5.");
assert.ok(adminUsers.includes("options=[1,2,3,4,5]"), "O seletor deve permitir atribuir o nível 5.");
const saveRole = functionBody(html, "async function saveAdminUserRole(button){");
assert.ok(saveRole.includes("[1,2,3,4,5].includes(level)"), "A gravação deve aceitar os níveis de 1 a 5, sem permitir atribuir o nível reservado 0.");
const permissionMatrixStart = html.indexOf("async function jtaLoadPermissionMatrix(host){");
const permissionMatrixEnd = html.indexOf("\nasync function jtaLoadDirectorReport", permissionMatrixStart);
assert.notEqual(permissionMatrixStart, -1, "Matriz de permissões não encontrada.");
assert.notEqual(permissionMatrixEnd, -1, "Fim da matriz de permissões não encontrado.");
const permissionMatrix = html.slice(permissionMatrixStart, permissionMatrixEnd);
assert.ok(permissionMatrix.includes("jornatec_can_administer_editorial"), "A matriz deve identificar a RPC que confirma administração editorial.");
assert.ok(permissionMatrix.includes("jornatec_can_review_editorial"), "A matriz deve identificar a RPC que confirma revisão editorial.");
assert.ok(permissionMatrix.includes("jornatec_can_delete_editorial_content"), "A matriz deve identificar a RPC que confirma exclusão editorial.");
assert.ok(permissionMatrix.includes("Publicar ou agendar conteúdo"), "A matriz deve explicitar que publicação e agendamento ainda não têm verificação específica.");
assert.ok(permissionMatrix.includes("Não consultável"), "A matriz deve distinguir capacidades não expostas pela API de permissões negadas.");
assert.ok(permissionMatrix.includes("não fornecem regras por cargo"), "A matriz não pode presumir permissões dos demais cargos.");
console.log("OK: nível de leitor e matriz de permissões administrativa verificados.");

const auditPage = functionBody(html, "async function jtaLoadAudit(host){");
assert.ok(auditPage.includes("jtaQueryTable('jornatec_admin_audit','*',201)"), "A auditoria deve consultar os registros administrativos.");
assert.ok(auditPage.includes("if(level===0)"), "O histórico de cargos deve respeitar a restrição de leitura exclusiva do Criador.");
assert.ok(auditPage.includes("jtaQueryTable('jornatec_role_audit','*',201)"), "A auditoria do Criador deve incluir alterações de cargos.");
assert.ok(auditPage.includes("Alteração de cargo"), "Alterações de nível devem ser identificadas no histórico.");
assert.ok(auditPage.includes("rawLevel===null||rawLevel===undefined?null:Number(rawLevel)"), "A auditoria não pode converter ausência de cargo em nível 0.");
assert.ok(auditPage.includes("if(level===0)"), "A leitura do histórico de cargos deve exigir nível Criador confirmado.");
assert.ok(html.includes("rawLevelNow===null||rawLevelNow===undefined?null:Number(rawLevelNow)"), "A sincronização do painel deve tratar nível ausente como acesso não autorizado.");
assert.ok(html.includes("if(levelNow===null||![0,2,3].includes(levelNow))"), "A sincronização deve fechar o painel quando não for possível confirmar o nível administrativo.");
console.log("OK: integração dos históricos administrativos e de cargos verificada.");

const categoryWriter = functionBody(html, "async function setCats(a){");
assert.match(categoryWriter, /select\(["']id,name["']\)/, "A atualização de categorias deve ler os registros existentes antes de alterá-los.");
assert.match(categoryWriter, /\.in\(["']id["'],\s*removeIds\)/, "A remoção deve atingir somente as categorias que saíram da lista desejada.");
assert.match(categoryWriter, /const additions=desired\.filter\(name=>!currentNames\.has\(name\)\)/, "A atualização deve inserir apenas categorias novas.");
assert.doesNotMatch(categoryWriter, /\.delete\(\)\.eq\(["']owner_id["'],\s*me\);/, "A atualização não pode apagar todas as categorias do usuário antes de recriá-las.");
console.log("OK: atualização incremental e não destrutiva de categorias verificada.");

assert.ok(html.includes('<h2>Vídeos e reportagens</h2>'), "A área pública deve identificar a coleção como vídeos, sem presumir que todos são entrevistas.");
assert.ok(html.includes("kindLabel=k==='video'?'VÍDEO'"), "O arquivo público deve classificar os vídeos pelo tipo real do arquivo.");
assert.ok(html.includes(">Vídeos</button>"), "O filtro do arquivo deve usar o tipo de mídia real.");
assert.ok(!html.includes("ENTREVISTA / VÍDEO"), "A listagem não deve classificar automaticamente todo vídeo como entrevista.");
console.log("OK: classificação pública de vídeos alinhada ao conteúdo real.");



const adminCategories = functionBody(html, "async function jtaLoadAdminCategories(host, search=''){");
assert.ok(adminCategories.includes("from('categories').select('id,name,owner_id,created_at')"), "A gestão de categorias deve consultar os campos reais da tabela.");
assert.ok(adminCategories.includes("r.owner_id===me"), "A interface só deve oferecer alteração das categorias pertencentes à conta conectada.");
assert.ok(adminCategories.includes("data-jta-category-create"), "A tela deve permitir criar categorias persistentes.");
const categoryActions = functionBody(html, "async function jtaHandleCategoryAction(target){");
assert.ok(categoryActions.includes("target.dataset.jtaCategoryOwner!==me"), "A interface deve bloquear tentativas de alterar categorias de terceiros.");
assert.ok(categoryActions.includes(".eq('owner_id',me)"), "Atualização e exclusão devem limitar a operação ao proprietário.");
assert.ok(html.includes("async function jtaLoadAdminComments(host, search=''){"), "A caixa de comentários deve ter tela própria.");
assert.ok(html.includes("from('comments').select('id,author_name,author_email,body,document_id,user_id,created_at,is_hidden,moderation_note,moderated_at')"), "A caixa de comentários deve consultar os campos reais de moderação.");
assert.ok(html.includes("jornatec_moderate_comment"), "A moderação deve usar a RPC protegida pelo servidor.");
assert.ok(html.includes("data-jta-comment-moderate"), "A interface deve permitir ocultar e restaurar comentários.");
assert.ok(html.includes("jtaLoadAdminMedia(host, search='', kindFilter='all')"), "A biblioteca de mídia deve ter filtros por tipo.");
assert.ok(html.includes("data-jta-media-search") && html.includes('id="jta-media-filter"'), "Os filtros da biblioteca de mídia devem estar conectados.");
assert.ok(html.includes("jtaLoadAdminVersions(host, search='')"), "O histórico deve permitir consultar snapshots.");
assert.ok(html.includes("JSON.stringify(r.snapshot,null,2)"), "A tela de versões deve apresentar o snapshot armazenado.");
assert.ok(html.includes("if(pageId==='comments')jtaLoadAdminComments("), "A busca deve atualizar a caixa de comentários.");
assert.ok(html.includes("if(pageId==='categories')jtaLoadAdminCategories("), "A busca deve atualizar a gestão de categorias.");
assert.ok(html.includes("if(pageId==='versions')jtaLoadAdminVersions("), "A busca deve atualizar o histórico de versões.");
assert.ok(html.includes("if(id==='media'){jtaLoadAdminMedia(c);return;}"), "A rota de mídia deve abrir a biblioteca com filtros.");
assert.ok(html.includes("if(id==='categories'){jtaLoadAdminCategories(c);return;}"), "A rota de categorias deve abrir sua gestão própria.");
assert.ok(html.includes("if(id==='comments'){jtaLoadAdminComments(c);return;}"), "A rota de comentários deve abrir sua caixa própria.");
assert.ok(html.includes("if(id==='versions'){jtaLoadAdminVersions(c);return;}"), "A rota de versões deve abrir o visualizador de snapshots.");


const editorialQueue = functionBody(html, "async function jtaLoadQueue(host, statusFilter, contentTypeFilter){");
assert.ok(editorialQueue.includes('data-jta-interview-fields'), "O fluxo editorial deve apresentar campos próprios para entrevistas.");
assert.ok(editorialQueue.includes('name="interviewee"') && editorialQueue.includes('name="interviewer"'), "A entrevista deve registrar entrevistado e entrevistador.");
assert.ok(editorialQueue.includes('name="interview_questions"'), "A entrevista deve armazenar perguntas e respostas estruturadas.");
assert.ok(editorialQueue.includes("interview=r.payload?.interview||{}"), "A fila deve recuperar os metadados de entrevista salvos no JSONB.");
assert.ok(editorialQueue.includes("interview.interviewee") && editorialQueue.includes("interview.questions"), "A fila deve exibir os dados principais da entrevista.");
assert.ok(editorialQueue.includes("data-jta-announcement-fields"), "O fluxo editorial deve ter campos específicos para comunicados.");
assert.ok(editorialQueue.includes("contentTypeFilter==='announcement'"), "A tela de comunicados deve restringir o formulário a esse tipo de conteúdo.");
assert.ok(editorialQueue.includes("data-jta-announcement-fields ${contentTypeFilter==='announcement'?'':'hidden'}") && editorialQueue.includes("contentTypeFilter==='announcement'?'display:grid;':''"), "Os campos do comunicado devem iniciar visíveis na rota específica de comunicados.");
assert.ok(editorialQueue.includes("const scopedRows=contentTypeFilter?rows.filter(r=>r.content_type===contentTypeFilter):rows"), "A fila deve filtrar os itens pelo tipo selecionado.");
assert.ok(editorialQueue.includes("if(contentTypeFilter===undefined&&window.jtAdminCurrentPage==='announcements')contentTypeFilter='announcement'"), "A fila deve preservar o filtro de comunicados após salvar ou mudar o status.");

assert.ok(editorialQueue.includes("announcementDetails") && editorialQueue.includes("announcement.audience"), "A fila deve exibir público-alvo e dados do comunicado.");
assert.ok(editorialQueue.includes("announcement.valid_until") && editorialQueue.includes("announcement.priority"), "O comunicado deve exibir validade e prioridade quando informadas.");

assert.ok(editorialQueue.includes("typeLabel={article:'Notícia / matéria',interview:'Entrevista'"), "Os tipos editoriais devem aparecer com nomes claros em português.");
assert.ok(editorialQueue.includes("Concluído na fila"), "A etapa interna não deve ser apresentada como publicação pública.");
assert.ok(editorialQueue.includes("não cria uma publicação em <code>documents</code>"), "A interface deve explicar que concluir a fila não cria documento público.");
assert.ok(editorialQueue.includes("a rotina automática do servidor ainda não está configurada"), "A interface deve informar que o agendamento automático não está ativo.");
assert.ok(editorialQueue.includes(">Concluir etapa</button>") && editorialQueue.includes(">Registrar horário</button>"), "As ações devem descrever o que realmente fazem.");
assert.ok(editorialQueue.includes("Horário registrado:") && editorialQueue.includes("r.scheduled_at"), "A fila deve mostrar a data/hora registrada para cada item agendado.");
assert.ok(html.includes("Concluídos na fila") && html.includes("Horário registrado"), "O painel geral não deve chamar os status internos de publicações públicas.");
const adminPageRouter = functionBody(html, "function page(id){");
assert.ok(adminPageRouter.includes("if(id==='announcements'){jtaLoadQueue(c,null,'announcement');return;}"), "A seção Comunicados deve abrir a fila real de comunicados.");
assert.ok(html.includes("announcements:['Comunicados','Prepare, revise e acompanhe comunicados"), "A seção Comunicados deve ter uma descrição correspondente às funções existentes.");
const editorialActionHandler = functionBody(html, "async function jtaHandleAdminAction(target){");
assert.ok(editorialActionHandler.includes("match(/^(\\d{4})-(\\d{2})-(\\d{2}) (\\d{2}):(\\d{2})$/)"), "O agendamento deve validar o formato de data/hora local.");
assert.ok(editorialActionHandler.includes("localDate.getTime()<=Date.now()"), "O agendamento deve rejeitar datas passadas.");
assert.ok(editorialActionHandler.includes("target.disabled=false;throw error"), "A ação deve reabilitar o botão quando o salvamento falhar.");


assert.ok(html.includes("interview.style.display=show?'grid':'none'"), "Os campos de entrevista devem aparecer somente quando o tipo Entrevista for selecionado.");
assert.ok(html.includes("announcement.style.display=show?'grid':'none'"), "Os campos de comunicado devem aparecer somente quando o tipo Comunicado for selecionado.");
const queueSubmitStart = html.indexOf("const categoryForm=e.target.closest('[data-jta-category-create]')");
const queueSubmitEnd = html.indexOf("root.addEventListener('click'", queueSubmitStart);
assert.notEqual(queueSubmitStart, -1, "O salvamento da fila editorial não foi encontrado.");
const queueSubmit = html.slice(queueSubmitStart, queueSubmitEnd);
assert.ok(queueSubmit.includes("interviewee:String(fd.get('interviewee')||'').trim()"), "O formulário deve persistir a pessoa entrevistada.");
assert.ok(queueSubmit.includes("questions:String(fd.get('interview_questions')||'').trim()"), "O formulário deve persistir perguntas e respostas.");
assert.ok(queueSubmit.includes("content_type==='interview'&&(!interview.interviewee||!interview.questions)"), "Entrevistas precisam validar entrevistado e conteúdo antes do salvamento.");
assert.ok(queueSubmit.includes("payload={body,summary,...(interview?{interview}:{})") && queueSubmit.includes("...(announcement?{announcement}:{})"), "Os dados estruturados de entrevistas e comunicados devem ser persistidos no payload JSONB da fila, sem criar armazenamento local.");
assert.ok(queueSubmit.includes("announcement=content_type==='announcement'"), "O formulário deve coletar os metadados de comunicado.");
assert.ok(queueSubmit.includes("announcement_audience") && queueSubmit.includes("announcement_priority"), "O comunicado deve persistir público-alvo e prioridade.");
assert.ok(queueSubmit.includes("announcement_valid_until") && queueSubmit.includes("announcement_location"), "O comunicado deve persistir validade e local/setor.");
assert.ok(queueSubmit.includes("...(announcement?{announcement}:{})"), "Os metadados de comunicado devem ser persistidos no JSONB da fila.");

console.log("OK: formulário estruturado de entrevistas integrado à fila editorial do Supabase.");


const trashRestoreProposal = fs.readFileSync("sql/proposals/jornatec-restore-trash-owner-guard-v64.sql", "utf8");
assert.ok(trashRestoreProposal.includes("v_level = 4 and v_item.submitted_by is distinct from auth.uid()"), "A proposta da lixeira deve impedir nível 4 de restaurar itens de outros autores, inclusive quando o autor está nulo.");
assert.ok(trashRestoreProposal.includes("drop policy if exists jt_editorial_trash_read") && trashRestoreProposal.includes("snapshot->>'submitted_by' = auth.uid()::text"), "A leitura da lixeira deve ser limitada por autoria via RLS.");
assert.ok(trashRestoreProposal.includes("v_level not in (0, 4)"), "A proposta da lixeira deve manter apenas níveis 0 e 4 autorizados.");
assert.ok(trashRestoreProposal.includes("v_item public.jornatec_editorial_queue"), "A proposta deve consultar e bloquear o item original antes de restaurar.");
assert.ok(trashRestoreProposal.includes("restored_at is null") && trashRestoreProposal.includes("expires_at > now()"), "A proposta deve preservar expiração e restauração única.");
console.log("OK: proposta de restauração da lixeira com verificação de propriedade.");

const teamPage = functionBody(html, "async function loadAdminTeam(host){");
assert.ok(teamPage.includes("supabaseClient.rpc('jornatec_list_user_roles')"), "A equipe deve usar a RPC protegida existente, sem expor perfis por consulta alternativa.");
assert.ok(teamPage.includes("if(level!==0)"), "A listagem completa da equipe deve respeitar o acesso exclusivo do Criador à RPC.");
assert.ok(teamPage.includes("groups=[0,1,2,3,4,5]"), "A equipe deve agrupar os integrantes pelos seis níveis existentes.");
assert.ok(teamPage.includes("users.filter(u=>Number(u.level)===n)"), "Os grupos devem ser derivados dos níveis reais retornados pelo Supabase.");
assert.ok(teamPage.includes("O banco atual não possui uma estrutura de turmas"), "A tela não deve fingir que o cadastro de turmas já existe.");
assert.ok(html.includes("if(id==='teams'){loadAdminTeam(c);return;}"), "A rota Equipe e turmas deve abrir sua implementação própria.");
assert.ok(html.includes("data-jta-team-refresh") && html.includes("loadAdminTeam($('jta-content'))"), "A equipe deve permitir atualizar os dados exibidos.");
console.log("OK: equipe administrativa conectada à lista protegida de perfis e cargos.");

const directorReport = functionBody(html, "async function jtaLoadDirectorReport(host){");
assert.ok(directorReport.includes("select('id',{count:'exact',head:true})"), "O relatório deve usar contagens exatas do Supabase, não estimativas da amostra.");
assert.ok(directorReport.includes("exactCount('documents',q=>q.eq('is_public',true))"), "O total de publicações deve contar apenas documentos públicos.");
assert.ok(directorReport.includes("exactCount('events')"), "O relatório deve contar eventos diretamente no banco.");
assert.ok(directorReport.includes("exactCount('jornatec_editorial_queue',q=>q.eq('status','review'))"), "O relatório deve contar itens em revisão com filtro no banco.");
assert.ok(directorReport.includes("data-jta-director-refresh"), "O relatório deve permitir atualização manual.");
assert.ok(directorReport.includes("não registra visualizações, visitantes únicos"), "O relatório deve declarar a ausência de métricas de audiência em vez de inventá-las.");
assert.ok(html.includes("if(id==='director'){jtaLoadDirectorReport(c);return;}"), "A rota Relatório da direção deve abrir o relatório conectado.");
assert.ok(html.includes("director:['Relatório da direção','Indicadores reais de publicações"), "A descrição da rota deve corresponder aos indicadores disponíveis.");
console.log("OK: relatório da direção com contagens exatas e limites de audiência explícitos.");



const suggestionsMigration = fs.readFileSync("sql/migrations/2026-12-18-reader-suggestions.sql", "utf8");
assert.match(suggestionsMigration, /enable row level security/i, "Sugestões devem ter RLS habilitado.");
assert.ok(suggestionsMigration.includes("auth.uid()") && suggestionsMigration.includes("user_id"), "Leitores só podem criar e consultar suas próprias sugestões.");
assert.match(suggestionsMigration, /jornatec_can_administer_editorial/, "A leitura e moderação administrativa devem exigir permissão editorial.");
assert.match(suggestionsMigration, /status = 'new'/, "O leitor não pode escolher o estado inicial da sugestão.");
assert.ok(html.includes('id="public-suggestion-form"'), "O portal deve apresentar o formulário de sugestões.");
assert.ok(html.includes("from('jornatec_reader_suggestions').insert({user_id:user.id,title,body,status:'new'})"), "O formulário deve persistir sugestões no Supabase vinculadas ao usuário autenticado.");
assert.ok(html.includes("async function jtaLoadAdminSuggestions(host)"), "A administração deve carregar a caixa de sugestões real.");
assert.ok(html.includes("if(id==='suggestions'){jtaLoadAdminSuggestions(c);return;}"), "A rota de sugestões deve abrir sua tela funcional.");
assert.ok(html.includes("data-jta-suggestion-status") && html.includes("reviewed_by:user.id"), "A equipe deve conseguir moderar sugestões com registro do responsável.");
assert.ok(html.includes("jtaLoadMySuggestions"), "O leitor deve conseguir acompanhar o estado das próprias sugestões.");
console.log("OK: sugestões de leitores com RLS, envio autenticado e moderação administrativa.");


assert.ok(html.includes("select('id,owner_id,type,title,text,theme,created_at,event_options(id,event_id,text,votes)')"), "A administração deve carregar o responsável real de cada evento.");
assert.ok(html.includes('data-jta-event-edit='), "Os eventos próprios devem apresentar a ação de edição.");
assert.ok(html.includes(".eq('id',id).eq('owner_id',user.id).select('id')"), "A edição deve restringir a atualização ao responsável autenticado.");
assert.ok(html.includes("Somente o responsável pelo evento pode editá-lo."), "A interface deve explicar a restrição de edição por proprietário.");
console.log("OK: edição de eventos e enquetes limitada ao responsável autenticado.");

const siteSettingsMigration = fs.readFileSync("sql/migrations/2026-12-17-jornatec-site-settings.sql", "utf8");
assert.match(siteSettingsMigration, /enable row level security/i);
assert.match(siteSettingsMigration, /jornatec_is_creator\(\)/);
assert.match(siteSettingsMigration, /grant select .* to anon, authenticated/i);
assert.ok(html.includes("async function jtaLoadSiteSettings(host)"), "A tela de configurações precisa consultar o registro persistente.");
const consentMigration = fs.readFileSync("sql/migrations/2026-12-18-jornatec-image-consents.sql", "utf8");
assert.match(consentMigration, /enable row level security/i);
assert.match(consentMigration, /jornatec_is_creator\(\)/);
assert.match(consentMigration, /revoke all .* from anon, authenticated/i);
assert.ok(html.includes("async function jtaLoadImageConsents(host)"), "A área de autorizações deve carregar os registros reais.");
assert.ok(html.includes("async function jtaSaveImageConsent(form)"), "A área deve cadastrar autorizações.");
assert.ok(html.includes("async function jtaUpdateImageConsent(button)"), "A área deve permitir atualizar a situação da autorização.");
assert.ok(html.includes("if(id==='consent'){jtaLoadImageConsents(c);return;}"), "A rota de autorizações deve abrir o módulo.");
assert.ok(html.includes("async function jtaLoadHighlights(host)"), "A gestão de destaques deve ter uma tela própria.");
assert.ok(html.includes("async function jtaSaveHighlights(form)"), "A gestão de destaques deve salvar os campos persistentes da home.");
assert.ok(html.includes("if(id==='highlights'){jtaLoadHighlights(c);return;}"), "A rota de destaques deve abrir sua tela funcional.");
assert.ok(html.includes("async function jtaLoadAudience(host)"), "O relatório deve calcular indicadores reais.");
assert.ok(html.includes("async function jtaLoadSessions(host)"), "A tela de acessos deve mostrar dados reais de autenticação.");
assert.ok(html.includes("'jornatec_image_consents'") && html.includes("'jornatec_site_settings'") && html.includes("'jornatec_reader_suggestions'"), "A exportação administrativa deve incluir os novos registros persistentes.");

const inviteFunction = fs.readFileSync("supabase/functions/jornatec-admin-invites/index.ts", "utf8");
assert.match(inviteFunction, /jornatec_is_creator/);
assert.match(inviteFunction, /auth\.admin\.inviteUserByEmail/);
assert.match(inviteFunction, /SUPABASE_SERVICE_ROLE_KEY/);
assert.match(inviteFunction, /level<1\|\|level>5/);
assert.doesNotMatch(inviteFunction, /SUPABASE_SERVICE_ROLE_KEY[^\n]*index\.html/);
console.log("OK: convites seguros, consentimentos privados, destaques e relatórios administrativos.");

assert.ok(html.includes("async function jtaLoadInvites(host)"), "A tela de convites deve consultar o serviço de autenticação no servidor.");
assert.ok(html.includes("async function jtaSubmitInvite(form)"), "A tela de convites deve enviar convites pelo Supabase Auth.");
assert.ok(html.includes("sb.functions.invoke('jornatec-admin-invites'"), "O frontend deve chamar a Edge Function de convites.");
assert.ok(html.includes("if(id==='invites'){jtaLoadInvites(c);return;}"), "A rota de convites deve abrir o módulo funcional.");
assert.ok(html.includes("const inviteForm=e.target.closest('[data-jta-invite-form]')"), "O formulário de convites deve ser enviado pelo evento submit.");

assert.ok(html.includes("async function jtaSaveSiteSettings(form)"), "A tela precisa salvar as configurações no Supabase.");
assert.ok(html.includes(".from('jornatec_site_settings').update("), "O salvamento deve atualizar a tabela persistente.");
assert.ok(html.includes("if(level!==0)throw new Error('Somente o Criador pode salvar"), "A interface deve restringir a alteração ao Criador.");
assert.ok(html.includes("async function jtaLoadPublicSiteSettings()"), "O portal público deve carregar a identidade salva.");
assert.ok(html.includes("await jtaLoadPublicSiteSettings();await restoreSession(true)"), "As configurações públicas devem carregar antes da restauração da sessão.");
assert.ok(html.includes("if(id==='settings'){jtaLoadSiteSettings(c);return;}"), "A rota de configurações deve abrir a tela funcional.");
assert.ok(html.includes("const settingsForm=e.target.closest('[data-jta-site-settings-form]')"), "O formulário de configurações deve salvar no evento de envio, não no clique.");
console.log("OK: configurações públicas persistentes e acesso exclusivo do Criador verificados.");


const publicSettingsStart=html.indexOf("async function jtaLoadPublicSiteSettings(){");
const publicSettingsEnd=html.indexOf("\nasync function jtaLoadAdminSuggestions(",publicSettingsStart);
assert.ok(publicSettingsStart>=0&&publicSettingsEnd>publicSettingsStart,"A rotina pública de configurações deve estar isolada para validação.");
const publicSettings=html.slice(publicSettingsStart,publicSettingsEnd);
assert.match(publicSettings,/String\(data\.public_title\|\|'JornalTec'\)\.trim\(\)\|\|'JornalTec'/,"Título ausente ou composto só por espaços deve voltar ao nome padrão.");
assert.match(publicSettings,/String\(data\.tagline\|\|'As notícias da nossa comunidade escolar\.'\)\.trim\(\)\|\|'As notícias da nossa comunidade escolar\.'/,"Frase pública ausente ou vazia deve usar uma descrição padrão.");
assert.match(publicSettings,/Array\.isArray\(data\.homepage_highlights\)/,"Destaques inválidos não podem ser tratados como uma lista confiável.");
assert.match(publicSettings,/filter\(v=>typeof v==='string'&&v\.trim\(\)\)/,"Destaques devem ignorar valores não textuais e strings vazias.");
assert.match(publicSettings,/\.slice\(0,6\)/,"A página pública deve respeitar o limite de seis destaques mesmo se o banco retornar mais.");
assert.match(publicSettings,/else message\?\.remove\(\)/,"Mensagem removida no banco deve desaparecer do portal sem deixar conteúdo antigo.");
assert.match(publicSettings,/else highlights\?\.remove\(\)/,"Lista vazia ou inválida deve remover destaques antigos do portal.");
assert.match(publicSettings,/catch\(e\)\{console\.warn\('JornalTec: não foi possível carregar as configurações públicas\.'/,"Falha de configuração pública deve ser isolada e não bloquear o restante do portal.");
console.log("OK: configurações públicas tolerantes a dados ausentes, inválidos e limites de conteúdo.");
