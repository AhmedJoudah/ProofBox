import { test } from "node:test";
import assert from "node:assert/strict";
import { addInterval, nextDueDate, recurrenceText, taskState } from "../src/lib/maintenance.ts";

test("addInterval handles days, weeks, months and month ends", () => {
  assert.equal(addInterval("2026-12-30", 3, "day"), "2027-01-02");
  assert.equal(addInterval("2026-12-01", 2, "week"), "2026-12-15");
  assert.equal(addInterval("2026-01-31", 1, "month"), "2026-02-28");
  assert.equal(addInterval("2028-02-29", 1, "year"), "2029-02-28");
});

test("nextDueDate keeps the rhythm and skips past dates", () => {
  assert.equal(nextDueDate("2026-12-01", 1, "month", "2026-11-28"), "2027-01-01"); // done early
  assert.equal(nextDueDate("2026-09-01", 1, "month", "2026-12-05"), "2027-01-01"); // done 3 months late
  assert.equal(nextDueDate("2026-12-05", 1, "week", "2026-12-05"), "2026-12-12");
});

test("taskState boundaries", () => {
  const today = "2026-12-05";
  assert.equal(taskState("2026-12-04", "scheduled", today), "overdue");
  assert.equal(taskState("2026-12-05", "scheduled", today), "due_today");
  assert.equal(taskState("2026-12-12", "scheduled", today), "due_soon");
  assert.equal(taskState("2026-12-13", "scheduled", today), "upcoming");
  assert.equal(taskState("2026-12-01", "completed", today), "completed");
});

test("recurrenceText", () => {
  assert.equal(recurrenceText(null, null), "One-time");
  assert.equal(recurrenceText(1, "month"), "Every month");
  assert.equal(recurrenceText(6, "month"), "Every 6 months");
});
