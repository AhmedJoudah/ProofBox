"use server";

import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import { isUUID } from "@/lib/parse";

// RLS limits every statement below to the user's own notifications.

export async function markRead(id: string) {
  await getCurrentUser();
  if (!isUUID(id)) return;
  const supabase = await createClient();
  await supabase.from("notifications").update({ is_read: true }).eq("id", id);
  refresh();
}

export async function markAllRead() {
  await getCurrentUser();
  const supabase = await createClient();
  await supabase.from("notifications").update({ is_read: true }).eq("is_read", false);
  refresh();
}

export async function deleteNotification(id: string) {
  await getCurrentUser();
  if (!isUUID(id)) return;
  const supabase = await createClient();
  await supabase.from("notifications").delete().eq("id", id);
  refresh();
}
