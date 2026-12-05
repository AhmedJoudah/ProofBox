/**
 * Maintenance schedule rules (pure functions, unit-tested in tests/maintenance.test.ts).
 *   Overdue    due date is before today
 *   Due today  due date is today
 *   Due soon   1–7 days left
 *   Upcoming   more than 7 days left
 * Completed / cancelled tasks keep their own status.
 */
import { addMonthsISO, daysBetween } from "./warranty.ts";

export const DUE_SOON_DAYS = 7;

export const RECURRENCE_UNITS = [
  { value: "day", label: "days" },
  { value: "week", label: "weeks" },
  { value: "month", label: "months" },
  { value: "year", label: "years" },
] as const;

export type RecurrenceUnit = (typeof RECURRENCE_UNITS)[number]["value"];

export function isRecurrenceUnit(v: string): v is RecurrenceUnit {
  return RECURRENCE_UNITS.some((u) => u.value === v);
}

export type TaskState = "overdue" | "due_today" | "due_soon" | "upcoming" | "completed" | "cancelled";

export const TASK_STATE_LABEL: Record<TaskState, string> = {
  overdue: "Overdue",
  due_today: "Due today",
  due_soon: "Due soon",
  upcoming: "Upcoming",
  completed: "Completed",
  cancelled: "Cancelled",
};

export function taskState(dueISO: string, status: string, today: string): TaskState {
  if (status === "completed") return "completed";
  if (status === "cancelled") return "cancelled";
  const left = daysBetween(today, dueISO);
  if (left < 0) return "overdue";
  if (left === 0) return "due_today";
  if (left <= DUE_SOON_DAYS) return "due_soon";
  return "upcoming";
}

/** Adds `value` days / weeks / months / years to a YYYY-MM-DD date. */
export function addInterval(iso: string, value: number, unit: RecurrenceUnit): string {
  if (unit === "month") return addMonthsISO(iso, value);
  if (unit === "year") return addMonthsISO(iso, value * 12);
  const days = unit === "week" ? value * 7 : value;
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * Next due date after a recurring task is done: step forward from the old due
 * date (keeps the rhythm, e.g. "every 1st of the month") until it is after today,
 * so a task done late does not come back as already overdue.
 */
export function nextDueDate(dueISO: string, value: number, unit: RecurrenceUnit, today: string): string {
  let next = addInterval(dueISO, value, unit);
  for (let i = 0; next <= today && i < 10_000; i++) next = addInterval(next, value, unit);
  return next;
}

export function recurrenceText(value: number | null, unit: string | null): string {
  if (!value || !unit) return "One-time";
  const label = RECURRENCE_UNITS.find((u) => u.value === unit)?.label ?? unit;
  return value === 1 ? `Every ${label.slice(0, -1)}` : `Every ${value} ${label}`;
}
