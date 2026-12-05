import Link from "next/link";
import { cn } from "@/lib/utils";

/**
 * ProofBox mark: an open box with a shield-and-check on its front.
 * Box = stored purchases, shield = warranty protection.
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      aria-hidden="true"
      className={cn("size-8 shrink-0", className)}
    >
      <rect width="32" height="32" rx="8" fill="#009DD1" />
      {/* box lid flaps */}
      <path d="M7 11.5 16 7l9 4.5-9 4.5z" fill="#DFF5FC" />
      {/* box body */}
      <path d="M7 11.5v9.5l9 4.5v-9.5z" fill="#ffffff" />
      <path d="M25 11.5v9.5l-9 4.5v-9.5z" fill="#66C7E8" />
      {/* check mark on the front */}
      <path
        d="m9.6 18.4 2.1 2 3-4"
        fill="none"
        stroke="#073B57"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Logo({
  className,
  href = "/",
}: {
  className?: string;
  href?: string;
}) {
  return (
    <Link
      href={href}
      className={cn("inline-flex items-center gap-2 rounded-md", className)}
      aria-label="ProofBox home"
    >
      <LogoMark />
      <span className="text-lg font-semibold tracking-tight text-navy">
        Proof<span className="text-brand">Box</span>
      </span>
    </Link>
  );
}
