/**
 * Controller da área Pessoas e Acessos.
 * Mantém autorização de interface explícita e delega as regras definitivas ao Supabase.
 */
export function createPeopleController({ service, getAccessLevel }) {
  if (!service || typeof service.getCurrentAccessLevel !== "function" || typeof service.listUsers !== "function" || typeof service.assignUserRole !== "function") {
    throw new TypeError("Serviço administrativo inválido.");
  }
  if (typeof getAccessLevel !== "function") {
    throw new TypeError("A verificação de acesso precisa ser uma função.");
  }

  async function assertCreator() {
    const rawLevel = await getAccessLevel();
    const level = rawLevel === null || rawLevel === undefined ? null : Number(rawLevel);
    if (level !== 0) {
      const error = new Error("A área Pessoas e Acessos é restrita ao Criador.");
      error.code = "JTA_CREATOR_ONLY";
      throw error;
    }
  }

  return Object.freeze({
    async getMyEditorialPermissions() {
      return service.getMyEditorialPermissions();
    },

    async getMyAccess() {
      const level = await service.getCurrentAccessLevel();
      return {
        level,
        roleName: level === null ? null : service.roleNames?.[level] ?? null,
      };
    },

    async listUsers() {
      await assertCreator();
      return service.listUsers();
    },

    async assignUserRole(userId, level) {
      await assertCreator();
      return service.assignUserRole(userId, level);
    },
  });
}
