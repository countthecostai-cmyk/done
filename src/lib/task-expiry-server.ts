import { createServiceClient } from "@/lib/supabase/service";

/**
 * Runs the database expiry sweep on demand (expire_stale_tasks, 0015). The
 * scheduled pg_cron job is the primary trigger; this covers the gap between
 * runs so a Requester who opens an overdue task sees "No Doer found" and
 * their options right away instead of a stale "Finding a Doer".
 *
 * Server-only. The sweep is idempotent and only ever touches unclaimed
 * tasks already past expires_at, so calling it extra times is harmless.
 * Best-effort: a failure here never breaks the page that called it.
 */
export async function runExpirySweep(): Promise<number> {
  try {
    const service = createServiceClient();
    const { data, error } = await service.rpc("expire_stale_tasks");
    if (error) {
      console.error("expire_stale_tasks failed:", error.message);
      return 0;
    }
    return typeof data === "number" ? data : 0;
  } catch (e) {
    console.error("expire_stale_tasks unavailable:", e);
    return 0;
  }
}
