import Link from "next/link";
import {
  ArrowRight,
  BellRing,
  FileText,
  Lock,
  ScanLine,
  ShieldCheck,
  Wrench,
} from "lucide-react";
import { SiteHeader } from "@/components/marketing/site-header";
import { SiteFooter } from "@/components/marketing/site-footer";
import { DashboardPreview } from "@/components/marketing/dashboard-preview";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const features = [
  {
    icon: ScanLine,
    title: "Receipt scanning",
    text: "Upload a photo or PDF of a receipt. ProofBox reads the text and fills in store, date, price and invoice number for you to check.",
  },
  {
    icon: ShieldCheck,
    title: "Warranty tracking",
    text: "Expiry dates are calculated from the purchase date and warranty length. Every product shows Active, Expiring soon or Expired.",
  },
  {
    icon: Wrench,
    title: "Maintenance reminders",
    text: "Schedule filter changes, servicing or cleaning. Recurring tasks move to their next date when you mark them done.",
  },
  {
    icon: FileText,
    title: "Claim reports",
    text: "Turn a product record into a clean PDF with purchase proof and warranty details, ready to attach to a claim email.",
  },
];

const steps = [
  { n: "1", title: "Add a purchase", text: "Scan the receipt or type the details in." },
  { n: "2", title: "Check the details", text: "Review what was read, fix anything, and save." },
  { n: "3", title: "Get reminded", text: "Hear from ProofBox before a warranty ends or service is due." },
];

const ctaPrimary = cn(
  buttonVariants(),
  "h-11 px-5 text-[15px] font-semibold hover:bg-brand-deep"
);
const ctaSecondary = cn(
  buttonVariants({ variant: "outline" }),
  "h-11 px-5 text-[15px] font-semibold text-navy"
);

export default function Home() {
  return (
    <>
      <SiteHeader />
      <main className="flex-1">
        {/* Hero */}
        <section className="relative overflow-hidden">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[520px] bg-[radial-gradient(60%_60%_at_70%_0%,#DFF5FC_0%,rgba(255,255,255,0)_70%)]"
          />
          <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 pb-20 pt-14 sm:px-6 md:pt-20 lg:grid-cols-[1fr_1.1fr]">
            <div>
              <p className="inline-flex items-center gap-2 rounded-full border border-line bg-white px-3 py-1 text-xs font-medium text-brand-deep">
                <Lock className="size-3.5" /> Private by default
              </p>
              <h1 className="mt-5 text-4xl font-semibold leading-[1.1] tracking-tight sm:text-5xl">
                Every receipt and warranty, safe in one box.
              </h1>
              <p className="mt-5 max-w-xl text-lg text-ink/80">
                ProofBox stores your proof of purchase, watches warranty end
                dates and reminds you about maintenance, so a broken device
                never turns into a lost claim.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link href="/register" className={ctaPrimary}>
                  Get started free <ArrowRight className="size-4" />
                </Link>
                <Link href="/#features" className={ctaSecondary}>
                  See features
                </Link>
              </div>
              <p className="mt-4 text-sm text-muted-foreground">
                Phones, laptops, home appliances, car parts and more.
              </p>
            </div>
            <DashboardPreview />
          </div>
        </section>

        {/* Features */}
        <section id="features" className="scroll-mt-20 border-t border-line bg-surface py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="max-w-2xl">
              <p className="text-sm font-semibold text-brand-deep">Features</p>
              <h2 className="mt-2 text-3xl font-semibold tracking-tight">
                From checkout to warranty claim
              </h2>
              <p className="mt-3 text-ink/80">
                Four tools that cover the whole life of a purchase.
              </p>
            </div>
            <div className="mt-10 grid gap-4 sm:grid-cols-2">
              {features.map((f) => (
                <div key={f.title} className="rounded-2xl border border-line bg-white p-6">
                  <span className="inline-flex size-10 items-center justify-center rounded-xl bg-brand-light text-brand-deep">
                    <f.icon className="size-5" />
                  </span>
                  <h3 className="mt-4 text-lg font-semibold">{f.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-ink/80">{f.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* How it works */}
        <section id="how-it-works" className="scroll-mt-20 py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <h2 className="text-3xl font-semibold tracking-tight">How it works</h2>
            <ol className="mt-10 grid gap-6 md:grid-cols-3">
              {steps.map((s) => (
                <li key={s.n} className="relative rounded-2xl border border-line p-6">
                  <span className="inline-flex size-8 items-center justify-center rounded-full bg-brand text-sm font-semibold text-white">
                    {s.n}
                  </span>
                  <h3 className="mt-4 font-semibold">{s.title}</h3>
                  <p className="mt-1 text-sm text-ink/80">{s.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* About */}
        <section id="about" className="scroll-mt-20 border-t border-line py-20">
          <div className="mx-auto grid max-w-6xl gap-10 px-4 sm:px-6 md:grid-cols-2">
            <div>
              <p className="text-sm font-semibold text-brand-deep">About</p>
              <h2 className="mt-2 text-3xl font-semibold tracking-tight">
                Why we built ProofBox
              </h2>
            </div>
            <div className="space-y-4 text-ink/80">
              <p>
                Receipts fade, get lost in drawers or sit in a crowded inbox.
                When something breaks, finding the proof and the warranty end
                date takes longer than the repair.
              </p>
              <p>
                ProofBox is a university Innovation &amp; Entrepreneurship
                project. It keeps the paperwork of your purchases organised and
                tells you before deadlines pass.
              </p>
              <p className="flex items-start gap-2 rounded-xl bg-brand-light p-4 text-sm text-navy">
                <BellRing className="mt-0.5 size-4 shrink-0" />
                Your documents are private: only you can see your products,
                receipts and reports.
              </p>
            </div>
          </div>
        </section>

        {/* CTA */}
        <section className="pb-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="flex flex-col items-start justify-between gap-6 rounded-3xl bg-navy px-8 py-10 md:flex-row md:items-center">
              <div>
                <h2 className="text-2xl font-semibold text-white">
                  Start your box today
                </h2>
                <p className="mt-1 text-white/80">
                  Create an account and add your first purchase in a minute.
                </p>
              </div>
              <Link
                href="/register"
                className="inline-flex h-11 items-center gap-2 rounded-lg bg-white px-5 text-[15px] font-semibold text-navy transition-colors hover:bg-brand-light"
              >
                Create free account <ArrowRight className="size-4" />
              </Link>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
