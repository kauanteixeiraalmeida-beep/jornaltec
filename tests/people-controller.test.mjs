import test from "node:test";
import assert from "node:assert/strict";
import { createPeopleController } from "../src/modules/administration/controllers/peopleController.js";

function setup({ level = 0, users = [] } = {}) {
  const calls = [];
  const service = {
    roleNames: { 0: "Criador", 1: "Beta tester", 2: "Direção", 3: "Coordenação", 4: "Publicador", 5: "Leitor" },
    async getCurrentAccessLevel() { calls.push(["getCurrentAccessLevel"]); return level; },
    async listUsers() { calls.push(["listUsers"]); return users; },
    async assignUserRole(userId, role) { calls.push(["assignUserRole", userId, role]); return { ok: true }; },
  };
  const controller = createPeopleController({ service, getAccessLevel: async () => level });
  return { controller, calls };
}

test("controller delega consulta das permissões editoriais ao serviço", async () => {
  const expected = { accessLevel: 3, canAdminister: true, canReview: true, canDeletePublished: false };
  const calls = [];
  const service = {
    roleNames: {},
    async getCurrentAccessLevel() { return 3; },
    async getMyEditorialPermissions() { calls.push(["getMyEditorialPermissions"]); return expected; },
    async listUsers() { return []; },
    async assignUserRole() {},
  };
  const controller = createPeopleController({ service, getAccessLevel: async () => 3 });
  assert.deepEqual(await controller.getMyEditorialPermissions(), expected);
  assert.deepEqual(calls, [["getMyEditorialPermissions"]]);
});

test("cada usuário pode consultar apenas o próprio nível de acesso", async () => {
  const { controller, calls } = setup({ level: 3 });
  assert.deepEqual(await controller.getMyAccess(), { level: 3, roleName: "Coordenação" });
  assert.deepEqual(calls, [["getCurrentAccessLevel"]]);
});

test("conta sem cargo recebe nível nulo sem assumir permissões", async () => {
  const { controller } = setup({ level: null });
  assert.deepEqual(await controller.getMyAccess(), { level: null, roleName: null });
});

test("Criador pode listar usuários usando o serviço administrativo", async () => {
  const users = [{ user_id: "u1", level: 5 }];
  const { controller, calls } = setup({ users });
  assert.deepEqual(await controller.listUsers(), users);
  assert.deepEqual(calls, [["listUsers"]]);
});

test("outros níveis não podem listar dados pessoais pela camada de interface", async () => {
  for (const level of [null, 1, 2, 3, 4, 5]) {
    const { controller, calls } = setup({ level });
    await assert.rejects(controller.listUsers(), (error) => error.code === "JTA_CREATOR_ONLY");
    assert.deepEqual(calls, []);
  }
});

test("atribuição de cargo exige Criador e delega ao serviço", async () => {
  const { controller, calls } = setup();
  assert.deepEqual(await controller.assignUserRole("u2", 4), { ok: true });
  assert.deepEqual(calls, [["assignUserRole", "u2", 4]]);
  const restricted = setup({ level: 3 });
  await assert.rejects(restricted.controller.assignUserRole("u2", 4), /restrita ao Criador/);
  assert.deepEqual(restricted.calls, []);
});

test("controller valida dependências obrigatórias", () => {
  assert.throws(() => createPeopleController({ service: {}, getAccessLevel: async () => 0 }), /Serviço administrativo/);
  assert.throws(() => createPeopleController({ service: { getCurrentAccessLevel() {}, listUsers() {}, assignUserRole() {} } }), /verificação de acesso/);
});
