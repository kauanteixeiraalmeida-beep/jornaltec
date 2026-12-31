import test from "node:test";
import assert from "node:assert/strict";
import { createAdminService, EDITORIAL_STATUSES, ROLE_NAMES } from "../src/modules/administration/services/adminService.js";

function createMockClient({ rows = [], counts = {}, rpcResult = { ok: true }, errors = {} } = {}) {
  const calls = [];
  const resultFor = (table, selected) => {
    if (errors[table]) return { data: null, count: null, error: { message: errors[table] } };
    if (selected?.head) return { data: null, count: counts[table] ?? 0, error: null };
    if (selected?.single) return { data: rows[0] ?? null, count: null, error: null };
    return { data: ["jornatec_editorial_queue", "jornatec_editorial_trash", "events", "event_votes"].includes(table) ? rows : [], count: null, error: null };
  };
  const queryFor = (table) => {
    const state = { table, selected: null, filters: [], orders: [], limit: null, inserted: null };
    const query = {
      select(columns, options) { state.selected = { columns, ...options }; return query; },
      insert(values) { state.inserted = values; return query; },
      order(column, options) { state.orders.push([column, options]); return query; },
      limit(value) { state.limit = value; return query; },
      eq(column, value) { state.filters.push([column, value]); return query; },
      in(column, values) { state.filters.push([column, values]); return query; },
      single() { state.selected = { ...state.selected, single: true }; return query; },
      then(resolve, reject) { return Promise.resolve(resultFor(table, state.selected)).then(resolve, reject); },
    };
    calls.push({ type: "query", state });
    return query;
  };
  return {
    calls,
    from: queryFor,
    rpc(name, args) {
      calls.push({ type: "rpc", name, args });
      return Promise.resolve({ data: rpcResult, error: null });
    },
  };
}

test("permissões editoriais vêm exclusivamente das RPCs de autorização do banco", async () => {
  const client = createMockClient();
  client.rpc = (name, args) => {
    client.calls.push({ type: "rpc", name, args });
    const values = {
      jornatec_current_access_level: 3,
      jornatec_can_administer_editorial: true,
      jornatec_can_review_editorial: true,
      jornatec_can_delete_editorial_content: false,
    };
    return Promise.resolve({ data: values[name], error: null });
  };
  const service = createAdminService({ getClient: () => client });
  const permissions = await service.getMyEditorialPermissions();
  assert.deepEqual(permissions, {
    accessLevel: 3,
    canAdminister: true,
    canReview: true,
    canDeletePublished: false,
  });
  assert.deepEqual(client.calls.map((call) => call.name), [
    "jornatec_current_access_level",
    "jornatec_can_administer_editorial",
    "jornatec_can_review_editorial",
    "jornatec_can_delete_editorial_content",
  ]);
});

test("falha em uma RPC de permissão não concede acesso parcial", async () => {
  const client = createMockClient({ rpcResult: true });
  client.rpc = (name, args) => {
    client.calls.push({ type: "rpc", name, args });
    return Promise.resolve({
      data: name === "jornatec_current_access_level" ? 3 : true,
      error: name === "jornatec_can_review_editorial" ? { message: "RPC indisponível" } : null,
    });
  };
  const service = createAdminService({ getClient: () => client });
  await assert.rejects(service.getMyEditorialPermissions(), (error) => error.message === "RPC indisponível");
});

test("consulta do próprio nível usa a RPC de sessão e valida a resposta", async () => {
  const client = createMockClient({ rpcResult: 3 });
  const service = createAdminService({ getClient: () => client });
  assert.equal(await service.getCurrentAccessLevel(), 3);
  assert.deepEqual(client.calls[0], { type: "rpc", name: "jornatec_current_access_level", args: undefined });

  const noRoleClient = createMockClient({ rpcResult: null });
  assert.equal(await createAdminService({ getClient: () => noRoleClient }).getCurrentAccessLevel(), null);

  const invalidClient = createMockClient({ rpcResult: 9 });
  await assert.rejects(createAdminService({ getClient: () => invalidClient }).getCurrentAccessLevel(), /nível de acesso inválido/);
});

test("listagem de usuários usa a RPC protegida e normaliza resposta vazia", async () => {
  const client = createMockClient({ rpcResult: [{ user_id: "user-1", level: 4 }] });
  const service = createAdminService({ getClient: () => client });
  const users = await service.listUsers();
  assert.deepEqual(users, [{ user_id: "user-1", level: 4 }]);
  assert.deepEqual(client.calls[0], { type: "rpc", name: "jornatec_list_user_roles", args: undefined });

  const emptyClient = createMockClient({ rpcResult: null });
  assert.deepEqual(await createAdminService({ getClient: () => emptyClient }).listUsers(), []);
});

test("exclusão administrativa de evento chama a RPC protegida com identificador normalizado", async () => {
  const client = createMockClient({ rpcResult: true });
  const service = createAdminService({ getClient: () => client });
  assert.equal(await service.deleteEvent(" event-7 "), true);
  assert.deepEqual(client.calls[0], {
    type: "rpc",
    name: "jornatec_delete_event",
    args: { p_event_id: "event-7" },
  });
  await assert.rejects(service.deleteEvent("  "), /Evento inválido/);
  assert.equal(client.calls.length, 1, "Identificador inválido não deve alcançar o banco.");
});

test("listagem administrativa de eventos inclui a autoria para ações por responsável", async () => {
  const client = createMockClient({ rows: [{ id: "event-1", owner_id: "user-1", title: "Aviso" }] });
  const service = createAdminService({ getClient: () => client });
  const rows = await service.listEvents({ limit: 20 });
  assert.equal(rows[0].owner_id, "user-1");
  const query = client.calls[0].state;
  assert.match(query.selected.columns, /owner_id/);
  assert.equal(query.limit, 20);
});

test("contagens do painel filtram documentos para conteúdo público", async () => {
  const client = createMockClient({ counts: { documents: 4, events: 2 } });
  const service = createAdminService({ getClient: () => client });
  const counts = await service.getDashboardCounts();
  const docsQuery = client.calls.find((call) => call.state?.table === "documents");
  assert.deepEqual(docsQuery.state.filters, [["is_public", true]]);
  assert.equal(counts.find((item) => item.table === "documents").count, 4);
  assert.equal(counts.length, 6);
});

test("painel agrupa o fluxo editorial e preserva falha da fila", async () => {
  const client = createMockClient({
    rows: [{ id: "1", status: "review" }, { id: "2", status: "review" }, { id: "3", status: "published" }, { id: "4", status: "unknown" }],
    counts: { documents: 3 },
  });
  const data = await createAdminService({ getClient: () => client }).getDashboardData();
  assert.equal(data.flow.review, 2);
  assert.equal(data.flow.published, 1);
  assert.equal(data.flow.draft, 0);
  assert.equal(data.queueOk, true);
  assert.ok(Number.isFinite(Date.parse(data.generatedAt)));

  const failedClient = createMockClient({ errors: { jornatec_editorial_queue: "RLS bloqueou a consulta" } });
  const failed = await createAdminService({ getClient: () => failedClient }).getDashboardData();
  assert.equal(failed.queueOk, false);
  assert.equal(failed.queueError, "RLS bloqueou a consulta");
});

test("atribuição de cargo não permite promover alguém ao nível reservado 0", async () => {
  const client = createMockClient();
  const service = createAdminService({ getClient: () => client });
  await assert.rejects(service.assignUserRole("user-1", 0), /reservado ao Criador/);
  assert.equal(client.calls.length, 0);
  await service.assignUserRole(" user-2 ", 5);
  assert.deepEqual(client.calls[0], {
    type: "rpc",
    name: "jornatec_assign_user_role",
    args: { p_user_id: "user-2", p_level: 5, p_role_name: ROLE_NAMES[5] },
  });
});

test("transição editorial valida status, identificador e data de agendamento", async () => {
  const client = createMockClient();
  const service = createAdminService({ getClient: () => client });
  await assert.rejects(service.transitionEditorialItem({ itemId: "", status: "review" }), /Identificador/);
  await assert.rejects(service.transitionEditorialItem({ itemId: "item-1", status: "invalid" }), /Transição/);
  await assert.rejects(service.transitionEditorialItem({ itemId: "item-1", status: "scheduled" }), /data do agendamento/);
  await service.transitionEditorialItem({ itemId: " item-2 ", status: "review", note: "Revisado" });
  assert.deepEqual(client.calls[0], {
    type: "rpc",
    name: "jornatec_transition_editorial_item",
    args: { p_item_id: "item-2", p_new_status: "review", p_note: "Revisado", p_scheduled_at: null },
  });
  assert.ok(EDITORIAL_STATUSES.includes("published"));
});

test("fila limita volume e aplica filtros declarados", async () => {
  const client = createMockClient({ rows: [{ id: "1" }] });
  const service = createAdminService({ getClient: () => client });
  const rows = await service.listEditorialQueue({ status: "review", contentType: "article", limit: 900 });
  assert.equal(rows.length, 1);
  const query = client.calls[0].state;
  assert.equal(query.limit, 500);
  assert.deepEqual(query.filters, [["status", "review"], ["content_type", "article"]]);
});

test("histórico de versão usa snapshot atual e RPC declarada", async () => {
  const snapshot = { id: "item-9", title: "Matéria", status: "review" };
  const client = createMockClient({ rows: [snapshot] });
  const service = createAdminService({ getClient: () => client });
  await service.saveEditorialVersion(" item-9 ");
  assert.deepEqual(client.calls[0].state.filters, [["id", "item-9"]]);
  assert.deepEqual(client.calls[1], {
    type: "rpc",
    name: "jornatec_save_editorial_version",
    args: { p_item_id: "item-9", p_snapshot: snapshot },
  });
});

test("lixeira e restauração usam RPCs existentes e validam identificadores", async () => {
  const client = createMockClient();
  const service = createAdminService({ getClient: () => client });
  await service.moveEditorialToTrash(" item-3 ");
  await service.restoreEditorialFromTrash(" trash-3 ");
  assert.deepEqual(client.calls, [
    { type: "rpc", name: "jornatec_move_editorial_to_trash", args: { p_item_id: "item-3" } },
    { type: "rpc", name: "jornatec_restore_editorial_from_trash", args: { p_trash_id: "trash-3" } },
  ]);
  await assert.rejects(service.moveEditorialToTrash(" "), /Identificador/);
  await assert.rejects(service.restoreEditorialFromTrash(" "), /Identificador/);
});

test("lixeira editorial é consultada em ordem recente e com limite seguro", async () => {
  const rows = [{ id: "trash-1", deleted_at: "2026-12-08T10:00:00Z" }];
  const client = createMockClient({ rows });
  const service = createAdminService({ getClient: () => client });
  assert.deepEqual(await service.listEditorialTrash({ limit: 900 }), rows);
  assert.equal(client.calls[0].state.table, "jornatec_editorial_trash");
  assert.equal(client.calls[0].state.limit, 500);
  assert.deepEqual(client.calls[0].state.orders, [["deleted_at", { ascending: false }]]);
});


test("eventos administrativos consultam avisos e enquetes com opções em ordem estável", async () => {
  const rows = [{ id: "event-1", type: "opcoes", title: "Qual tema?", event_options: [{ id: "opt-1", text: "Ciência" }] }];
  const client = createMockClient({ rows });
  const service = createAdminService({ getClient: () => client });
  assert.deepEqual(await service.listEvents({ limit: 700 }), rows);
  const query = client.calls[0].state;
  assert.equal(query.table, "events");
  assert.equal(query.limit, 500);
  assert.deepEqual(query.orders, [
    ["position", { referencedTable: "event_options", ascending: true }],
    ["id", { referencedTable: "event_options", ascending: true }],
    ["created_at", { ascending: false }],
  ]);
});


test("exclusão de evento delega à RPC existente e valida identificador", async () => {
  const client = createMockClient({ rpcResult: true });
  const service = createAdminService({ getClient: () => client });
  assert.equal(await service.deleteEvent(" event-7 "), true);
  assert.deepEqual(client.calls[0], {
    type: "rpc",
    name: "jornatec_delete_event",
    args: { p_event_id: "event-7" },
  });
  await assert.rejects(service.deleteEvent(" "), /Evento inválido/);
});


test("criação de aviso e enquete grava evento e opções com posição estável", async () => {
  const event = { id: "event-10", title: "Qual atividade?" };
  const client = createMockClient({ rows: [event] });
  const service = createAdminService({ getClient: () => client });
  assert.deepEqual(await service.createEvent({
    ownerId: " user-1 ",
    type: "opcoes",
    title: " Qual atividade? ",
    text: " Escolha uma opção ",
    theme: { color: "#123456" },
    options: [" Teatro ", " Música "],
  }), event);
  assert.deepEqual(client.calls[0].state.inserted, {
    owner_id: "user-1", type: "opcoes", title: "Qual atividade?",
    text: "Escolha uma opção", theme: { color: "#123456" },
  });
  assert.deepEqual(client.calls[1].state.inserted, [
    { event_id: "event-10", text: "Teatro", position: 0 },
    { event_id: "event-10", text: "Música", position: 1 },
  ]);
  await assert.rejects(service.createEvent({
    ownerId: "user-1", type: "opcoes", title: "Enquete", options: ["Só uma"],
  }), /entre 2 e 6 opções/);
});

test("voto de enquete usa a RPC existente e valida índice", async () => {
  const client = createMockClient({ rpcResult: null });
  const service = createAdminService({ getClient: () => client });
  assert.equal(await service.castEventVote(" event-2 ", 1), null);
  assert.deepEqual(client.calls[0], {
    type: "rpc", name: "cast_event_vote",
    args: { p_event_id: "event-2", p_option_index: 1 },
  });
  await assert.rejects(service.castEventVote("event-2", -1), /Opção de voto inválida/);
  await assert.rejects(service.castEventVote("", 0), /Evento inválido/);
});


test("consulta votos do usuário apenas para os eventos solicitados", async () => {
  const client = createMockClient({ rows: [{ event_id: "event-1", option_index: 2 }] });
  const service = createAdminService({ getClient: () => client });
  assert.deepEqual(await service.listMyEventVotes(" user-1 ", ["event-1", "event-2"]), [
    { event_id: "event-1", option_index: 2 },
  ]);
  assert.deepEqual(client.calls[0].state.filters, [
    ["user_id", "user-1"], ["event_id", ["event-1", "event-2"]],
  ]);
  assert.deepEqual(await service.listMyEventVotes("user-1", []), []);
  assert.equal(client.calls.length, 1);
});
