/**
 * Telas administrativas complementares do JornalTec.
 * Não simula recursos que ainda não possuem backend: beta é um painel de prontidão,
 * e o encerramento anual gera um pacote exportável sem apagar ou alterar registros.
 */
const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
}[c]));

const archiveTables = Object.freeze([
  ["documents", "created_at", "Publicações"],
  ["events", "created_at", "Eventos e enquetes"],
  ["comments", "created_at", "Comentários"],
  ["jornatec_editorial_queue", "created_at", "Fila editorial"],
  ["jornatec_editorial_versions", "created_at", "Versões editoriais"],
  ["jornatec_editorial_trash", "deleted_at", "Itens enviados à lixeira"],
  ["jornatec_admin_audit", "created_at", "Auditoria administrativa"],
  ["jornatec_role_audit", "created_at", "Histórico de cargos", true],
  ["jornatec_reader_suggestions", "created_at", "Sugestões de leitores"],
  ["jornatec_image_consents", "created_at", "Autorizações de imagem"],
]);

async function creatorContext() {
  const client = window.jtaGetSupabaseClient?.();
  if (!client) throw new Error("A conexão autenticada com o Supabase não está disponível.");
  const { data: { user }, error: userError } = await client.auth.getUser();
  if (userError) throw userError;
  if (!user) throw new Error("Sua sessão expirou. Entre novamente.");
  const { data: isCreator, error: guardError } = await client.rpc("jornatec_is_creator");
  if (guardError) throw guardError;
  if (isCreator !== true) throw new Error("Esta operação é exclusiva da conta Criador.");
  return { client, user };
}

function renderError(host, title, error) {
  host.innerHTML = `<article class="jta-card"><h3>${esc(title)}</h3><p>Não foi possível concluir esta operação.</p><p role="alert" style="color:#a33;font-size:12px">${esc(error?.message ?? error)}</p><button class="jta-btn" type="button" data-jta-advanced-retry> Tentar novamente </button></article>`;
}

async function renderBeta(host) {
  host.innerHTML = '<article class="jta-card">Verificando recursos experimentais…</article>';
  try {
    await creatorContext();
    const items = [
      ["Fluxo editorial e aprovação", "Conectado", "Fila Supabase, transições, histórico e lixeira."],
      ["Sugestões de leitores", "Conectado", "Recebimento e moderação com políticas RLS."],
      ["Configurações e destaques do portal", "Conectado", "Persistência centralizada; edição restrita ao Criador."],
      ["Autorizações de imagem", "Conectado", "Cadastro privado e controle de situação."],
      ["Convites e contas", "Conectado", "Operações privilegiadas executadas pela Edge Function."],
      ["Métricas de audiência", "Parcial", "Há contagens de registros; visitas e visualizações ainda não são coletadas."],
      ["Agendamento automático", "Pendente", "A data pode ser registrada, mas a rotina de publicação no servidor ainda precisa ser ativada."],
      ["Turmas e encerramento anual", "Pendente", "Exigem modelo de dados e fluxo institucional próprios."],
    ];
    host.innerHTML = `<article class="jta-card"><div class="jta-card-head"><div><h3>Recursos beta e prontidão</h3><p>Visão de recursos reais do JornalTec. Este painel não ativa permissões nem altera configurações de produção.</p></div><span class="jta-tag">Somente Criador</span></div><div style="display:grid;gap:0;margin-top:12px">${items.map(([name,state,detail]) => `<div style="display:grid;grid-template-columns:minmax(160px,1fr) auto;gap:8px;padding:12px 0;border-top:1px solid #e7edf3"><div><b>${esc(name)}</b><small style="display:block;color:#718096;margin-top:4px">${esc(detail)}</small></div><span class="jta-tag" style="align-self:start">${esc(state)}</span></div>`).join("")}</div><p style="font-size:12px;color:#718096;margin-top:12px">Os estados são informativos. Não há alternância de flags beta persistentes no banco; por isso nenhum botão de ativação fictício é apresentado.</p></article>`;
  } catch (error) { renderError(host, "Recursos beta", error); }
}

async function readYearTable(client, table, timeColumn, start, end) {
  const rows = [];
  const pageSize = 500;
  for (let offset = 0; offset <= 10000; offset += pageSize) {
    const { data, error } = await client.from(table).select("*")
      .gte(timeColumn, start).lt(timeColumn, end)
      .order(timeColumn, { ascending: true }).order("id", { ascending: true })
      .range(offset, offset + pageSize - 1);
    if (error) throw new Error(`${table}: ${error.message}`);
    // A ordenação secundária por ID mantém a paginação estável quando
    // muitos registros compartilham o mesmo timestamp.
    if (offset === 10000) {
      if (data?.length) throw new Error(`${table}: limite de 10.000 registros por tabela atingido; exportação interrompida para não gerar arquivo incompleto.`);
      return rows;
    }
    rows.push(...(data ?? []));
    if (!data || data.length < pageSize) return rows;
  }
  return rows;
}

async function exportSchoolYear(host, form) {
  const button = form.querySelector('button[type="submit"]');
  const status = host.querySelector("[data-jta-year-status]");
  button.disabled = true;
  button.textContent = "Preparando arquivo…";
  try {
    const { client, user } = await creatorContext();
    const year = Number(new FormData(form).get("school_year"));
    if (!Number.isInteger(year) || year < 2000 || year > 2200) throw new Error("Informe um ano válido entre 2000 e 2200.");
    const start = `${year}-01-01T00:00:00.000Z`;
    const end = `${year + 1}-01-01T00:00:00.000Z`;
    const results = await Promise.all(archiveTables.map(async ([table, column, label, optional = false]) => {
      try {
        return { table, label, available: true, rows: await readYearTable(client, table, column, start, end) };
      } catch (error) {
        if (!optional) throw error;
        return { table, label, available: false, rows: [], error: error?.message ?? String(error) };
      }
    }));
    const unavailable = results.filter((item) => !item.available);
    const bundle = {
      format: "jornatec-school-year-archive",
      version: 1,
      school_year: year,
      exported_at: new Date().toISOString(),
      exported_by: user.id,
      period: { start, end_exclusive: end },
      complete: unavailable.length === 0,
      unavailable_tables: unavailable.map(({ table, label, error }) => ({ table, label, error })),
      note: unavailable.length
        ? "Arquivo parcial: uma ou mais tabelas opcionais não estavam disponíveis. Confira unavailable_tables antes de tratar esta cópia como arquivo completo. Nenhum registro foi apagado, movido ou alterado."
        : "Pacote de preservação completo para as tabelas consultadas. Nenhum registro foi apagado, movido ou alterado.",
      tables: Object.fromEntries(results.map(({ table, rows }) => [table, rows])),
      summary: results.map(({ table, label, rows, available }) => ({ table, label, available, records: rows.length })),
    };
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `jornatec-arquivo-escolar-${year}.json`;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    status.textContent = unavailable.length
      ? `Arquivo parcial gerado com ${results.reduce((sum, item) => sum + item.rows.length, 0)} registros. ${unavailable.length} tabela(s) opcional(is) indisponível(is); confira o campo unavailable_tables antes de usar como cópia completa.`
      : `Arquivo gerado com ${results.reduce((sum, item) => sum + item.rows.length, 0)} registros. Guarde-o em local institucional seguro.`;
    status.style.color = unavailable.length ? "#8a5a00" : "#19734a";
  } catch (error) {
    status.textContent = `Falha na exportação: ${error?.message ?? error}`;
    status.style.color = "#a33";
  } finally {
    button.disabled = false;
    button.textContent = "Gerar arquivo do ano letivo";
  }
}

async function renderYear(host) {
  host.innerHTML = '<article class="jta-card">Preparando arquivo escolar…</article>';
  try {
    await creatorContext();
    const year = new Date().getFullYear();
    host.innerHTML = `<article class="jta-card"><div class="jta-card-head"><div><h3>Preservar ano letivo</h3><p>Gere uma cópia dos registros do período para guardar no arquivo institucional.</p></div><span class="jta-tag">Somente Criador</span></div><form data-jta-year-archive-form style="display:grid;gap:12px;max-width:520px;margin-top:14px"><label style="display:grid;gap:6px;font-size:12px;font-weight:700">Ano letivo<input type="number" name="school_year" min="2000" max="2200" required value="${year}" style="padding:11px;border:1px solid #d6e0e8;border-radius:9px"></label><button class="jta-btn jta-primary" type="submit">Gerar arquivo do ano letivo</button><p data-jta-year-status role="status" style="font-size:12px;color:#718096">A exportação consulta o Supabase e inclui publicações, eventos, comentários, fila editorial, versões, lixeira, auditoria, sugestões e autorizações.</p></form></article><article class="jta-card"><h3>O que acontece ao gerar</h3><ul style="padding-left:20px;line-height:1.7"><li>Os registros do ano selecionado são reunidos em um arquivo JSON.</li><li>O arquivo pode ser guardado em um repositório institucional seguro.</li><li>Nenhum dado original é apagado ou alterado.</li><li>Este procedimento ainda não bloqueia contas, não altera o ano ativo e não executa encerramento definitivo.</li></ul><p style="font-size:12px;color:#8a5a00;background:#fff8e8;padding:10px;border-radius:8px">Antes de encerrar oficialmente o ano, confira o arquivo exportado e mantenha uma segunda cópia protegida. Os registros de autorizações de imagem contêm dados pessoais e devem permanecer sob acesso restrito.</p></article>`;
  } catch (error) { renderError(host, "Encerrar ano letivo", error); }
}

window.jtaRenderAdvancedAdminPage = (id, host) => {
  if (id === "beta") { void renderBeta(host); return true; }
  if (id === "year") { void renderYear(host); return true; }
  return false;
};

document.addEventListener("submit", (event) => {
  const form = event.target.closest("[data-jta-year-archive-form]");
  if (!form) return;
  event.preventDefault();
  void exportSchoolYear(document.getElementById("jta-content"), form);
});

document.addEventListener("click", (event) => {
  if (!event.target.closest("[data-jta-advanced-retry]")) return;
  const active = document.querySelector("#jta-nav .jta-nav-btn.active")?.dataset.jtaPage;
  if (active) window.jtAdminRenderPage?.(active);
});
