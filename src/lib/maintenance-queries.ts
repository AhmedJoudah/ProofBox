import "server-only";
import { createClient } from "@/lib/supabase/server";
import { taskState, type TaskState } from "@/lib/maintenance";
import { todayISO } from "@/lib/warranty";

export type Task = {
  id: string;
  product_id: string;
  task_name: string;
  description: string | null;
  due_date: string;
  recurrence_value: number | null;
  recurrence_unit: string | null;
  status: string;
  reminders_enabled: boolean;
  last_completed_at: string | null;
  created_at: string;
  product_name: string;
  state: TaskState;
};

export type Completion = { id: string; completed_at: string; due_date: string; notes: string | null };

const COLUMNS =
  "id, product_id, task_name, description, due_date, recurrence_value, recurrence_unit, status, " +
  "reminders_enabled, last_completed_at, created_at, products(product_name)";

type Row = Omit<Task, "product_name" | "state"> & {
  products: { product_name: string } | { product_name: string }[] | null;
};

function toTask(row: Row, today: string): Task {
  const p = Array.isArray(row.products) ? row.products[0] : row.products;
  const { products: _omit, ...rest } = row;
  void _omit;
  return { ...rest, product_name: p?.product_name ?? "Product", state: taskState(rest.due_date, rest.status, today) };
}

/** The user's maintenance tasks (all, or for one product), soonest first. */
export async function listTasks(productId?: string): Promise<Task[]> {
  const supabase = await createClient();
  let q = supabase.from("maintenance_tasks").select(COLUMNS).order("due_date", { ascending: true }).limit(1000);
  if (productId) q = q.eq("product_id", productId);
  const { data, error } = await q;
  if (error) throw new Error("Could not load maintenance tasks.");
  const today = todayISO();
  return (data as unknown as Row[]).map((r) => toTask(r, today));
}

export async function getTask(id: string): Promise<Task | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("maintenance_tasks").select(COLUMNS).eq("id", id).maybeSingle();
  return data ? toTask(data as unknown as Row, todayISO()) : null;
}

export async function listCompletions(taskId: string): Promise<Completion[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("maintenance_completions")
    .select("id, completed_at, due_date, notes")
    .eq("task_id", taskId)
    .order("completed_at", { ascending: false })
    .limit(200);
  return data ?? [];
}

/** Products for the "which product?" select. */
export async function listProductOptions(): Promise<{ value: string; label: string }[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("products")
    .select("id, product_name, brand")
    .order("product_name", { ascending: true })
    .limit(1000);
  return (data ?? []).map((p) => ({ value: p.id, label: p.brand ? `${p.product_name} (${p.brand})` : p.product_name }));
}
