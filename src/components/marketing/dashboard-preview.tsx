import {
  Bell,
  Box,
  CalendarClock,
  ShieldAlert,
  ShieldCheck,
  Wrench,
} from "lucide-react";

/**
 * Marketing illustration of the dashboard. It is a static picture built
 * from HTML, not live data, and is labelled as such for screen readers.
 */
export function DashboardPreview() {
  const stats = [
    { label: "Products", value: "24", icon: Box, tone: "text-brand-deep bg-brand-light" },
    { label: "Active warranties", value: "18", icon: ShieldCheck, tone: "text-emerald-700 bg-emerald-50" },
    { label: "Expiring soon", value: "3", icon: ShieldAlert, tone: "text-amber-700 bg-amber-50" },
    { label: "Maintenance due", value: "2", icon: Wrench, tone: "text-navy bg-surface" },
  ];
  const rows = [
    { name: "Laptop · 15\" notebook", store: "TechStore", status: "Active", until: "Mar 2028", tone: "bg-emerald-50 text-emerald-700" },
    { name: "Air conditioner", store: "HomeCenter", status: "Expiring soon", until: "Jan 2027", tone: "bg-amber-50 text-amber-700" },
    { name: "Smartphone", store: "MobileShop", status: "Active", until: "Sep 2027", tone: "bg-emerald-50 text-emerald-700" },
  ];

  return (
    <figure
      role="img"
      aria-label="Illustration of the ProofBox dashboard with example values"
      className="relative rounded-2xl border border-line bg-white p-3 shadow-[0_24px_60px_-20px_rgba(7,59,87,0.25)] sm:p-4"
    >
      {/* window bar */}
      <div className="mb-3 flex items-center gap-1.5 px-1">
        <span className="size-2.5 rounded-full bg-line" />
        <span className="size-2.5 rounded-full bg-line" />
        <span className="size-2.5 rounded-full bg-line" />
        <span className="ml-3 h-5 flex-1 rounded-md bg-surface" />
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="rounded-xl border border-line p-3">
            <span className={`inline-flex size-7 items-center justify-center rounded-lg ${s.tone}`}>
              <s.icon className="size-4" />
            </span>
            <p className="mt-2 text-xl font-semibold text-navy">{s.value}</p>
            <p className="text-[11px] text-muted-foreground">{s.label}</p>
          </div>
        ))}
      </div>

      <div className="mt-2 grid gap-2 sm:grid-cols-[1.6fr_1fr]">
        <div className="rounded-xl border border-line p-3">
          <p className="mb-2 text-xs font-semibold text-navy">Recent purchases</p>
          <ul className="divide-y divide-line">
            {rows.map((r) => (
              <li key={r.name} className="flex items-center justify-between gap-2 py-2">
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium">{r.name}</p>
                  <p className="text-[11px] text-muted-foreground">{r.store} · until {r.until}</p>
                </div>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium ${r.tone}`}>
                  {r.status}
                </span>
              </li>
            ))}
          </ul>
        </div>
        <div className="space-y-2">
          <div className="rounded-xl bg-brand-light p-3">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-navy">
              <Bell className="size-3.5" /> Reminder
            </p>
            <p className="mt-1 text-[11px] text-ink/80">
              Air conditioner warranty ends in 30 days.
            </p>
          </div>
          <div className="rounded-xl border border-line p-3">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-navy">
              <CalendarClock className="size-3.5" /> Next maintenance
            </p>
            <p className="mt-1 text-[11px] text-ink/80">Replace AC filter · in 7 days</p>
          </div>
        </div>
      </div>
      <figcaption className="sr-only">Example values for illustration only.</figcaption>
    </figure>
  );
}
