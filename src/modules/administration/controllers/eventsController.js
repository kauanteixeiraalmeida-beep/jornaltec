/**
 * Controller de eventos e enquetes da Central Administrativa.
 * A criação e a votação continuam nos fluxos legados já conectados ao Supabase.
 */
export function createEventsController({ service }) {
  if (!service || typeof service.listEvents !== "function" || typeof service.deleteEvent !== "function") {
    throw new TypeError("Serviço de eventos inválido.");
  }
  return Object.freeze({
    list(options) {
      return service.listEvents(options);
    },
    remove(eventId) {
      return service.deleteEvent(eventId);
    },
  });
}
