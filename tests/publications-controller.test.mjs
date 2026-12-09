import test from "node:test";
import assert from "node:assert/strict";
import { createPublicationsController } from "../src/modules/administration/controllers/publicationsController.js";

function setup() {
  const calls = [];
  const service = {
    async listPublishedDocuments(options) { calls.push(["list", options]); return [{ id: "doc1" }]; },
    async updateDocumentVisibility(id, visible) { calls.push(["visibility", id, visible]); return { id, is_public: visible }; },
    async updateDocumentMetadata(id, metadata) { calls.push(["metadata", id, metadata]); return { id, ...metadata }; },
  };
  return { controller: createPublicationsController({ service }), calls };
}

test("lista documentos usando o serviço administrativo", async () => {
  const { controller, calls } = setup();
  assert.deepEqual(await controller.list({ limit: 300 }), [{ id: "doc1" }]);
  assert.deepEqual(calls, [["list", { limit: 300 }]]);
});

test("encaminha alterações de visibilidade e metadados", async () => {
  const { controller, calls } = setup();
  await controller.setVisibility("doc1", false);
  await controller.updateMetadata("doc1", { title: "Jornal", section: "Escola" });
  assert.deepEqual(calls, [
    ["visibility", "doc1", false],
    ["metadata", "doc1", { title: "Jornal", section: "Escola" }],
  ]);
});

test("não aceita serviço incompleto", () => {
  assert.throws(() => createPublicationsController({ service: {} }), /Serviço de publicações inválido/);
});
