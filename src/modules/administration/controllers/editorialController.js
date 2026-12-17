/**
 * Controller do fluxo editorial.
 * Centraliza a fronteira entre a interface administrativa e o serviço Supabase.
 * A autorização definitiva continua nas políticas RLS e nas RPCs do banco.
 */
export function createEditorialController({ service }) {
  const required = [
    "listEditorialQueue",
    "transitionEditorialItem",
    "saveEditorialVersion",
    "moveEditorialToTrash",
    "restoreEditorialFromTrash",
    "listEditorialTrash",
  ];
  if (!service || required.some((method) => typeof service[method] !== "function")) {
    throw new TypeError("Serviço do fluxo editorial inválido.");
  }

  return Object.freeze({
    listQueue(filters) {
      return service.listEditorialQueue(filters);
    },
    transition(input) {
      return service.transitionEditorialItem(input);
    },
    saveVersion(itemId) {
      return service.saveEditorialVersion(itemId);
    },
    moveToTrash(itemId) {
      return service.moveEditorialToTrash(itemId);
    },
    restoreFromTrash(trashId) {
      return service.restoreEditorialFromTrash(trashId);
    },
    listTrash(options) {
      return service.listEditorialTrash(options);
    },
  });
}
