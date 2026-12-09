import { createAdminService } from "./services/adminService.js";
import { createPeopleController } from "./controllers/peopleController.js";
import { createEditorialController } from "./controllers/editorialController.js";
import { createPublicationsController } from "./controllers/publicationsController.js";
import { createEventsController } from "./controllers/eventsController.js";

// Reuse the authenticated client created by the legacy application. This keeps
// one Supabase session/storage key while the interface migrates incrementally.
window.jtaAdminService = createAdminService({
  getClient: () => window.jtaGetSupabaseClient?.(),
});

window.jtaEditorialController = createEditorialController({
  service: window.jtaAdminService,
});

window.jtaPublicationsController = createPublicationsController({ service: window.jtaAdminService });
window.jtaEventsController = createEventsController({ service: window.jtaAdminService });

window.jtaPeopleController = createPeopleController({
  service: window.jtaAdminService,
  getAccessLevel: () => {
    if (typeof window.fetchAccessLevel !== "function") {
      throw new Error("Verificação de acesso da sessão indisponível.");
    }
    return window.fetchAccessLevel();
  },
});

window.dispatchEvent(new CustomEvent("jta:admin-service-ready"));
