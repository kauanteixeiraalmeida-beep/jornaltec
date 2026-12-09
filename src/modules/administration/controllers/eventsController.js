/**
 * Controller de eventos e enquetes da Central Administrativa.
 * Centraliza leitura, criação, votação e exclusão sem criar uma sessão Supabase paralela.
 */
export function createEventsController({ service }) {
  if (!service || typeof service.listEvents !== "function" || typeof service.deleteEvent !== "function" || typeof service.createEvent !== "function" || typeof service.castEventVote !== "function" || typeof service.listMyEventVotes !== "function") {
    throw new TypeError("Serviço de eventos inválido.");
  }
  return Object.freeze({
    list(options) {
      return service.listEvents(options);
    },
    remove(eventId) {
      return service.deleteEvent(eventId);
    },
    create(payload) {
      return service.createEvent(payload);
    },
    vote(eventId, optionIndex) {
      return service.castEventVote(eventId, optionIndex);
    },
    listMyVotes(userId, eventIds) {
      return service.listMyEventVotes(userId, eventIds);
    },
  });
}
