import test from "node:test";
import assert from "node:assert/strict";
import { createEventsController } from "../src/modules/administration/controllers/eventsController.js";

test("lista eventos e enquetes pelo serviço modular", async () => {
  const rows = [{ id: "event-1", type: "aviso", title: "Reunião" }];
  const calls = [];
  const controller = createEventsController({
    service: { async listEvents(options) { calls.push(["list", options]); return rows; }, async deleteEvent(id) { calls.push(["remove", id]); return true; }, async createEvent(payload) { calls.push(["create", payload]); return rows[0]; }, async castEventVote(id, option) { calls.push(["vote", id, option]); return null; }, async listMyEventVotes(userId, ids) { calls.push(["my-votes", userId, ids]); return []; } },
  });
  assert.deepEqual(await controller.list({ limit: 250 }), rows);
  assert.deepEqual(calls, [["list", { limit: 250 }]]);
  assert.equal(await controller.remove("event-1"), true);
  assert.deepEqual(calls[1], ["remove", "event-1"]);
  assert.deepEqual(await controller.create({ title: "Aviso" }), rows[0]);
  assert.deepEqual(calls[2], ["create", { title: "Aviso" }]);
  assert.equal(await controller.vote("event-1", 1), null);
  assert.deepEqual(calls[3], ["vote", "event-1", 1]);
  assert.deepEqual(await controller.listMyVotes("user-1", ["event-1"]), []);
  assert.deepEqual(calls[4], ["my-votes", "user-1", ["event-1"]]);
});

test("não aceita serviço de eventos incompleto", () => {
  assert.throws(() => createEventsController({ service: {} }), /Serviço de eventos inválido/);
});
