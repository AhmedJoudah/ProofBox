import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isSupabaseConfigured, supabaseKey, supabaseUrl } from "./env";

/** Pages that need a logged-in user. */
const PROTECTED_PREFIXES = [
  "/dashboard", "/products", "/receipts", "/warranties", "/maintenance", "/notifications", "/settings",
  "/plans", "/insights", "/admin", "/export",
];
/** Pages a logged-in user does not need (sent to the dashboard instead). */
const GUEST_ONLY = ["/login", "/register"];

/**
 * Runs before every page request:
 * 1. refreshes the Supabase session cookie when it is about to expire;
 * 2. redirects guests away from protected pages, and users away from login.
 */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  if (!isSupabaseConfigured) return response;

  const supabase = createServerClient(supabaseUrl, supabaseKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options)
        );
        Object.entries(headers).forEach(([key, value]) =>
          response.headers.set(key, value)
        );
      },
    },
  });

  // getClaims() verifies the token signature; do not use getSession() here.
  const { data } = await supabase.auth.getClaims();
  const isLoggedIn = Boolean(data?.claims?.sub);
  const path = request.nextUrl.pathname;

  const redirectTo = (pathname: string, params?: Record<string, string>) => {
    const url = request.nextUrl.clone();
    url.pathname = pathname;
    url.search = "";
    Object.entries(params ?? {}).forEach(([k, v]) => url.searchParams.set(k, v));
    const redirect = NextResponse.redirect(url);
    // keep any refreshed session cookies
    response.cookies.getAll().forEach((c) => redirect.cookies.set(c));
    return redirect;
  };

  if (!isLoggedIn && PROTECTED_PREFIXES.some((p) => path === p || path.startsWith(p + "/"))) {
    return redirectTo("/login", { next: path });
  }
  if (isLoggedIn && GUEST_ONLY.includes(path)) {
    return redirectTo("/dashboard");
  }

  return response;
}
