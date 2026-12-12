import type { Metadata } from "next";
import Link from "next/link";
import { Download, LogOut } from "lucide-react";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getAccount } from "@/lib/account";
import { createClient } from "@/lib/supabase/server";
import { logout } from "@/app/(auth)/actions";
import { PageHeader, secondaryLink } from "@/components/page-header";
import { HouseholdForm, PasswordForm, ProfileForm } from "@/components/settings-forms";
import { PlusBadge, UpgradePrompt } from "@/components/plans/plan-ui";
import { PLUS_DEFAULT_MAINTENANCE_DAYS, PLUS_DEFAULT_WARRANTY_DAYS } from "@/lib/plans";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const user = await getCurrentUser();
  const account = await getAccount();
  const supabase = await createClient();
  const [{ data: profile }, { data: members }] = await Promise.all([
    supabase
      .from("profiles")
      .select("full_name, notify_warranty, notify_maintenance, notify_email, warranty_reminder_days, maintenance_reminder_days")
      .eq("id", user.id)
      .maybeSingle(),
    account.isPlus
      ? supabase.from("household_members").select("id, name, products(count)").order("name")
      : Promise.resolve({ data: null }),
  ]);

  return (
    <>
      <PageHeader title="Settings" description={user.email ?? undefined} />
      <div className="grid max-w-3xl gap-5">
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-white p-5 sm:p-6">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold">
              Plan: {account.isPlus ? "ProofBox Plus" : "ProofBox Free"}
              {account.isPlus && <PlusBadge label={account.source === "payment" ? "Plus" : "Plus · demo"} />}
            </h2>
            <p className="text-sm text-muted-foreground">
              {account.isPlus
                ? "Unlimited products and all Plus features."
                : `${account.productCount} of ${account.productLimit} products used.`}
            </p>
          </div>
          <Link href="/plans" className={secondaryLink}>Manage plan</Link>
        </section>

        <section className="rounded-2xl border border-line bg-white p-5 sm:p-6">
          <h2 className="mb-4 text-base font-semibold">Profile and reminders</h2>
          <ProfileForm
            fullName={profile?.full_name ?? ""}
            notifyWarranty={profile?.notify_warranty ?? true}
            notifyMaintenance={profile?.notify_maintenance ?? true}
            notifyEmail={profile?.notify_email ?? true}
            isPlus={account.isPlus}
            warrantyDays={profile?.warranty_reminder_days ?? PLUS_DEFAULT_WARRANTY_DAYS}
            maintenanceDays={profile?.maintenance_reminder_days ?? PLUS_DEFAULT_MAINTENANCE_DAYS}
          />
        </section>

        {account.isPlus ? (
          <>
            <section className="rounded-2xl border border-line bg-white p-5 sm:p-6">
              <h2 className="mb-1 flex items-center gap-2 text-base font-semibold">Household <PlusBadge /></h2>
              <p className="mb-4 text-sm text-muted-foreground">Keep track of whose product is whose.</p>
              <HouseholdForm
                members={(members ?? []).map((m) => ({
                  id: m.id as string,
                  name: m.name as string,
                  products: Number((m.products as unknown as { count: number }[])?.[0]?.count ?? 0),
                }))}
              />
            </section>
            <section className="rounded-2xl border border-line bg-white p-5 sm:p-6">
              <h2 className="mb-1 flex items-center gap-2 text-base font-semibold">Export and backup <PlusBadge /></h2>
              <p className="mb-4 text-sm text-muted-foreground">
                Download all your records. Keep the JSON file as a backup; open the CSV in Excel or Google Sheets.
              </p>
              <div className="flex flex-wrap gap-2">
                <a href="/export?format=csv" className={secondaryLink}><Download className="size-4" /> Products (CSV)</a>
                <a href="/export?format=json" className={secondaryLink}><Download className="size-4" /> Full backup (JSON)</a>
              </div>
            </section>
          </>
        ) : (
          <UpgradePrompt title="Household members, data export and more" feature="settings">
            Organise products by family member, download a backup of all your records, and get more reminders.
          </UpgradePrompt>
        )}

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
