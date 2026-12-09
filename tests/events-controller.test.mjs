import test from "node:test";
import assert from "node:assert/strict";
import { createEventsController } from "../src/modules/administration/controllers/eventsController.js";

test("lista eventos e enquetes pelo serviço modular", async () => {
  const rows = [{ id: "event-1", type: "aviso", title: "Reunião" }];
  const calls = [];
  const controller = createEventsController({
    service: { async listEvents(options) { calls.push(options); return rows; } },
  });
  assert.deepEqual(await controller.list({ limit: 250 }), rows);
  assert.deepEqual(calls, [{ limit: 250 }]);
});

test("não aceita serviço de eventos incompleto", () => {
  assert.throws(() => createEventsController({ service: {} }), /Serviço de eventos inválido/);
});
