"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import { isUUID, parseISODate } from "@/lib/parse";
import { isRecurrenceUnit, nextDueDate, type RecurrenceUnit } from "@/lib/maintenance";
import { todayISO } from "@/lib/warranty";
import { planErrorMessage } from "@/lib/plans";

const TASK_FIELDS = [
  "product_id", "task_name", "description", "due_date", "repeats", "recurrence_value", "recurrence_unit",
  "reminders_enabled",
] as const;
export type TaskValues = Partial<Record<(typeof TASK_FIELDS)[number], string>>;
export type TaskFormState = { error?: string; upgrade?: boolean; values?: TaskValues };
export type CompleteState = { error?: string };

const GENERIC = "Could not save the task. Please try again.";

function readValues(form: FormData): TaskValues {
  const v: TaskValues = {};
  for (const k of TASK_FIELDS) {
    const x = form.get(k);
    v[k] = typeof x === "string" ? x.trim() : "";
  }
  return v;
}

type TaskRow = {
  product_id: string;
  task_name: string;
  description: string | null;
  due_date: string;
  recurrence_value: number | null;
  recurrence_unit: RecurrenceUnit | null;
  reminders_enabled: boolean;
};

function parseTask(v: TaskValues): { ok: true; row: TaskRow } | { ok: false; error: string } {
  if (!v.product_id || !isUUID(v.product_id)) return { ok: false, error: "Choose the product this task is for." };
  if (!v.task_name) return { ok: false, error: "Enter what needs to be done, e.g. \"Replace water filter\"." };
  if (v.task_name.length > 200) return { ok: false, error: "Task name is too long (max 200 characters)." };
  if ((v.description?.length ?? 0) > 2000) return { ok: false, error: "Notes are too long (max 2000 characters)." };
  const due = v.due_date ? parseISODate(v.due_date) : null;
  if (!due) return { ok: false, error: "Enter a valid due date." };

  let value: number | null = null;
  let unit: RecurrenceUnit | null = null;
  if (v.repeats === "on") {
    value = Number(v.recurrence_value);
    if (!Number.isInteger(value) || value < 1 || value > 120)
      return { ok: false, error: "Repeat interval must be a whole number from 1 to 120." };
    if (!v.recurrence_unit || !isRecurrenceUnit(v.recurrence_unit))
      return { ok: false, error: "Choose days, weeks, months or years for the repeat interval." };
    unit = v.recurrence_unit;
  }

  return {
    ok: true,
    row: {
      product_id: v.product_id,
      task_name: v.task_name,
      description: v.description || null,
      due_date: due,
      recurrence_value: value,
      recurrence_unit: unit,
      reminders_enabled: v.reminders_enabled === "on",
    },
  };
}

export async function createTask(_prev: TaskFormState, form: FormData): Promise<TaskFormState> {
  const user = await getCurrentUser();
  const values = readValues(form);
  const parsed = parseTask(values);
  if (!parsed.ok) return { error: parsed.error, values };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("maintenance_tasks")
    .insert({ ...parsed.row, user_id: user.id })
    .select("id")
    .single();
  if (error || !data) {
    const plan = planErrorMessage(error);
    if (plan) return { error: plan, upgrade: true, values };
    console.error("[maintenance] insert", error?.code, error?.message);
    return { error: error?.code === "42501" ? "Product not found." : GENERIC, values };
  }
  redirect(`/maintenance/${data.id}?notice=created`);
}

export async function updateTask(taskId: string, _prev: TaskFormState, form: FormData): Promise<TaskFormState> {
  await getCurrentUser();
  if (!isUUID(taskId)) return { error: "Task not found." };
  const values = readValues(form);
  const parsed = parseTask(values);
  if (!parsed.ok) return { error: parsed.error, values };

  const supabase = await createClient();
  const { data: old } = await supabase.from("maintenance_tasks").select("due_date").eq("id", taskId).maybeSingle();
  if (!old) return { error: "Task not found.", values };
  // a closed task given a new due date goes back on the schedule
  const reopen = old.due_date !== parsed.row.due_date ? { status: "scheduled" } : {};
  const { data, error } = await supabase
    .from("maintenance_tasks")
    .update({ ...parsed.row, ...reopen })
    .eq("id", taskId)
    .select("id")
    .maybeSingle();
  if (error || !data) {
    const plan = planErrorMessage(error);
    if (plan) return { error: plan, upgrade: true, values };
    console.error("[maintenance] update", error?.code, error?.message);
    return { error: GENERIC, values };
  }
  redirect(`/maintenance/${taskId}?notice=updated`);
}

export async function completeTask(taskId: string, _prev: CompleteState, form: FormData): Promise<CompleteState> {
  const user = await getCurrentUser();
  if (!isUUID(taskId)) return { error: "Task not found." };
  const note = String(form.get("notes") ?? "").trim();
  if (note.length > 2000) return { error: "The note is too long (max 2000 characters)." };

  const supabase = await createClient();
  const { data: task } = await supabase
    .from("maintenance_tasks")
    .select("id, due_date, recurrence_value, recurrence_unit, status")
    .eq("id", taskId)
    .maybeSingle();
  if (!task) return { error: "Task not found." };
  if (task.status !== "scheduled") return { error: "This task is not scheduled." };

  const { error: cErr } = await supabase
    .from("maintenance_completions")
    .insert({ task_id: taskId, user_id: user.id, due_date: task.due_date, notes: note || null });
  if (cErr) {
    console.error("[maintenance] completion", cErr.code, cErr.message);
    return { error: "Could not save. Please try again." };
  }

  const now = new Date().toISOString();
  const recurring = task.recurrence_value && task.recurrence_unit && isRecurrenceUnit(task.recurrence_unit);
  const patch = recurring
    ? { due_date: nextDueDate(task.due_date, task.recurrence_value, task.recurrence_unit as RecurrenceUnit, todayISO()), last_completed_at: now }
    : { status: "completed", last_completed_at: now };
  const { error } = await supabase.from("maintenance_tasks").update(patch).eq("id", taskId);
  if (error) {
    console.error("[maintenance] complete", error.code, error.message);
    return { error: "Saved in history, but the next date could not be set. Please edit the task." };
  }
  // reminders about the finished date are no longer needed
  await supabase.from("notifications").update({ is_read: true }).eq("maintenance_task_id", taskId).eq("is_read", false);

  redirect(`/maintenance/${taskId}?notice=${recurring ? "completed-next" : "completed"}`);
}

export async function deleteTask(taskId: string) {
  await getCurrentUser();
  if (!isUUID(taskId)) redirect("/maintenance");
  const supabase = await createClient();
  const { error } = await supabase.from("maintenance_tasks").delete().eq("id", taskId);
  if (error) {
    console.error("[maintenance] delete", error.code, error.message);
    redirect(`/maintenance/${taskId}?notice=delete-failed`);
  }
  redirect("/maintenance?notice=deleted");
}
