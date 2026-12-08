import { createAdminService } from "./services/adminService.js";

// Reuse the authenticated client created by the legacy application. This keeps
// one Supabase session/storage key while the interface migrates incrementally.
window.jtaAdminService = createAdminService({
  getClient: () => window.jtaGetSupabaseClient?.(),
});

window.dispatchEvent(new CustomEvent("jta:admin-service-ready"));
