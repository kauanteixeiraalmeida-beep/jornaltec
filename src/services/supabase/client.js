import { createClient } from "@supabase/supabase-js";
import { assertSupabaseConfig, env } from "../../core/config/env.js";

let client;

export function getSupabaseClient() {
  assertSupabaseConfig();
  if (!client) {
    client = createClient(env.supabaseUrl, env.supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
      global: {
        headers: { "X-Client-Info": "jornaltec-v64" },
      },
    });
  }
  return client;
}

export function isSupabaseConfigured() {
  try {
    assertSupabaseConfig();
    return true;
  } catch {
    return false;
  }
}
