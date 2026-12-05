import { headers } from "next/headers";

/**
 * Base URL used in email links (confirm account, reset password).
 * Set NEXT_PUBLIC_SITE_URL in production (e.g. https://proofbox.vercel.app).
 */
export async function getSiteUrl(): Promise<string> {
  const configured = process.env.NEXT_PUBLIC_SITE_URL;
  if (configured) return configured.replace(/\/$/, "");
  const h = await headers();
  const origin = h.get("origin");
  if (origin) return origin;
  const host = h.get("host");
  return host ? `http://${host}` : "http://localhost:3000";
}
