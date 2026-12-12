import Link from "next/link";
import { Menu } from "lucide-react";
import { Logo } from "@/components/logo";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const links = [
  { href: "/", label: "Home" },
  { href: "/#features", label: "Features" },
  { href: "/pricing", label: "Pricing" },
  { href: "/#about", label: "About" },
];

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-white/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Logo />

        <nav aria-label="Main" className="hidden items-center gap-8 md:flex">
          {links.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className="text-sm font-medium text-ink/80 transition-colors hover:text-brand-deep"
            >
              {l.label}
            </Link>
          ))}
        </nav>

        <div className="hidden items-center gap-2 md:flex">
          <Link
            href="/login"
            className={cn(buttonVariants({ variant: "ghost" }), "h-9 px-3 text-sm")}
          >
            Log in
          </Link>
          <Link
            href="/register"
            className={cn(buttonVariants(), "h-9 px-4 text-sm font-semibold hover:bg-brand-deep")}
          >
            Get started
          </Link>
        </div>

        {/* Mobile menu: <details> opens and closes without JavaScript */}
        <details className="group relative md:hidden">
          <summary
            className="flex size-10 cursor-pointer list-none items-center justify-center rounded-lg text-navy hover:bg-surface [&::-webkit-details-marker]:hidden"
            aria-label="Open menu"
          >
            <Menu className="size-5" />
          </summary>
          <div className="absolute right-0 mt-2 w-56 rounded-xl border border-line bg-white p-2 shadow-lg">
            {links.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                className="block rounded-lg px-3 py-2 text-sm font-medium hover:bg-surface"
              >
                {l.label}
              </Link>
            ))}
            <div className="my-2 border-t border-line" />
            <Link
              href="/login"
              className="block rounded-lg px-3 py-2 text-sm font-medium hover:bg-surface"
            >
              Log in
            </Link>
            <Link
              href="/register"
              className="mt-1 block rounded-lg bg-brand px-3 py-2 text-center text-sm font-semibold text-white hover:bg-brand-deep"
            >
              Get started
            </Link>
          </div>
        </details>
      </div>
    </header>
  );
}
