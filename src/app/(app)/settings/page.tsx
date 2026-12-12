import type { Metadata } from "next";
import { LogOut } from "lucide-react";
import { getCurrentUser } from "@/lib/auth/current-user";
import { createClient } from "@/lib/supabase/server";
import { logout } from "@/app/(auth)/actions";
import { PageHeader } from "@/components/page-header";
import { PasswordForm, ProfileForm } from "@/components/settings-forms";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const user = await getCurrentUser();
  const supabase = await createClient();
  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, notify_warranty, notify_maintenance, notify_email")
    .eq("id", user.id)
    .maybeSingle();

  return (
    <>
      <PageHeader title="Settings" description={user.email ?? undefined} />
      <div className="grid max-w-3xl gap-5">
        <section className="rounded-2xl border border-line bg-white p-5 sm:p-6">
          <h2 className="mb-4 text-base font-semibold">Profile and reminders</h2>
          <ProfileForm
            fullName={profile?.full_name ?? ""}
            notifyWarranty={profile?.notify_warranty ?? true}
            notifyMaintenance={profile?.notify_maintenance ?? true}
            notifyEmail={profile?.notify_email ?? true}
          />
        </section>
        <section className="rounded-2xl border border-line bg-white p-5 sm:p-6">
          <h2 className="mb-4 text-base font-semibold">Change password</h2>
          <PasswordForm />
        </section>
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-white p-5 sm:p-6">
          <div>
            <h2 className="text-base font-semibold">Log out</h2>
            <p className="text-sm text-muted-foreground">End your session on this device.</p>
          </div>
          <form action={logout}>
            <button
              type="submit"
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-line bg-white px-4 text-sm font-medium text-navy hover:bg-surface"
            >
              <LogOut className="size-4" /> Log out
            </button>
          </form>
        </section>
      </div>
    </>
  );
}
