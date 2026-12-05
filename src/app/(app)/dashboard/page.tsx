import type { Metadata } from "next";
import Link from "next/link";
import {
  Bell,
  Box,
  CalendarClock,
  DatabaseZap,
  Plus,
  ShieldAlert,
  ShieldCheck,
  ShieldX,
  Upload,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { listProducts } from "@/lib/products/queries";
import { formatDate, formatMoney } from "@/lib/format";
import { daysBetween, todayISO } from "@/lib/warranty";
import { WarrantyBadge } from "@/components/products/warranty-badge";
import { FormAlert } from "@/components/auth/form-parts";
import { primaryLink, secondaryLink } from "@/components/page-header";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  const sp = await searchParams;
  const supabase = await createClient();

  const [{ data: profile, error: profileError }, products, maintenance, notifications] = await Promise.all([
    supabase.from("profiles").select("full_name").maybeSingle(),
    listProducts().catch(() => null),
    supabase
      .from("maintenance_tasks")
      .select("id, task_name, due_date, products(product_name)")
      .eq("status", "scheduled")
      .order("due_date", { ascending: true })
      .limit(5),
    supabase
      .from("notifications")
      .select("id, title, message, is_read, created_at, product_id")
      .order("created_at", { ascending: false })
      .limit(5),
  ]);

  if (profileError || products === null) {
    return (
      <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-5 text-amber-900">
        <DatabaseZap className="mt-0.5 size-5 shrink-0" />
        <div className="text-sm">
          <p className="font-semibold">Your data could not be loaded</p>
          <p className="mt-1">Please reload the page. If this keeps happening, check that the database is set up (README, step 3).</p>
        </div>
      </div>
    );
  }

  const count = (s: string) => products.filter((p) => p.status === s).length;
  const stats = [
    { label: "Products", value: products.length, icon: Box, tone: "bg-brand-light text-brand-deep", href: "/products" },
    { label: "Active warranties", value: count("active"), icon: ShieldCheck, tone: "bg-emerald-50 text-emerald-700", href: "/warranties?status=active" },
    { label: "Expiring in 30 days", value: count("expiring"), icon: ShieldAlert, tone: "bg-amber-50 text-amber-700", href: "/warranties?status=expiring" },
    { label: "Expired warranties", value: count("expired"), icon: ShieldX, tone: "bg-red-50 text-red-700", href: "/warranties?status=expired" },
  ];
  const recent = [...products]
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, 5);
  const expiringSoon = products
    .filter((p) => p.status === "expiring")
    .sort((a, b) => (a.warranty!.expiration_date ?? "").localeCompare(b.warranty!.expiration_date ?? ""))
    .slice(0, 3);
  const today = todayISO();
  const firstName = profile?.full_name?.split(" ")[0];

  return (
    <div className="space-y-6">
      {sp.notice === "password-updated" && <FormAlert kind="success">Your password has been updated.</FormAlert>}

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            {firstName ? `Hello, ${firstName}` : "Dashboard"}
          </h1>
          <p className="mt-1 text-muted-foreground">Your purchases and warranties at a glance.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/receipts/new" className={secondaryLink}>
            <Upload className="size-4" /> Upload receipt
          </Link>
          <Link href="/products/new" className={primaryLink}>
            <Plus className="size-4" /> Add purchase
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s) => (
          <Link key={s.label} href={s.href} className="rounded-2xl border border-line bg-white p-4 transition-colors hover:border-brand-soft sm:p-5">
            <span className={`inline-flex size-9 items-center justify-center rounded-xl ${s.tone}`}>
              <s.icon className="size-5" />
            </span>
            <p className="mt-3 text-2xl font-semibold text-navy">{s.value}</p>
            <p className="text-sm text-muted-foreground">{s.label}</p>
          </Link>
        ))}
      </div>

      {expiringSoon.length > 0 && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 sm:p-5">
          <p className="flex items-center gap-2 font-semibold text-amber-900">
            <ShieldAlert className="size-4" /> Warranties ending soon
          </p>
          <ul className="mt-2 space-y-1 text-sm text-amber-900">
            {expiringSoon.map((p) => {
              const left = daysBetween(today, p.warranty!.expiration_date!);
              return (
                <li key={p.id}>
                  <Link href={`/products/${p.id}`} className="font-medium underline-offset-2 hover:underline">
                    {p.product_name}
                  </Link>{" "}
                  · {left === 0 ? "ends today" : `${left} day${left === 1 ? "" : "s"} left`} ({formatDate(p.warranty!.expiration_date)})
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-[1.6fr_1fr]">
        <section className="rounded-2xl border border-line bg-white p-5 sm:p-6">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold">Recent purchases</h2>
            {products.length > 0 && (
              <Link href="/products" className="text-sm font-medium text-brand-deep hover:underline">View all</Link>
            )}
          </div>
          {recent.length === 0 ? (
            <div className="mt-6 text-center">
              <p className="text-sm text-muted-foreground">No products yet. Add your first purchase to start tracking its warranty.</p>
              <Link href="/products/new" className={`${primaryLink} mt-4`}>
                <Plus className="size-4" /> Add purchase
              </Link>
            </div>
          ) : (
            <ul className="mt-3 divide-y divide-line">
              {recent.map((p) => (
                <li key={p.id}>
                  <Link href={`/products/${p.id}`} className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-3 hover:bg-surface">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-navy">{p.product_name}</p>
                      <p className="truncate text-sm text-muted-foreground">
                        {formatDate(p.purchase_date)}
                        {p.purchase_price !== null ? ` · ${formatMoney(p.purchase_price, p.currency)}` : ""}
                        {p.seller_name ? ` · ${p.seller_name}` : ""}
                      </p>
                    </div>
                    <WarrantyBadge status={p.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="space-y-5">
          <section className="rounded-2xl border border-line bg-white p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-base font-semibold">
                <CalendarClock className="size-4 text-brand-deep" /> Upcoming maintenance
              </h2>
              <Link href="/maintenance" className="text-sm font-medium text-brand-deep hover:underline">View all</Link>
            </div>
            {maintenance.data && maintenance.data.length > 0 ? (
              <ul className="mt-3 space-y-2 text-sm">
                {maintenance.data.map((t) => {
                  const late = t.due_date < today;
                  return (
                    <li key={t.id}>
                      <Link href={`/maintenance/${t.id}`} className="flex justify-between gap-2 hover:text-brand-deep">
                        <span className="truncate">{t.task_name}</span>
                        <span className={late ? "shrink-0 font-medium text-red-700" : "shrink-0 text-muted-foreground"}>
                          {late ? "overdue" : formatDate(t.due_date)}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-muted-foreground">
                Nothing scheduled.{" "}
                <Link href="/maintenance/new" className="font-medium text-brand-deep hover:underline">Plan a task</Link>
              </p>
            )}
          </section>

          <section className="rounded-2xl border border-line bg-white p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-base font-semibold">
                <Bell className="size-4 text-brand-deep" /> Recent notifications
              </h2>
              <Link href="/notifications" className="text-sm font-medium text-brand-deep hover:underline">View all</Link>
            </div>
            {notifications.data && notifications.data.length > 0 ? (
              <ul className="mt-3 space-y-3 text-sm">
                {notifications.data.map((n) => (
                  <li key={n.id}>
                    <p className={n.is_read ? "text-ink" : "font-semibold text-navy"}>{n.title}</p>
                    <p className="text-muted-foreground">{n.message}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-muted-foreground">
                No reminders right now. They are created every morning for warranties ending soon and maintenance that is due.
              </p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
