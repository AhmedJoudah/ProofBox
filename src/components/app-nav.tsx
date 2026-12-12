"use client";

import { Suspense } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, Box, FileText, LayoutDashboard, ShieldCheck, Wrench } from "lucide-react";
import { cn } from "@/lib/utils";

const items = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/products", label: "Products", icon: Box },
  { href: "/receipts", label: "Receipts", icon: FileText },
  { href: "/warranties", label: "Warranties", icon: ShieldCheck },
  { href: "/maintenance", label: "Maintenance", icon: Wrench },
  { href: "/insights", label: "Insights", icon: BarChart3 },
];

function NavLinks({ path }: { path: string }) {
  return (
    <nav aria-label="App" className="flex gap-1 overflow-x-auto">
      {items.map((item) => {
        const active = path === item.href || path.startsWith(item.href + "/");
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "inline-flex h-9 shrink-0 items-center gap-2 rounded-lg px-3 text-sm font-medium transition-colors",
              active ? "bg-brand-light text-brand-deep" : "text-ink/75 hover:bg-surface hover:text-navy"
            )}
          >
            <item.icon className="size-4" />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

function ActiveNavLinks() {
  return <NavLinks path={usePathname()} />;
}

/**
 * Main navigation of the logged-in area; highlights the current section.
 * The URL is only known at request time, so the highlight streams in
 * (Suspense); the links themselves show immediately.
 */
export function AppNav() {
  return (
    <Suspense fallback={<NavLinks path="" />}>
      <ActiveNavLinks />
    </Suspense>
  );
}
