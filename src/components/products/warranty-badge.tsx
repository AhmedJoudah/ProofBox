import { STATUS_LABEL, type WarrantyStatus } from "@/lib/warranty";
import { cn } from "@/lib/utils";

const TONE: Record<WarrantyStatus, string> = {
  active: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  expiring: "bg-amber-50 text-amber-800 ring-amber-200",
  expired: "bg-red-50 text-red-800 ring-red-200",
  none: "bg-surface text-muted-foreground ring-line",
};

export function WarrantyBadge({ status, className }: { status: WarrantyStatus; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset",
        TONE[status],
        className
      )}
    >
      {STATUS_LABEL[status]}
    </span>
  );
}
