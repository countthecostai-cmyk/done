-- Done marketplace — keep jobs and payments on Done.
--
-- Make paying through Done worth more than going around it:
--   1. Done Guarantee: covers only jobs paid in the app (policy text lives in
--      the apps; the database supplies the "paid in app" fact below).
--   2. Doer ratings, badges (tiers) and priority access count ONLY jobs paid
--      through Done.
--   3. One-tap rebook of a past Doer (offered to that Doer first) and a lower
--      service fee for repeat customer-Doer pairs.
--   4. Phone numbers, emails and payment handles (Venmo, Cash App, Zelle,
--      PayPal, ...) are masked server-side in chat and task text.
--
-- Also fixes a live bug: rating a Doer failed for every customer, because
-- the 0008 rating trigger updates doer_profiles under the customer's own
-- session and doer_profiles_lock_privileged_fields (0002) rejected it.
--
-- Single source of truth for every rate and threshold below; src/lib in the
-- apps mirrors them for display only. Change both in the same commit.

-- ============================================================================
-- Settings
-- ============================================================================

-- Repeat customer-Doer pairs pay a lower service fee: 4%, $1 minimum
-- (regular: 8%, $2 minimum, 0016). Done Plus members still pay none.
create or replace function repeat_service_fee_rate() returns numeric
language sql immutable as $$ select 0.04::numeric $$;

create or replace function repeat_service_fee_min_cents() returns integer
language sql immutable as $$ select 100 $$;

-- A rebooked task is offered only to the chosen Doer for this long, then
-- opens to everyone so the customer is never stuck waiting.
create or replace function rebook_offer_interval() returns interval
language sql immutable as $$ select interval '2 hours' $$;

-- New tasks are visible only to priority (Trusted/Top) Doers for this long
-- after they enter the pool.
create or replace function doer_priority_window() returns interval
language sql immutable as $$ select interval '2 minutes' $$;

-- A payment that actually went through Done.
create or replace function is_paid_payment_status(s payment_status) returns boolean
language sql immutable as $$ select s in ('succeeded', 'partially_refunded') $$;

-- ============================================================================
-- Doer trust stats: only paid jobs count
-- ============================================================================

alter table doer_profiles add column paid_jobs_count integer not null default 0
  check (paid_jobs_count >= 0);

comment on column doer_profiles.paid_jobs_count is
  'Jobs this Doer finished that the customer paid for through Done. Drives tier badges and priority access. System-set only.';
comment on column doer_profiles.rating_avg is
  'Average rating from reviews on jobs paid through Done only (0017). System-set only.';

-- Tier ladder. 'trusted' and 'top' get priority access to new tasks.
create or replace function doer_tier(p_paid_jobs integer, p_rating numeric)
returns text
language sql
immutable
as $$
  select case
    when p_paid_jobs >= 50 and coalesce(p_rating, 5) >= 4.8 then 'top'
    when p_paid_jobs >= 10 and coalesce(p_rating, 5) >= 4.7 then 'trusted'
    when p_paid_jobs >= 3 then 'rising'
    else 'new'
  end;
$$;

create or replace function is_priority_doer(uid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from doer_profiles d
    where d.user_id = uid
      and d.status = 'approved'
      and doer_tier(d.paid_jobs_count, d.rating_avg) in ('trusted', 'top')
  );
$$;

-- Recompute a Doer's paid-job count and rating from paid jobs only.
create or replace function recompute_doer_trust(uid uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if uid is null then
    return;
  end if;
  update doer_profiles d
  set
    paid_jobs_count = (
      select count(*)
      from tasks t
      join payments p on p.task_id = t.id
      where t.doer_id = uid and is_paid_payment_status(p.status)
    ),
    rating_avg = agg.avg_rating,
    rating_count = agg.review_count
  from (
    select avg(r.rating)::numeric(3, 2) as avg_rating, count(*)::integer as review_count
    from reviews r
    join tasks t on t.id = r.task_id
    join payments p on p.task_id = t.id
    where r.ratee_id = uid
      and t.doer_id = uid
      and is_paid_payment_status(p.status)
  ) agg
  where d.user_id = uid;
end;
$$;

revoke all on function recompute_doer_trust(uuid) from public, anon, authenticated;

-- Reviews: replace the 0008 body (same trigger) so only paid jobs count.
create or replace function reviews_recompute_doer_rating()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform recompute_doer_trust(coalesce(new.ratee_id, old.ratee_id));
  if tg_op = 'UPDATE' and new.ratee_id is distinct from old.ratee_id then
    perform recompute_doer_trust(old.ratee_id);
  end if;
  return coalesce(new, old);
end;
$$;

-- Payments: a job counts the moment its payment succeeds, and stops
-- counting if it's fully refunded.
create or replace function payments_recompute_doer_trust()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    perform recompute_doer_trust((select t.doer_id from tasks t where t.id = new.task_id));
  end if;
  return new;
end;
$$;

create trigger payments_recompute_doer_trust_trg
  after insert or update of status on payments
  for each row execute function payments_recompute_doer_trust();

-- Trust fields stay locked to admin/system. Writes made by a system trigger
-- (pg_trigger_depth() > 1, e.g. the rating recompute above running inside a
-- customer's review insert) are the system, so they pass. This is the fix
-- for the rating bug described at the top.
create or replace function doer_profiles_lock_privileged_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.role() = 'service_role' or is_admin(auth.uid()) or pg_trigger_depth() > 1 then
    return new;
  end if;
  if new.status is distinct from old.status
     or new.identity_verified is distinct from old.identity_verified
     or new.background_check_status is distinct from old.background_check_status
     or new.rating_avg is distinct from old.rating_avg
     or new.rating_count is distinct from old.rating_count
     or new.paid_jobs_count is distinct from old.paid_jobs_count then
    raise exception 'trust/verification fields can only be changed by admin or the system';
  end if;
  return new;
end;
$$;

-- Customers can't read doer_profiles (RLS: own row or admin), so this is
-- the one public window onto a Doer's track record.
create or replace function doer_public_stats(uid uuid)
returns table (paid_jobs_count integer, rating_avg numeric, rating_count integer, tier text)
language sql
stable
security definer
set search_path = public
as $$
  select d.paid_jobs_count, d.rating_avg, d.rating_count, doer_tier(d.paid_jobs_count, d.rating_avg)
  from doer_profiles d
  where d.user_id = uid and d.status = 'approved';
$$;

revoke all on function doer_public_stats(uuid) from public, anon;
grant execute on function doer_public_stats(uuid) to authenticated, service_role;

-- ============================================================================
-- Repeat customer-Doer pairs and the lower service fee
-- ============================================================================

create index if not exists tasks_requester_doer_idx on tasks (requester_id, doer_id)
  where doer_id is not null;

-- The customer has already paid this Doer through Done at least once.
create or replace function is_repeat_pair(p_requester uuid, p_doer uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select p_requester is not null and p_doer is not null and exists (
    select 1
    from tasks t
    join payments p on p.task_id = t.id
    where t.requester_id = p_requester
      and t.doer_id = p_doer
      and is_paid_payment_status(p.status)
  );
$$;

create or replace function compute_service_fee_cents(p_price_cents integer, p_requester uuid, p_doer uuid)
returns integer
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if coalesce(p_price_cents, 0) <= 0 or is_plus_member(p_requester) then
    return 0;
  end if;
  if is_repeat_pair(p_requester, p_doer) then
    return greatest(round(p_price_cents * repeat_service_fee_rate())::integer, repeat_service_fee_min_cents());
  end if;
  return greatest(round(p_price_cents * service_fee_rate())::integer, service_fee_min_cents());
end;
$$;

-- Keep the 0016 two-argument form working (no Doer known: regular fee).
create or replace function compute_service_fee_cents(p_price_cents integer, p_requester uuid)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select compute_service_fee_cents(p_price_cents, p_requester, null::uuid);
$$;

alter table tasks add column is_repeat_pair boolean not null default false;

comment on column tasks.is_repeat_pair is
  'Customer had already paid this task''s Doer (or rebooked Doer) through Done when the fee was last computed, so the repeat service fee applies. Server-set only.';

-- ============================================================================
-- One-tap rebook: offer the task to a past Doer first
-- ============================================================================

alter table tasks add column preferred_doer_id uuid references profiles(id) on delete set null;
alter table tasks add column preferred_until timestamptz;

comment on column tasks.preferred_doer_id is
  'Rebook: the past Doer this task is offered to first. Only a Doer this customer has paid through Done. Set on insert only.';
comment on column tasks.preferred_until is
  'Rebook: end of the exclusive offer window (rebook_offer_interval). After it, the task opens to every Doer. Server-set only.';

create index tasks_preferred_doer_idx on tasks (preferred_doer_id)
  where preferred_doer_id is not null and status = 'matching';

-- Validate a rebook on insert and stamp the offer window. Named so it runs
-- before tasks_set_service_fee_trg (BEFORE triggers fire in name order).
create or replace function tasks_check_rebook()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.preferred_until := null;
  if new.preferred_doer_id is null then
    return new;
  end if;
  if new.preferred_doer_id = new.requester_id
     or not is_repeat_pair(new.requester_id, new.preferred_doer_id) then
    raise exception 'you can only rebook a Doer you have paid through Done';
  end if;
  -- The Doer can't take work right now: post it to everyone instead.
  if not is_approved_doer(new.preferred_doer_id) or is_suspended(new.preferred_doer_id) then
    new.preferred_doer_id := null;
    return new;
  end if;
  new.preferred_until := now() + rebook_offer_interval();
  return new;
end;
$$;

create trigger tasks_check_rebook_trg
  before insert on tasks
  for each row execute function tasks_check_rebook();

-- Fee trigger (0016) now also prices repeat pairs, and re-runs when a Doer
-- claims or is removed from the task, so the fee always matches the Doer
-- who actually does the job.
create or replace function tasks_set_service_fee()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_doer uuid;
begin
  if tg_op = 'INSERT'
     or new.price_cents is distinct from old.price_cents
     or new.doer_id is distinct from old.doer_id
     or (old.status = 'completed' and new.status = 'payout_pending') then
    v_doer := coalesce(new.doer_id, new.preferred_doer_id);
    new.is_plus := is_plus_member(new.requester_id);
    new.is_repeat_pair := is_repeat_pair(new.requester_id, v_doer);
    new.service_fee_cents := compute_service_fee_cents(new.price_cents, new.requester_id, v_doer);
  end if;
  return new;
end;
$$;

drop trigger if exists tasks_set_service_fee_trg on tasks;
create trigger tasks_set_service_fee_trg
  before insert or update of status, task_type_id, quantity, selected_addon_ids, doer_id on tasks
  for each row execute function tasks_set_service_fee();

create or replace function tasks_lock_keep_on_done_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.role() = 'service_role' then
    return new;
  end if;
  raise exception 'is_repeat_pair, preferred_doer_id and preferred_until are set server-side and cannot be written directly';
end;
$$;

create trigger tasks_lock_keep_on_done_fields_trg
  before update of is_repeat_pair, preferred_doer_id, preferred_until on tasks
  for each row execute function tasks_lock_keep_on_done_fields();

-- ============================================================================
-- Who sees an open task in the pool
-- ============================================================================

-- Rebook offer window: only the chosen Doer. Then the priority window: only
-- Trusted/Top Doers (and the chosen Doer). Then everyone. Pool entry time is
-- derived from expires_at, which 0015 stamps on every entry to 'matching'.
create or replace function task_open_to_doer(
  p_preferred_doer uuid,
  p_preferred_until timestamptz,
  p_expires_at timestamptz,
  p_created_at timestamptz,
  uid uuid
)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_entered timestamptz;
begin
  if p_preferred_doer is not null and p_preferred_until is not null and p_preferred_until > now() then
    return uid = p_preferred_doer;
  end if;
  v_entered := coalesce(p_expires_at - task_expiry_interval(), p_created_at);
  if v_entered > now() - doer_priority_window() then
    return uid = p_preferred_doer or is_priority_doer(uid);
  end if;
  return true;
end;
$$;

drop policy if exists tasks_select on tasks;
create policy tasks_select on tasks for select
  using (
    requester_id = auth.uid()
    or doer_id = auth.uid()
    or is_admin(auth.uid())
    or (
      status = 'matching' and doer_id is null
      and is_approved_doer(auth.uid()) and not is_suspended(auth.uid())
      and task_open_to_doer(preferred_doer_id, preferred_until, expires_at, created_at, auth.uid())
    )
  );

drop policy if exists tasks_update on tasks;
create policy tasks_update on tasks for update
  using (
    requester_id = auth.uid()
    or doer_id = auth.uid()
    or is_admin(auth.uid())
    or (
      status = 'matching' and doer_id is null
      and is_approved_doer(auth.uid()) and not is_suspended(auth.uid())
      and task_open_to_doer(preferred_doer_id, preferred_until, expires_at, created_at, auth.uid())
    )
  )
  with check (
    requester_id = auth.uid()
    or doer_id = auth.uid()
    or is_admin(auth.uid())
  );

-- ============================================================================
-- Contact and payment-handle masking
-- ============================================================================

-- Mirrors maskContactInfo() in src/lib/contact-mask.ts (display only). The
-- database is authoritative: every client, including the phone apps, gets
-- the same masking.
create or replace function mask_contact_info(p text)
returns text
language plpgsql
immutable
as $fn$
declare
  s text := p;
  h constant text := '[hidden]';
begin
  if s is null then
    return null;
  end if;
  -- payment and profile links
  s := regexp_replace(s, '(https?://)?(www\.)?(paypal\.me|venmo\.com|account\.venmo\.com|cash\.app|cash\.me)(/\S*)?', h, 'gi');
  -- emails
  s := regexp_replace(s, '[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}', h, 'g');
  -- spelled-out emails: "name at gmail dot com"
  s := regexp_replace(s, '[A-Za-z0-9._%+-]+(\s+dot\s+[A-Za-z0-9._%+-]+)*\s*(\(at\)|\[at\]|\s+at\s+)\s*(gmail|yahoo|hotmail|outlook|icloud|aol|protonmail|proton|live|msn)\s*(\.|\(dot\)|\[dot\]|\s+dot\s+)\s*[A-Za-z]{2,4}', h, 'gi');
  -- phone numbers: 10-11 digits with any spaces, dots, dashes or brackets
  s := regexp_replace(s, '\+?\(?\d([\s.()-]*\d){9,10}', h, 'g');
  -- 7-digit local numbers: 555-1234 / 555.1234
  s := regexp_replace(s, '(^|[^0-9])\d{3}[.-]\d{4}([^0-9]|$)', '\1' || h || '\2', 'g');
  -- Cash App $cashtags (a $ followed by a letter, never an amount)
  s := regexp_replace(s, '(^|[^A-Za-z0-9])\$[A-Za-z][A-Za-z0-9_]{1,20}', '\1' || h, 'g');
  -- @handles (Venmo, Instagram, ...)
  s := regexp_replace(s, '(^|[^A-Za-z0-9._%+-])@[A-Za-z0-9_.-]{2,30}', '\1' || h, 'g');
  -- payment app names
  s := regexp_replace(s, '\m(venmo|cash\s*app|zelle|paypal|apple\s*pay|apple\s*cash|google\s*pay|chime)\M', h, 'gi');
  return left(s, 4000);
end;
$fn$;

alter table messages add column contact_masked boolean not null default false;

comment on column messages.contact_masked is
  'The body had a phone number, email or payment handle that was hidden on send (mask_contact_info).';

create index messages_contact_masked_idx on messages (sender_id) where contact_masked;

create or replace function messages_mask_contact_info()
returns trigger
language plpgsql
as $$
declare
  v_masked text;
begin
  v_masked := mask_contact_info(new.body);
  if v_masked is distinct from new.body then
    new.body := v_masked;
    new.contact_masked := true;
  end if;
  return new;
end;
$$;

create trigger messages_mask_contact_info_trg
  before insert or update of body on messages
  for each row execute function messages_mask_contact_info();

-- Task text is shown to every Doer in the pool, so mask it there too.
create or replace function tasks_mask_contact_info()
returns trigger
language plpgsql
as $$
begin
  new.description := mask_contact_info(new.description);
  new.completion_note := mask_contact_info(new.completion_note);
  return new;
end;
$$;

create trigger tasks_mask_contact_info_trg
  before insert or update of description, completion_note on tasks
  for each row execute function tasks_mask_contact_info();

-- ============================================================================
-- Backfill
-- ============================================================================

select recompute_doer_trust(user_id) from doer_profiles;
