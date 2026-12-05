import Link from "next/link";
import { Logo } from "@/components/logo";

/** Year computed when the page is built and cached ("use cache"), not on every visit. */
async function CopyrightYear() {
  "use cache";
  return new Date().getFullYear();
}

export function SiteFooter() {
  return (
    <footer className="border-t border-line bg-surface">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-[2fr_1fr_1fr]">
        <div className="space-y-3">
          <Logo />
          <p className="max-w-sm text-sm text-muted-foreground">
            ProofBox keeps your receipts, warranties and maintenance dates in
            one private place, so proof of purchase is there when you need it.
          </p>
        </div>

        <div>
          <h2 className="text-sm font-semibold">Product</h2>
          <ul className="mt-3 space-y-2 text-sm">
            <li><Link className="hover:text-brand-deep" href="/#features">Features</Link></li>
            <li><Link className="hover:text-brand-deep" href="/#how-it-works">How it works</Link></li>
            <li><Link className="hover:text-brand-deep" href="/#about">About</Link></li>
          </ul>
        </div>

        <div>
          <h2 className="text-sm font-semibold">Account</h2>
          <ul className="mt-3 space-y-2 text-sm">
            <li><Link className="hover:text-brand-deep" href="/login">Log in</Link></li>
            <li><Link className="hover:text-brand-deep" href="/register">Create account</Link></li>
            <li><Link className="hover:text-brand-deep" href="/forgot-password">Forgot password</Link></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-line">
        <p className="mx-auto max-w-6xl px-4 py-5 text-xs text-muted-foreground sm:px-6">
          © <CopyrightYear /> ProofBox. Innovation &amp; Entrepreneurship
          project MVP.
        </p>
      </div>
    </footer>
  );
}
