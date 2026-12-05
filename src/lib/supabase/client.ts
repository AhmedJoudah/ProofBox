import { createBrowserClient } from "@supabase/ssr";
import { assertSupabaseConfigured, supabaseKey, supabaseUrl } from "./env";

/** Supabase client for code that runs in the browser ("use client" components). */
export function createClient() {
  assertSupabaseConfigured();
  return createBrowserClient(supabaseUrl, supabaseKey);
}
