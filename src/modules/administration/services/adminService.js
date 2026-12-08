import { getSupabaseClient } from "../../../services/supabase/client.js";

const ROLE_NAMES = Object.freeze({
  0: "Criador",
  1: "Beta tester",
  2: "Direção",
  3: "Coordenação e professores autorizados",
  4: "Criadores de jornais e publicadores",
  5: "Leitores",
});

const EDITORIAL_STATUSES = Object.freeze([
  "draft",
  "review",
  "approved",
  "scheduled",
  "published",
  "rejected",
  "archived",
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

/**
 * Camada de dados da Central Administrativa.
 * As permissões efetivas continuam sendo aplicadas pelas RPCs e pelo RLS.
 * Não usar esta camada para substituir as políticas do banco.
 */
export const adminService = Object.freeze({
  roleNames: ROLE_NAMES,
  editorialStatuses: EDITORIAL_STATUSES,

  async listUsers() {
    const sb = getSupabaseClient();
    const rows = await unwrap(sb.rpc("jornatec_list_user_roles"));
    return Array.isArray(rows) ? rows : [];
  },

  async assignUserRole(userId, level) {
    if (typeof userId !== "string" || !userId.trim()) {
      throw new TypeError("Usuário inválido.");
    }
    const parsedLevel = assertLevel(level);
    if (parsedLevel === 0) {
      throw new Error("O nível 0 é reservado ao Criador.");
    }
    const sb = getSupabaseClient();
    return unwrap(
      sb.rpc("jornatec_assign_user_role", {
        p_user_id: userId.trim(),
        p_level: parsedLevel,
        p_role_name: ROLE_NAMES[parsedLevel],
      }),
    );
  },

  async listEditorialQueue({ status, contentType, limit = 100 } = {}) {
    if (status && !EDITORIAL_STATUSES.includes(status)) {
      throw new TypeError("Status editorial inválido.");
    }
    const safeLimit = Math.min(500, Math.max(1, Number(limit) || 100));
    const sb = getSupabaseClient();
    let query = sb
      .from("jornatec_editorial_queue")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(safeLimit);
    if (status) query = query.eq("status", status);
    if (contentType) query = query.eq("content_type", contentType);
    const rows = await unwrap(query);
    return Array.isArray(rows) ? rows : [];
  },

  async transitionEditorialItem({ itemId, status, note = null, scheduledAt = null }) {
    const id = assertItemId(itemId);
    if (!EDITORIAL_STATUSES.includes(status)) {
      throw new TypeError("Transição editorial inválida.");
    }
    if (status === "scheduled" && !scheduledAt) {
      throw new TypeError("Informe a data do agendamento.");
    }
    const sb = getSupabaseClient();
    return unwrap(
      sb.rpc("jornatec_transition_editorial_item", {
        p_item_id: id,
        p_new_status: status,
        p_note: note,
        p_scheduled_at: scheduledAt,
      }),
    );
  },

  async getDashboardCounts() {
    const sb = getSupabaseClient();
    const tables = [
      ["documents", "Publicações"],
      ["events", "Eventos"],
      ["comments", "Comentários"],
      ["categories", "Categorias"],
      ["jornatec_editorial_queue", "Fila editorial"],
      ["jornatec_admin_audit", "Auditoria"],
    ];
    return Promise.all(
      tables.map(async ([table, label]) => {
        const { count, error } = await sb
          .from(table)
          .select("*", { count: "exact", head: true });
        return error
          ? { table, label, count: null, ok: false, error: error.message }
          : { table, label, count: count ?? 0, ok: true };
      }),
    );
  },
});

export { ROLE_NAMES, EDITORIAL_STATUSES };
