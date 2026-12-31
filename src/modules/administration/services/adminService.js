import { getSupabaseClient } from "../../../services/supabase/client.js";

export const ROLE_NAMES = Object.freeze({
  0: "Criador",
  1: "Beta tester",
  2: "Direção",
  3: "Coordenação e professores autorizados",
  4: "Criadores de jornais e publicadores",
  5: "Leitores",
});

export const EDITORIAL_STATUSES = Object.freeze([
  "draft", "review", "approved", "scheduled", "published", "rejected", "archived",
]);

const DASHBOARD_TABLES = Object.freeze([
  ["documents", "Publicações"],
  ["events", "Eventos"],
  ["comments", "Comentários"],
  ["categories", "Categorias"],
  ["jornatec_editorial_queue", "Fila editorial"],
  ["jornatec_admin_audit", "Auditoria"],
]);

function assertLevel(level) {
  const parsed = Number(level);
  if (!Number.isInteger(parsed) || parsed < 0 || parsed > 5) {
    throw new TypeError("Nível de acesso inválido.");
  }
  return parsed;
}

function assertItemId(id) {
  if (typeof id !== "string" || !id.trim()) {
    throw new TypeError("Identificador do item editorial inválido.");
  }
  return id.trim();
}

async function unwrap(query) {
  const { data, error } = await query;
  if (error) throw error;
  return data;
}

async function countTable(sb, table, label) {
  let query = sb.from(table).select("*", { count: "exact", head: true });
  if (table === "documents") query = query.eq("is_public", true);
  const { count, error } = await query;
  return error
    ? { table, label, count: null, ok: false, error: error.message }
    : { table, label, count: count ?? 0, ok: true };
}

/**
 * Factory isolada para permitir testes de contrato sem conexão real.
 * As regras de autorização continuam no RLS e nas RPCs do banco.
 */
export function createAdminService({ getClient = getSupabaseClient } = {}) {
  if (typeof getClient !== "function") throw new TypeError("O provedor do Supabase precisa ser uma função.");

  return Object.freeze({
    roleNames: ROLE_NAMES,
    editorialStatuses: EDITORIAL_STATUSES,

    async getCurrentAccessLevel() {
      const level = await unwrap(getClient().rpc("jornatec_current_access_level"));
      if (level === null || level === undefined) return null;
      const parsed = Number(level);
      if (!Number.isInteger(parsed) || parsed < 0 || parsed > 5) {
        throw new Error("O Supabase retornou um nível de acesso inválido.");
      }
      return parsed;
    },

    async getMyEditorialPermissions() {
      const sb = getClient();
      const [level, canAdminister, canReview, canDelete] = await Promise.all([
        sb.rpc("jornatec_current_access_level"),
        sb.rpc("jornatec_can_administer_editorial"),
        sb.rpc("jornatec_can_review_editorial"),
        sb.rpc("jornatec_can_delete_editorial_content"),
      ]);
      for (const result of [level, canAdminister, canReview, canDelete]) {
        if (result.error) throw result.error;
      }
      const accessLevel = level.data === null || level.data === undefined ? null : Number(level.data);
      if (accessLevel !== null && (!Number.isInteger(accessLevel) || accessLevel < 0 || accessLevel > 5)) {
        throw new Error("O Supabase retornou um nível de acesso inválido.");
      }
      return Object.freeze({
        accessLevel,
        canAdminister: canAdminister.data === true,
        canReview: canReview.data === true,
        canDeletePublished: canDelete.data === true,
      });
    },

    async listUsers() {
      const rows = await unwrap(getClient().rpc("jornatec_list_user_roles"));
      return Array.isArray(rows) ? rows : [];
    },

    async assignUserRole(userId, level) {
      if (typeof userId !== "string" || !userId.trim()) throw new TypeError("Usuário inválido.");
      const parsedLevel = assertLevel(level);
      if (parsedLevel === 0) throw new Error("O nível 0 é reservado ao Criador.");
      return unwrap(getClient().rpc("jornatec_assign_user_role", {
        p_user_id: userId.trim(),
        p_level: parsedLevel,
        p_role_name: ROLE_NAMES[parsedLevel],
      }));
    },

    async listEditorialQueue({ status, contentType, limit = 100 } = {}) {
      if (status && !EDITORIAL_STATUSES.includes(status)) throw new TypeError("Status editorial inválido.");
      const safeLimit = Math.min(500, Math.max(1, Number(limit) || 100));
      let query = getClient().from("jornatec_editorial_queue")
        .select("*").order("created_at", { ascending: false }).limit(safeLimit);
      if (status) query = query.eq("status", status);
      if (contentType) query = query.eq("content_type", contentType);
      const rows = await unwrap(query);
      return Array.isArray(rows) ? rows : [];
    },

    async transitionEditorialItem({ itemId, status, note = null, scheduledAt = null }) {
      const id = assertItemId(itemId);
      if (!EDITORIAL_STATUSES.includes(status)) throw new TypeError("Transição editorial inválida.");
      if (status === "scheduled" && !scheduledAt) throw new TypeError("Informe a data do agendamento.");
      return unwrap(getClient().rpc("jornatec_transition_editorial_item", {
        p_item_id: id,
        p_new_status: status,
        p_note: note,
        p_scheduled_at: scheduledAt,
      }));
    },

    async listEditorialTrash({ limit = 200 } = {}) {
      const safeLimit = Math.min(500, Math.max(1, Number(limit) || 200));
      const rows = await unwrap(getClient().from("jornatec_editorial_trash")
        .select("*").order("deleted_at", { ascending: false }).limit(safeLimit));
      return Array.isArray(rows) ? rows : [];
    },

    async saveEditorialVersion(itemId) {
      const id = assertItemId(itemId);
      const sb = getClient();
      const snapshot = await unwrap(sb.from("jornatec_editorial_queue").select("*").eq("id", id).single());
      return unwrap(sb.rpc("jornatec_save_editorial_version", {
        p_item_id: id,
        p_snapshot: snapshot,
      }));
    },

    async moveEditorialToTrash(itemId) {
      const id = assertItemId(itemId);
      return unwrap(getClient().rpc("jornatec_move_editorial_to_trash", { p_item_id: id }));
    },

    async restoreEditorialFromTrash(trashId) {
      const id = assertItemId(trashId);
      return unwrap(getClient().rpc("jornatec_restore_editorial_from_trash", { p_trash_id: id }));
    },


    async createEvent({ ownerId, type, title, text = null, theme = {}, options = [] } = {}) {
      if (typeof ownerId !== "string" || !ownerId.trim()) throw new TypeError("Responsável pelo evento inválido.");
      if (!["aviso", "opcoes"].includes(type)) throw new TypeError("Tipo de evento inválido.");
      if (typeof title !== "string" || !title.trim()) throw new TypeError("Informe o título do evento.");
      if (text !== null && typeof text !== "string") throw new TypeError("Texto do evento inválido.");
      if (!theme || typeof theme !== "object" || Array.isArray(theme)) throw new TypeError("Tema do evento inválido.");
      const cleanOptions = Array.isArray(options) ? options.map((option) => String(option ?? "").trim()).filter(Boolean) : [];
      if (type === "opcoes" && (cleanOptions.length < 2 || cleanOptions.length > 6)) {
        throw new TypeError("A enquete precisa ter entre 2 e 6 opções.");
      }
      const sb = getClient();
      const created = await unwrap(sb.from("events")
        .insert({ owner_id: ownerId.trim(), type, title: title.trim(), text: text?.trim() || null, theme })
        .select().single());
      if (!created?.id) throw new Error("O banco não retornou o evento criado.");
      if (type === "opcoes") {
        await unwrap(sb.from("event_options").insert(cleanOptions.map((option, position) => ({
          event_id: created.id, text: option, position,
        }))));
      }
      return created;
    },

    async listMyEventVotes(userId, eventIds) {
      if (typeof userId !== "string" || !userId.trim()) throw new TypeError("Usuário inválido.");
      if (!Array.isArray(eventIds) || eventIds.some((id) => typeof id !== "string" || !id.trim())) {
        throw new TypeError("Lista de eventos inválida.");
      }
      if (!eventIds.length) return [];
      const rows = await unwrap(getClient().from("event_votes")
        .select("event_id,option_index")
        .eq("user_id", userId.trim())
        .in("event_id", eventIds));
      return Array.isArray(rows) ? rows : [];
    },

    async castEventVote(eventId, optionIndex) {
      if (typeof eventId !== "string" || !eventId.trim()) throw new TypeError("Evento inválido.");
      if (!Number.isInteger(optionIndex) || optionIndex < 0 || optionIndex > 5) throw new TypeError("Opção de voto inválida.");
      return unwrap(getClient().rpc("cast_event_vote", {
        p_event_id: eventId.trim(),
        p_option_index: optionIndex,
      }));
    },

    async deleteEvent(eventId) {
      if (typeof eventId !== "string" || !eventId.trim()) throw new TypeError("Evento inválido.");
      return unwrap(getClient().rpc("jornatec_delete_event", { p_event_id: eventId.trim() }));
    },

    async listEvents({ limit = 500 } = {}) {
      const safeLimit = Math.min(500, Math.max(1, Number(limit) || 500));
      const rows = await unwrap(getClient().from("events")
        .select("id,owner_id,type,title,text,theme,created_at,event_options(id,event_id,text,votes)")
        .order("position", { referencedTable: "event_options", ascending: true })
        .order("id", { referencedTable: "event_options", ascending: true })
        .order("created_at", { ascending: false })
        .limit(safeLimit));
      return Array.isArray(rows) ? rows : [];
    },

    async listPublishedDocuments({ limit = 500 } = {}) {
      const safeLimit = Math.min(500, Math.max(1, Number(limit) || 500));
      const rows = await unwrap(getClient().from("documents")
        .select("*").order("created_at", { ascending: false }).limit(safeLimit));
      return Array.isArray(rows) ? rows : [];
    },

    async updateDocumentVisibility(documentId, isPublic) {
      if (typeof documentId !== "string" || !documentId.trim()) throw new TypeError("Documento inválido.");
      if (typeof isPublic !== "boolean") throw new TypeError("Visibilidade inválida.");
      return unwrap(getClient().from("documents").update({ is_public: isPublic })
        .eq("id", documentId.trim()).select("id,is_public").single());
    },

    async updateDocumentMetadata(documentId, { title, section }) {
      if (typeof documentId !== "string" || !documentId.trim()) throw new TypeError("Documento inválido.");
      if (typeof title !== "string" || !title.trim()) throw new TypeError("O título não pode ficar vazio.");
      if (section !== null && typeof section !== "string") throw new TypeError("Seção inválida.");
      return unwrap(getClient().from("documents")
        .update({ title: title.trim(), section: typeof section === "string" && section.trim() ? section.trim() : null })
        .eq("id", documentId.trim()).select("id,title,section").single());
    },

    async getDashboardCounts() {
      const sb = getClient();
      return Promise.all(DASHBOARD_TABLES.map(([table, label]) => countTable(sb, table, label)));
    },

    async getDashboardData() {
      const sb = getClient();
      const [counts, queueResult] = await Promise.all([
        Promise.all(DASHBOARD_TABLES.map(([table, label]) => countTable(sb, table, label))),
        sb.from("jornatec_editorial_queue").select("id,status")
          .order("created_at", { ascending: false }).limit(1000),
      ]);
      const flow = Object.fromEntries(EDITORIAL_STATUSES.map((status) => [status, 0]));
      const queueError = queueResult.error?.message ?? null;
      if (!queueError) {
        for (const item of queueResult.data ?? []) {
          if (Object.hasOwn(flow, item.status)) flow[item.status] += 1;
        }
      }
      return { counts, flow, queueOk: !queueError, queueError, generatedAt: new Date().toISOString() };
    },
  });
}

export const adminService = createAdminService();
