import type { Metadata } from "next";
import { CheckCircle2, Construction, DatabaseZap } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { FormAlert } from "@/components/auth/form-parts";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  const sp = await searchParams;
  const supabase = await createClient();

  // Reads the user's own profile row. This also proves the database schema
  // and Row Level Security are set up (RLS only returns this user's row).
  const { data: profile, error } = await supabase
    .from("profiles")
    .select("full_name, email, created_at")
    .maybeSingle();

  const firstName = profile?.full_name?.split(" ")[0];

  return (
    <div className="space-y-6">
      {sp.notice === "password-updated" && (
        <FormAlert kind="success">Your password has been updated.</FormAlert>
      )}

      <div>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
          {firstName ? `Hello, ${firstName}` : "Welcome to ProofBox"}
        </h1>
        <p className="mt-1 text-muted-foreground">Your purchases and warranties at a glance.</p>
      </div>

      {error || !profile ? (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-5 text-amber-900">
          <DatabaseZap className="mt-0.5 size-5 shrink-0" />
          <div className="text-sm">
            <p className="font-semibold">Database not ready</p>
            <p className="mt-1">
              You are logged in, but your profile could not be loaded. Run{" "}
              <code className="rounded bg-white/70 px-1">supabase/migrations/0001_init.sql</code>{" "}
              in the Supabase SQL Editor (see README, step 3), then reload this page.
            </p>
          </div>
        </div>
      ) : (
        <div className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-emerald-900">
          <CheckCircle2 className="mt-0.5 size-5 shrink-0" />
          <div className="text-sm">
            <p className="font-semibold">Account and database connected</p>
            <p className="mt-1">
              Signed in as {profile.email}. Member since{" "}
              {new Date(profile.created_at).toLocaleDateString("en-GB", {
                day: "numeric",
                month: "long",
                year: "numeric",
              })}
              .
            </p>
          </div>
        </div>
      )}

      <div className="rounded-2xl border border-dashed border-line bg-white p-8 text-center">
        <span className="mx-auto inline-flex size-12 items-center justify-center rounded-xl bg-brand-light text-brand-deep">
          <Construction className="size-6" />
        </span>
        <h2 className="mt-4 text-lg font-semibold">Products and warranties arrive in Stage 2</h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
          This dashboard will show your product totals, warranty status, upcoming maintenance
          and notifications once those features are built. Nothing here is placeholder data.
        </p>
      </div>
    </div>
  );
}
