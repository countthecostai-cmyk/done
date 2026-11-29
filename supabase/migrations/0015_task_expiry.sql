-- Done marketplace — expire open tasks nobody accepts.
--
-- Growth plan, Phase 0: "Auto-cancel a task no Doer accepts within 24 hours
-- and tell the customer. A task that sits forever kills trust."
--
-- The 'expired' status and the matching -> expired (system) transition have
-- existed since 0001 / task-state-machine.ts, but nothing ever moved a task
-- there. This migration adds:
--   1. tasks.expires_at — stamped by a trigger every time a task ENTERS
--      'matching' (first publish, or a requeue from declined / a repost
--      from expired), so a requeued task gets a fresh 24 hours instead of
--      expiring instantly off its original created_at.
--   2. expire_stale_tasks() — moves every overdue unclaimed task to
--      'expired', writes the status-history row, and notifies the Requester
--      in-app. Idempotent and safe to call from anywhere, any number of times.
--   3. A pg_cron job running it every 5 minutes (when pg_cron is available).
--      The Done app also calls it on demand when a Requester opens an
--      overdue task, so the customer never sees a stale "Finding a Doer".
--
-- Nothing is charged before Confirm & Pay, so an expired task never has a
-- payment to refund.

-- How long an unclaimed task stays in the open pool. Single source of truth
-- for the database; TASK_EXPIRY_HOURS in src/lib/task-expiry.ts mirrors it
-- for display only. Change both in the same commit.
create or replace function task_expiry_interval()
returns interval
language sql
immutable
as $$ select interval '24 hours' $$;

alter table tasks add column expires_at timestamptz;

comment on column tasks.expires_at is
  'When an unclaimed task in matching is auto-expired (see expire_stale_tasks). Reset every time the task enters matching; server-set only.';

-- Partial index: the expiry sweep only ever scans the open pool.
create index tasks_matching_expiry_idx on tasks (expires_at)
  where status = 'matching' and doer_id is null;

-- Backfill: tasks already sitting in the pool get 24 hours from now rather
-- than being expired the moment this migration lands.
update tasks set expires_at = now() + task_expiry_interval()
where status = 'matching';

-- ============================================================================
-- Stamp expires_at on entry to 'matching'
-- ============================================================================

create or replace function tasks_set_expiry()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'matching'
     and (tg_op = 'INSERT' or old.status is distinct from 'matching') then
    new.expires_at := now() + task_expiry_interval();
  end if;
  return new;
end;
$$;

create trigger tasks_set_expiry_trg
  before insert or update of status on tasks
  for each row execute function tasks_set_expiry();

-- Clients never write expires_at directly (same column-lock pattern as
-- 0013). A statement that doesn't name expires_at in its SET list never
-- fires this, so the stamping trigger above is unaffected.
create or replace function tasks_lock_expiry()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.role() = 'service_role' then
    return new;
  end if;
  raise exception 'expires_at is set server-side and cannot be written directly';
end;
$$;

create trigger tasks_lock_expiry_trg
  before update of expires_at on tasks
  for each row execute function tasks_lock_expiry();

-- ============================================================================
-- The sweep
-- ============================================================================

create or replace function expire_stale_tasks()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
begin
  with expired as (
    update tasks
    set status = 'expired',
        cancellation_reason = 'No Doer accepted this task within 24 hours.'
    where status = 'matching'
      and doer_id is null
      and expires_at is not null
      and expires_at <= now()
    returning id, requester_id, title
  ),
  history as (
    insert into task_status_history (task_id, status, note, changed_by_actor, changed_by_user)
    select id, 'expired', 'No Doer accepted within 24 hours', 'system', null
    from expired
  ),
  notified as (
    insert into notifications (user_id, type, title, body, data)
    select requester_id,
           'task_expired',
           'No Doer was available',
           'Nobody accepted "' || title || '" within 24 hours, so we closed it. You were not charged. You can post it again from the task page.',
           jsonb_build_object('task_id', id)
    from expired
  )
  select count(*) into v_count from expired;

  return v_count;
end;
$$;

-- Only the server (service role) and the scheduler run the sweep.
revoke all on function expire_stale_tasks() from public, anon, authenticated;
grant execute on function expire_stale_tasks() to service_role;

-- ============================================================================
-- Schedule it. pg_cron ships with Supabase; guard so this migration still
-- applies on a Postgres without it (local dev, CI). If it is skipped, the
-- on-demand call from the Done app still expires tasks as they're viewed.
-- ============================================================================

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron with schema pg_catalog;
  end if;

  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    -- Named job: re-running this migration updates it instead of duplicating.
    perform cron.schedule(
      'expire-stale-tasks',
      '*/5 * * * *',
      'select public.expire_stale_tasks()'
    );
  else
    raise notice 'pg_cron not available: expire_stale_tasks() is not scheduled.';
  end if;
end;
$$;
