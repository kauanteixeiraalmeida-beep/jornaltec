import test from "node:test";
import assert from "node:assert/strict";
import { createEditorialController } from "../src/modules/administration/controllers/editorialController.js";

function setup() {
  const calls = [];
  const service = Object.fromEntries([
    ["listEditorialQueue", async (filters) => { calls.push(["listEditorialQueue", filters]); return [{ id: "q1" }]; }],
    ["transitionEditorialItem", async (input) => { calls.push(["transitionEditorialItem", input]); return { ok: true }; }],
    ["saveEditorialVersion", async (id) => { calls.push(["saveEditorialVersion", id]); return { ok: true }; }],
    ["moveEditorialToTrash", async (id) => { calls.push(["moveEditorialToTrash", id]); return { ok: true }; }],
    ["restoreEditorialFromTrash", async (id) => { calls.push(["restoreEditorialFromTrash", id]); return { ok: true }; }],
    ["listEditorialTrash", async (options) => { calls.push(["listEditorialTrash", options]); return []; }],
  ]);
  return { controller: createEditorialController({ service }), calls };
}

test("controller encaminha filtros da fila sem alterar o contrato do serviço", async () => {
  const { controller, calls } = setup();
  const filters = { status: "review", contentType: "article", limit: 250 };
  assert.deepEqual(await controller.listQueue(filters), [{ id: "q1" }]);
  assert.deepEqual(calls, [["listEditorialQueue", filters]]);
});

test("controller encaminha transições, versões, lixeira e restauração", async () => {
  const { controller, calls } = setup();
  const transition = { itemId: "q1", status: "approved", note: null, scheduledAt: null };
  await controller.transition(transition);
  await controller.saveVersion("q1");
  await controller.moveToTrash("q1");
  await controller.restoreFromTrash("trash1");
  await controller.listTrash({ limit: 200 });
  assert.deepEqual(calls, [
    ["transitionEditorialItem", transition],
    ["saveEditorialVersion", "q1"],
    ["moveEditorialToTrash", "q1"],
    ["restoreEditorialFromTrash", "trash1"],
    ["listEditorialTrash", { limit: 200 }],
  ]);
});

test("controller exige todas as operações do serviço", () => {
  assert.throws(() => createEditorialController({ service: {} }), /Serviço do fluxo editorial inválido/);
});
