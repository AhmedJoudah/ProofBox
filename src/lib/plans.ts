/**
 * ProofBox plans (shared by server and browser code; display data only).
 * The plan a user is on, and every limit, is decided by the database
 * (supabase/migrations/0004_plans.sql), never by this file.
 */
export type PlanId = "free" | "plus";

export const FREE_PRODUCT_LIMIT = 10;
export const PLUS_PRICE = "$3.99";

export type Feature = { label: string; free: boolean | string; plus: boolean | string };

/** Side-by-side comparison (pricing and plans pages). */
export const FEATURES: Feature[] = [
  { label: "Registered products", free: "Up to 10", plus: "Unlimited" },
  { label: "Receipt upload and OCR reading", free: true, plus: true },
  { label: "Warranty tracking and end dates", free: true, plus: true },
  { label: "Warranty email reminders", free: "7 days before", plus: "30, 14, 7 and 1 day before + after it ends" },
  { label: "Choose your own reminder days", free: false, plus: true },
  { label: "Maintenance reminders", free: "On the due day", plus: "Days ahead + on the day" },
  { label: "Repeating maintenance schedules", free: false, plus: true },
  { label: "Priority email delivery", free: false, plus: true },
  { label: "Warranty claim report (PDF)", free: "Standard", plus: "Detailed, with service history" },
  { label: "Spending, category and coverage insights", free: false, plus: true },
  { label: "Data export and backup (CSV / JSON)", free: false, plus: true },
  { label: "Household members", free: false, plus: true },
];

export const FREE_HIGHLIGHTS = [
  "Up to 10 products",
  "Receipt upload with OCR",
  "Warranty tracking",
  "Email reminder 7 days before a warranty ends",
  "Maintenance reminders on the due day",
  "Standard warranty claim PDF",
];

export const PLUS_HIGHLIGHTS = [
  "Unlimited products",
  "Everything in Free",
  "Warranty reminders 30, 14, 7 and 1 day before",
  "Choose your own reminder days",
  "Repeating maintenance schedules",
  "Priority email reminders",
  "Detailed claim PDF with service history",
  "Spending, category and coverage insights",
  "Data export and backup",
  "Household members",
];

/** Reminder days a Plus user can pick from (Settings). */
export const WARRANTY_DAY_CHOICES = [60, 30, 14, 7, 3, 1];
export const MAINTENANCE_DAY_CHOICES = [14, 7, 3, 1];
export const PLUS_DEFAULT_WARRANTY_DAYS = [30, 14, 7, 1];
export const PLUS_DEFAULT_MAINTENANCE_DAYS = [7];

/** Database error hints raised by the plan rules (0004_plans.sql). */
export function planErrorMessage(error: { hint?: string | null } | null | undefined): string | null {
  switch (error?.hint) {
    case "PLAN_LIMIT_PRODUCTS":
      return `The Free plan holds up to ${FREE_PRODUCT_LIMIT} products. Upgrade to ProofBox Plus for unlimited products.`;
    case "PLAN_RECURRING":
      return "Repeating schedules are part of ProofBox Plus. Save it as a one-time task, or upgrade.";
    case "PLAN_HOUSEHOLD":
      return "Household members are part of ProofBox Plus.";
    case "DEMO_ONLY":
      return "Online payment is not enabled yet. In this demonstration, Plus can only be activated on demo accounts or by an administrator.";
    default:
      return null;
  }
}
