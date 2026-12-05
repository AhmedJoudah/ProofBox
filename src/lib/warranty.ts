/**
 * Warranty status rules (one place, used by list, detail and dashboard).
 *   Expired        expiration date is before today
 *   Expiring soon  0–30 days left
 *   Active         more than 30 days left
 *   Not specified  no expiration date known
 */

export const EXPIRING_SOON_DAYS = 30;
/** Dates are judged in this time zone (target users are in Turkey). */
export const APP_TIME_ZONE = "Europe/Istanbul";

export type WarrantyStatus = "active" | "expiring" | "expired" | "none";

export const STATUS_LABEL: Record<WarrantyStatus, string> = {
  active: "Active",
  expiring: "Expiring soon",
  expired: "Expired",
  none: "Not specified",
};

/** Sort order used when sorting by warranty status (most urgent first). */
export const STATUS_ORDER: Record<WarrantyStatus, number> = {
  expiring: 0,
  active: 1,
  expired: 2,
  none: 3,
};

/** Today's date as YYYY-MM-DD in the app time zone. */
export function todayISO(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: APP_TIME_ZONE }).format(new Date());
}

/** Whole days from `fromISO` to `toISO` (both YYYY-MM-DD). */
export function daysBetween(fromISO: string, toISO: string): number {
  const ms = Date.parse(toISO + "T00:00:00Z") - Date.parse(fromISO + "T00:00:00Z");
  return Math.round(ms / 86_400_000);
}

export function warrantyStatus(expirationISO: string | null | undefined, today = todayISO()): WarrantyStatus {
  if (!expirationISO) return "none";
  const left = daysBetween(today, expirationISO);
  if (left < 0) return "expired";
  if (left <= EXPIRING_SOON_DAYS) return "expiring";
  return "active";
}

/** Adds whole months to a YYYY-MM-DD date (same rule as the database trigger). */
export function addMonthsISO(startISO: string, months: number): string {
  const [y, m, d] = startISO.split("-").map(Number);
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(d, lastDay));
  return target.toISOString().slice(0, 10);
}
