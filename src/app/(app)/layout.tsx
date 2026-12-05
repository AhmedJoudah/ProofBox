import { Suspense } from "react";
import { Loader2, LogOut } from "lucide-react";
import { Logo } from "@/components/logo";
import { AppNav } from "@/components/app-nav";
import { getCurrentUser } from "@/lib/auth/current-user";
import { logout } from "@/app/(auth)/actions";

/**
 * Frame of the logged-in area (dashboard, products, receipts). Anything that
 * reads the session sits inside <Suspense> (Next.js 16 Cache Components rule):
 * the frame shows instantly, user-specific parts stream in.
 */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-1 flex-col bg-surface">
      <header className="sticky top-0 z-30 border-b border-line bg-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-6">
            <Logo href="/dashboard" />
            <div className="hidden md:block">
              <AppNav />
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Suspense fallback={null}>
              <UserEmail />
            </Suspense>
            <form action={logout}>
              <button
                type="submit"
                className="inline-flex h-9 items-center gap-2 rounded-lg border border-line bg-white px-3 text-sm font-medium text-navy transition-colors hover:bg-surface"
              >
                <LogOut className="size-4" /> <span className="hidden sm:inline">Log out</span>
              </button>
            </form>
          </div>
        </div>
        <div className="border-t border-line px-4 py-2 md:hidden">
          <AppNav />
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
        <Suspense
          fallback={
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" /> Loading…
            </div>
          }
        >
          <RequireUser>{children}</RequireUser>
        </Suspense>
      </main>
    </div>
  );
}

/** Second check behind proxy.ts: never render private pages without a verified user. */
async function RequireUser({ children }: { children: React.ReactNode }) {
  await getCurrentUser();
  return children;
}

async function UserEmail() {
  const user = await getCurrentUser();
  return (
    <span className="hidden max-w-[220px] truncate text-sm text-muted-foreground lg:inline">
      {user.email}
    </span>
  );
}
