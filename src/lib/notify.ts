import { createServiceClient } from "@/lib/supabase/service";
import { sendPush } from "@/lib/push";

/**
 * One fan-out function for all notifications: an in-app row (bell + the
 * phone apps' Alerts tab) and a phone push alert to any iPhone the user
 * has signed in on. SMS/email can be added per-type later without touching
 * any call site.
 */
export async function notify(
  userId: string,
  type: string,
  title: string,
  body?: string,
  data: Record<string, unknown> = {}
) {
  const supabase = createServiceClient();
  const { error } = await supabase.from("notifications").insert({
    user_id: userId,
    type,
    title,
    body: body ?? null,
    data,
  });
  if (error) {
    // Notifications are best-effort — never fail the caller's transaction
    // over a notification write.
    console.error("notify() failed:", error.message);
  }
  await sendPush(supabase, userId, title, body, { type, ...data });
}
