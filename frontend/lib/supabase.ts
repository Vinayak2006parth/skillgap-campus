import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const ENV_SUPABASE_URL = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
const ENV_SUPABASE_ANON_KEY = (
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  ""
).trim();

let cachedClient: SupabaseClient | null = null;
let cachedKey = "";

export function getSupabaseClient(
  fallbackUrl?: string | null,
  fallbackAnonKey?: string | null
): SupabaseClient | null {
  const url = (ENV_SUPABASE_URL || fallbackUrl || "").trim();
  const anonKey = (ENV_SUPABASE_ANON_KEY || fallbackAnonKey || "").trim();

  if (!url || !anonKey) {
    return null;
  }

  const nextKey = `${url}::${anonKey}`;
  if (cachedClient && cachedKey === nextKey) {
    return cachedClient;
  }

  cachedClient = createClient(url, anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });
  cachedKey = nextKey;
  return cachedClient;
}

export function isSupabaseEnvConfigured(): boolean {
  return Boolean(ENV_SUPABASE_URL && ENV_SUPABASE_ANON_KEY);
}
