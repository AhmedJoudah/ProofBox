import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { io } from "next/cache";
import { assertSupabaseConfigured, supabaseKey, supabaseUrl } from "./env";

/**
 * Supabase client for Server Components, Server Actions and Route Handlers.
 * Create a new one per request (never share it between requests).
 */
export async function createClient() {
  const cookieStore = await cookies();
  // Supabase checks token expiry with the current time. With Partial Prefetching
  // cookies() can resolve during a prefetch, so io() keeps everything after this
  // line out of prerendering (Next.js 16 Cache Components rule).
  await io();
  assertSupabaseConfigured();

  return createServerClient(supabaseUrl, supabaseKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options)
          );
        } catch {
          // Called from a Server Component, where cookies are read-only.
          // Safe to ignore: proxy.ts refreshes the session cookies.
        }
      },
    },
  });
}
