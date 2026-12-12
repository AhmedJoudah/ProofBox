import "server-only";
import { createClient } from "@/lib/supabase/server";

export type Notification = {
  id: string;
  product_id: string | null;
  maintenance_task_id: string | null;
  notification_type: string;
  title: string;
  message: string;
  related_date: string | null;
  is_read: boolean;
  created_at: string;
  email_status: string;
};

export type NotificationFilter = { category?: "warranty" | "maintenance"; unreadOnly?: boolean };

export async function listNotifications(f: NotificationFilter = {}): Promise<Notification[]> {
  const supabase = await createClient();
  let q = supabase
    .from("notifications")
    .select("id, product_id, maintenance_task_id, notification_type, title, message, related_date, is_read, created_at, email_status")
    .order("created_at", { ascending: false })
    .limit(300);
  if (f.category) q = q.like("notification_type", `${f.category}_%`);
  if (f.unreadOnly) q = q.eq("is_read", false);
  const { data, error } = await q;
  if (error) throw new Error("Could not load notifications.");
  return data ?? [];
}

export async function unreadCount(): Promise<number> {
  const supabase = await createClient();
  const { count } = await supabase
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("is_read", false);
  return count ?? 0;
}
