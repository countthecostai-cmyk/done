import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Phone push alerts for the Done and Doer iPhone apps, sent through Expo's
 * push service (https://docs.expo.dev/push-notifications/sending-notifications/).
 * Device tokens live in `push_tokens` (0014_push_tokens.sql). Best-effort:
 * a missing table, no tokens, or an Expo error never fails the caller.
 */
const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";

export async function sendPush(
  service: SupabaseClient,
  userId: string,
  title: string,
  body: string | undefined,
  data: Record<string, unknown>
) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: rows, error } = await (service as any)
    .from("push_tokens")
    .select("token")
    .eq("user_id", userId);
  if (error || !rows || rows.length === 0) return;

  const tokens = (rows as { token: string }[]).map((r) => r.token);
  const messages = tokens.map((to) => ({
    to,
    title,
    body: body ?? undefined,
    data,
    sound: "default",
    priority: "high",
  }));

  try {
    const res = await fetch(EXPO_PUSH_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(messages),
    });
    const json = (await res.json().catch(() => null)) as
      | { data?: { status: string; details?: { error?: string } }[] }
      | null;
    // Drop tokens Expo says are dead so we stop sending to them.
    const dead = (json?.data ?? [])
      .map((ticket, i) => (ticket?.details?.error === "DeviceNotRegistered" ? tokens[i] : null))
      .filter((t): t is string => !!t);
    if (dead.length > 0) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (service as any).from("push_tokens").delete().in("token", dead);
    }
  } catch (e) {
    console.error("sendPush() failed:", e);
  }
}
