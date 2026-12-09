import test from "node:test";
import assert from "node:assert/strict";
import { createEventsController } from "../src/modules/administration/controllers/eventsController.js";

test("lista eventos e enquetes pelo serviço modular", async () => {
  const rows = [{ id: "event-1", type: "aviso", title: "Reunião" }];
  const calls = [];
  const controller = createEventsController({
    service: { async listEvents(options) { calls.push(["list", options]); return rows; }, async deleteEvent(id) { calls.push(["remove", id]); return true; } },
  });
  assert.deepEqual(await controller.list({ limit: 250 }), rows);
  assert.deepEqual(calls, [["list", { limit: 250 }]]);
  assert.equal(await controller.remove("event-1"), true);
  assert.deepEqual(calls[1], ["remove", "event-1"]);
});

test("não aceita serviço de eventos incompleto", () => {
  assert.throws(() => createEventsController({ service: {} }), /Serviço de eventos inválido/);
});
