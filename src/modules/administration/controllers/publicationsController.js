/**
 * Controller de gerenciamento de publicações.
 * O Supabase/RLS permanece como autoridade final de autorização.
 */
export function createPublicationsController({ service }) {
  const methods = ["listPublishedDocuments", "updateDocumentVisibility", "updateDocumentMetadata"];
  if (!service || methods.some((name) => typeof service[name] !== "function")) {
    throw new TypeError("Serviço de publicações inválido.");
  }
  return Object.freeze({
    list(options) { return service.listPublishedDocuments(options); },
    setVisibility(documentId, isPublic) {
      return service.updateDocumentVisibility(documentId, isPublic);
    },
    updateMetadata(documentId, metadata) {
      return service.updateDocumentMetadata(documentId, metadata);
    },
  });
}
