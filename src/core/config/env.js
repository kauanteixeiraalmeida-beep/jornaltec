const read = (key) => {
  const value = import.meta.env?.[key];
  return typeof value === "string" ? value.trim() : "";
};

export const env = Object.freeze({
  supabaseUrl: read("VITE_SUPABASE_URL"),
  supabaseAnonKey: read("VITE_SUPABASE_ANON_KEY"),
  appName: read("VITE_APP_NAME") || "JornalTec",
  isDev: Boolean(import.meta.env?.DEV),
});

export function getMissingSupabaseConfig() {
  return [
    ["VITE_SUPABASE_URL", env.supabaseUrl],
    ["VITE_SUPABASE_ANON_KEY", env.supabaseAnonKey],
  ].filter(([, value]) => !value).map(([key]) => key);
}

export function assertSupabaseConfig() {
  const missing = getMissingSupabaseConfig();
  if (missing.length) {
    throw new Error(`Configuração do Supabase ausente: ${missing.join(", ")}. Configure o arquivo .env local.`);
  }
  try {
    new URL(env.supabaseUrl);
  } catch {
    throw new Error("VITE_SUPABASE_URL precisa ser uma URL válida.");
  }
}
