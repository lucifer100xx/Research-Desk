"use server";

import { revalidatePath } from "next/cache";
import { authed } from "@/server/action";

export async function markAllNotificationsRead() {
  const { supabase } = await authed();
  await supabase.from("notifications").update({ read_at: new Date().toISOString() }).is("read_at", null);
  revalidatePath("/notifications");
}
