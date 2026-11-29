/**
 * Display-side helpers for open-task expiry. The AUTHORITATIVE rule lives in
 * the database (task_expiry_interval, tasks_set_expiry_trg and
 * expire_stale_tasks in supabase/migrations/0015_task_expiry.sql): a task
 * that sits in "matching" with no Doer for TASK_EXPIRY_HOURS is moved to
 * "expired" and the Requester is notified. This module only mirrors that
 * number so the UI can say when it will happen.
 */

/** Mirrors task_expiry_interval() in 0015_task_expiry.sql. Change both together. */
export const TASK_EXPIRY_HOURS = 24;

export interface ExpiringTask {
  status: string;
  doer_id: string | null;
  expires_at: string | null;
}

/** True when an unclaimed open task is past its expiry and only waiting on the sweep. */
export function isOverdueForExpiry(task: ExpiringTask, now: Date = new Date()): boolean {
  return (
    task.status === "matching" &&
    task.doer_id === null &&
    task.expires_at !== null &&
    new Date(task.expires_at).getTime() <= now.getTime()
  );
}

/** "3 hours", "45 minutes", "less than a minute" until expiry; null when there is no expiry. */
export function timeUntilExpiry(expiresAt: string | null, now: Date = new Date()): string | null {
  if (!expiresAt) return null;
  const ms = new Date(expiresAt).getTime() - now.getTime();
  if (ms <= 60_000) return "less than a minute";
  const minutes = Math.floor(ms / 60_000);
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? "" : "s"}`;
  const hours = Math.floor(minutes / 60);
  return `${hours} hour${hours === 1 ? "" : "s"}`;
}
