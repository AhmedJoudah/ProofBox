import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type CurrentUser = { id: string; email: string };

/**
 * The logged-in user, verified with Supabase (signature-checked token).
 * Redirects to /login when nobody is logged in. Cached per request, so
 * calling it from several components reads the session only once.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const id = data?.claims?.sub;
  if (!id) redirect("/login");
  return { id, email: (data.claims.email as string | undefined) ?? "" };
});
