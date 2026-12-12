import type { Metadata } from "next";
import Link from "next/link";
import { Bell, CheckCheck, ShieldCheck, Trash2, Wrench } from "lucide-react";
import { listNotifications, type NotificationFilter } from "@/lib/notifications";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/page-header";
import { deleteNotification, markAllRead, markRead } from "./actions";

export const metadata: Metadata = { title: "Notifications" };

const CATEGORIES = [
  { value: "", label: "All" },
  { value: "warranty", label: "Warranty" },
  { value: "maintenance", label: "Maintenance" },
] as const;

function href(category: string, unread: boolean) {
  const p = new URLSearchParams();
  if (category) p.set("category", category);
  if (unread) p.set("unread", "1");
  const s = p.toString();
  return s ? `/notifications?${s}` : "/notifications";
}

const chip = (active: boolean) =>
  cn(
    "inline-flex h-9 shrink-0 items-center rounded-lg px-3 text-sm font-medium",
    active ? "bg-brand-light text-brand-deep" : "text-ink/75 hover:bg-surface"
  );

export default async function NotificationsPage({ searchParams }: PageProps<"/notifications">) {
  const sp = await searchParams;
  const category = sp.category === "warranty" || sp.category === "maintenance" ? sp.category : "";
  const unread = sp.unread === "1";
  const filter: NotificationFilter = { category: category || undefined, unreadOnly: unread };
  const items = await listNotifications(filter);
  const anyUnread = items.some((n) => !n.is_read);

  return (
    <>
      <PageHeader
        title="Notifications"
        description="Reminders are created every morning for warranties ending soon and maintenance that is due."
        actions={
          anyUnread ? (
            <form action={markAllRead}>
              <button
                type="submit"
                className="inline-flex h-10 items-center gap-2 rounded-lg border border-line bg-white px-4 text-sm font-medium text-navy hover:bg-surface"
              >
                <CheckCheck className="size-4" /> Mark all as read
              </button>
            </form>
          ) : null
        }
      />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-white p-1">
        <nav aria-label="Category" className="flex gap-1 overflow-x-auto">
          {CATEGORIES.map((c) => (
            <Link key={c.value || "all"} href={href(c.value, unread)} className={chip(category === c.value)}
              aria-current={category === c.value ? "page" : undefined}>
              {c.label}
            </Link>
          ))}
        </nav>
        <nav aria-label="Read state" className="flex gap-1">
          <Link href={href(category, false)} className={chip(!unread)}>Everything</Link>
          <Link href={href(category, true)} className={chip(unread)}>Unread</Link>
        </nav>
      </div>

      {items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line bg-white p-10 text-center">
          <span className="mx-auto inline-flex size-12 items-center justify-center rounded-xl bg-brand-light text-brand-deep">
            <Bell className="size-6" />
          </span>
          <h2 className="mt-4 text-lg font-semibold">{unread || category ? "Nothing here" : "No notifications yet"}</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
            You will get a reminder before a warranty ends and when maintenance is due (days depend on your plan, see Settings).
            You can turn reminders off in <Link href="/settings" className="font-medium text-brand-deep hover:underline">Settings</Link>.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white">
          {items.map((n) => {
            const isMaint = n.notification_type.startsWith("maintenance");
            const Icon = isMaint ? Wrench : ShieldCheck;
            const link = n.maintenance_task_id
              ? `/maintenance/${n.maintenance_task_id}`
              : n.product_id
                ? `/products/${n.product_id}`
                : null;
            const urgent = /expired|overdue|_1d|_due$/.test(n.notification_type);
            return (
              <li key={n.id} className={cn("flex gap-3 px-4 py-4 sm:px-5", !n.is_read && "bg-brand-light/40")}>
                <span
                  className={cn(
                    "mt-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded-lg",
                    urgent ? "bg-amber-50 text-amber-700" : "bg-brand-light text-brand-deep"
                  )}
                >
                  <Icon className="size-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 font-medium text-navy">
                    {!n.is_read && <span className="size-2 shrink-0 rounded-full bg-brand" aria-label="Unread" />}
                    {n.title}
                  </p>
                  <p className="mt-0.5 text-sm text-ink">{n.message}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                    <span className="text-muted-foreground">{formatDate(n.created_at)}</span>
                    {n.email_status === "sent" && <span className="text-muted-foreground">· Sent by email</span>}
                    {n.email_status === "failed" && <span className="text-amber-700">· Email could not be delivered</span>}
                    {link && (
                      <Link href={link} className="font-medium text-brand-deep hover:underline">
                        {isMaint ? "Open task" : "Open product"}
                      </Link>
                    )}
                    {!n.is_read && (
                      <form action={markRead.bind(null, n.id)}>
                        <button type="submit" className="font-medium text-brand-deep hover:underline">Mark as read</button>
                      </form>
                    )}
                  </div>
                </div>
                <form action={deleteNotification.bind(null, n.id)}>
                  <button
                    type="submit"
                    aria-label="Delete notification"
                    className="inline-flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-red-50 hover:text-red-700"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </form>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
