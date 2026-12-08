import { createAdminService } from "./services/adminService.js";
import { createPeopleController } from "./controllers/peopleController.js";

// Reuse the authenticated client created by the legacy application. This keeps
// one Supabase session/storage key while the interface migrates incrementally.
window.jtaAdminService = createAdminService({
  getClient: () => window.jtaGetSupabaseClient?.(),
});

window.jtaPeopleController = createPeopleController({
  service: window.jtaAdminService,
  getAccessLevel: async () => {
    const client = window.jtaGetSupabaseClient?.();
    if (!client) throw new Error("Sessão do Supabase indisponível.");
    const { data, error } = await client.rpc("jornatec_get_access_level");
    if (error) throw error;
    return data;
  },
});

window.dispatchEvent(new CustomEvent("jta:admin-service-ready"));
