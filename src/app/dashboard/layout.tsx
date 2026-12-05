import { Suspense } from "react";
import { Loader2, LogOut } from "lucide-react";
import { Logo } from "@/components/logo";
import { getCurrentUser } from "@/lib/auth/current-user";
import { logout } from "@/app/(auth)/actions";

/**
 * Frame of the logged-in area. Anything that reads the session sits inside
 * <Suspense> (Next.js 16 Cache Components rule): the frame shows instantly,
 * user-specific parts stream in.
 */
export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-1 flex-col bg-surface">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Logo href="/dashboard" />
          <div className="flex items-center gap-3">
            <Suspense fallback={null}>
              <UserEmail />
            </Suspense>
            <form action={logout}>
              <button
                type="submit"
                className="inline-flex h-9 items-center gap-2 rounded-lg border border-line bg-white px-3 text-sm font-medium text-navy transition-colors hover:bg-surface"
              >
                <LogOut className="size-4" /> Log out
              </button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
        <Suspense
          fallback={
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" /> Loading your dashboard…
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
    <span className="hidden max-w-[220px] truncate text-sm text-muted-foreground sm:inline">
      {user.email}
    </span>
  );
}
