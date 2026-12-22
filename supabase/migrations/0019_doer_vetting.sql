-- Doer vetting: free to start, full background check paid from first payouts.
--
-- 1. Sign-up is free. A Doer passes a Stripe Identity check (ID + selfie,
--    paid by Done by default) and an admin-run search of the public sex
--    offender registries. Both must pass before a Doer can be approved.
-- 2. Approved Doers who haven't cleared the full check can take every job
--    EXCEPT restricted ones: in-home work, and anything involving kids,
--    seniors, pets left alone, or driving people. Restriction is a flag on
--    the category, overridable per task type, editable in Done Admin.
-- 3. The full check fee (Certn) is withheld from the Doer's first payouts,
--    never charged up front and never fronted by Done. Once it is collected
--    the Doer starts the Certn check; when it clears, restricted jobs unlock.
--
-- Enforced here, in the database, not only in the apps: the open-pool
-- visibility and claim rules below apply to every client (web and phone).

-- ============================================================================
-- Settings (single row, admin-editable)
-- ============================================================================

create table vetting_settings (
  id boolean primary key default true check (id),
  full_check_fee_cents integer not null default 2398 check (full_check_fee_cents >= 0),
  id_check_fee_cents integer not null default 150 check (id_check_fee_cents >= 0),
  -- false = Done pays for the ID check; true = it is added to the fee
  -- withheld from the Doer's first payouts.
  deduct_id_check_fee boolean not null default false,
  -- Never take more than this share of a single payout, so a Doer always
  -- gets paid something for every job while the fee is collected.
  max_payout_share_pct integer not null default 50
    check (max_payout_share_pct between 1 and 100),
  updated_at timestamptz not null default now()
);
insert into vetting_settings (id) values (true) on conflict do nothing;

create trigger vetting_settings_set_updated_at before update on vetting_settings
  for each row execute function set_updated_at();

alter table vetting_settings enable row level security;
create policy vetting_settings_select on vetting_settings for select
  using (auth.uid() is not null);
create policy vetting_settings_admin_write on vetting_settings for update
  using (is_admin(auth.uid())) with check (is_admin(auth.uid()));

-- ============================================================================
-- Restricted jobs (need the full check)
-- ============================================================================

alter table categories add column requires_full_check boolean not null default false;
-- null = inherit the category's setting.
alter table task_types add column requires_full_check boolean;

comment on column categories.requires_full_check is
  'Restricted until the Doer''s full background check clears: in-home work, kids, seniors, pets left alone, driving people.';
comment on column task_types.requires_full_check is
  'Overrides categories.requires_full_check for this task type; null inherits.';

update categories set requires_full_check = true where slug = 'personal-tasks';
update task_types set requires_full_check = true
  where slug in (
    'moving-help', 'furniture-assembly', 'deep-cleaning', 'junk-removal',
    'custom-labor-task', 'dog-walking', 'pet-sitting', 'house-sitting',
    'plant-watering'
  );
-- Shopping and dropping groceries at the door is not in-home work.
update task_types set requires_full_check = false where slug = 'grocery-shopping';

create or replace function task_type_requires_full_check(p_task_type_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  -- Unknown task type => restricted (fail closed).
  select coalesce(
    (select coalesce(tt.requires_full_check, c.requires_full_check)
       from task_types tt join categories c on c.id = tt.category_id
      where tt.id = p_task_type_id),
    true
  );
$$;

create or replace function doer_full_check_clear(uid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from doer_profiles
    where user_id = uid and background_check_status = 'clear'
  );
$$;

-- Open-pool visibility: a RESTRICTIVE policy, ANDed with tasks_select, so it
-- narrows what an uncleared Doer sees without rewriting the base policy.
create policy tasks_select_full_check on tasks as restrictive for select
  using (
    not (status = 'matching' and doer_id is null)
    or requester_id = auth.uid()
    or is_admin(auth.uid())
    or not task_type_requires_full_check(task_type_id)
    or doer_full_check_clear(auth.uid())
  );

-- Claiming a restricted job needs a clear full check. This applies to every
-- caller, the service role included: the offer functions (0018_task_offers)
-- run as service_role when a Customer accepts a Doer's counter, and that
-- must not assign an uncleared Doer either. Unassigning (doer_id -> null)
-- is never blocked.
create or replace function tasks_enforce_full_check()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.doer_id is not null
     and new.doer_id is distinct from old.doer_id
     and task_type_requires_full_check(new.task_type_id)
     and not doer_full_check_clear(new.doer_id) then
    raise exception 'This job unlocks after your full background check clears.';
  end if;
  return new;
end;
$$;

create trigger tasks_enforce_full_check_trg
  before update of doer_id on tasks
  for each row execute function tasks_enforce_full_check();

-- Counter-offers: an uncleared Doer can't quote on a restricted job either
-- (make_task_offer runs as security definer, so pool RLS doesn't stop it).
create or replace function task_offers_enforce_full_check()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_type uuid;
begin
  select task_type_id into v_type from tasks where id = new.task_id;
  if task_type_requires_full_check(v_type) and not doer_full_check_clear(new.doer_id) then
    raise exception 'This job unlocks after your full background check clears.'
      using errcode = 'P0001', hint = 'full_check';
  end if;
  return new;
end;
$$;

create trigger task_offers_enforce_full_check_trg
  before insert on task_offers
  for each row execute function task_offers_enforce_full_check();

-- ============================================================================
-- Doer sign-up checks: ID (Stripe Identity) and sex offender registry search
-- ============================================================================

alter table doer_profiles
  add column identity_session_id text,
  add column identity_status text not null default 'not_started'
    check (identity_status in ('not_started', 'processing', 'requires_input', 'verified', 'canceled')),
  add column identity_verified_at timestamptz,
  add column registry_check_status text not null default 'not_started'
    check (registry_check_status in ('not_started', 'clear', 'flagged')),
  add column registry_checked_at timestamptz,
  -- No FK: a second doer_profiles -> profiles FK would make PostgREST embeds
  -- like doer_profiles.select("*, profiles(...)") ambiguous.
  add column registry_checked_by uuid,
  -- Doers approved before this migration keep their approval; they still
  -- need the full check for restricted jobs.
  add column vetting_grandfathered boolean not null default false;

update doer_profiles set vetting_grandfathered = true where status = 'approved';

-- A Doer may insert their own application row, but never with trust fields
-- pre-set (closes a hole where the insert policy allowed any status).
create or replace function doer_profiles_sanitize_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.role() = 'service_role' or is_admin(auth.uid()) then
    return new;
  end if;
  new.status := 'pending';
  new.identity_verified := false;
  new.background_check_status := 'not_started';
  new.identity_session_id := null;
  new.identity_status := 'not_started';
  new.identity_verified_at := null;
  new.registry_check_status := 'not_started';
  new.registry_checked_at := null;
  new.registry_checked_by := null;
  new.vetting_grandfathered := false;
  new.approved_at := null;
  return new;
end;
$$;

create trigger doer_profiles_sanitize_insert_trg
  before insert on doer_profiles
  for each row execute function doer_profiles_sanitize_insert();

-- The new vetting columns are system/admin-only, like the existing trust fields.
create or replace function doer_profiles_lock_vetting_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.role() = 'service_role' or is_admin(auth.uid()) then
    return new;
  end if;
  if new.identity_session_id is distinct from old.identity_session_id
     or new.identity_status is distinct from old.identity_status
     or new.identity_verified_at is distinct from old.identity_verified_at
     or new.registry_check_status is distinct from old.registry_check_status
     or new.registry_checked_at is distinct from old.registry_checked_at
     or new.registry_checked_by is distinct from old.registry_checked_by
     or new.vetting_grandfathered is distinct from old.vetting_grandfathered then
    raise exception 'vetting fields can only be changed by admin or the system';
  end if;
  return new;
end;
$$;

create trigger doer_profiles_lock_vetting_fields_trg
  before update on doer_profiles
  for each row execute function doer_profiles_lock_vetting_fields();

-- Approval needs a passed ID check and a clear registry search.
create or replace function doer_profiles_require_vetting_for_approval()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'approved'
     and old.status is distinct from 'approved'
     and not new.vetting_grandfathered then
    if not new.identity_verified then
      raise exception 'Approve after the Doer''s ID check passes.';
    end if;
    if new.registry_check_status <> 'clear' then
      raise exception 'Approve after the sex offender registry search is marked clear.';
    end if;
  end if;
  return new;
end;
$$;

create trigger doer_profiles_require_vetting_trg
  before update of status on doer_profiles
  for each row execute function doer_profiles_require_vetting_for_approval();

-- ============================================================================
-- Full background check (Certn), fee collected from payouts
-- ============================================================================

create table doer_background_checks (
  id uuid primary key default gen_random_uuid(),
  doer_id uuid not null references profiles(id) on delete restrict,
  provider text not null default 'certn',
  provider_application_id text unique,
  provider_applicant_id text unique,
  fee_cents integer not null check (fee_cents >= 0),
  collected_cents integer not null default 0 check (collected_cents >= 0),
  status text not null default 'collecting_fee' check (status in (
    'collecting_fee',     -- fee is being withheld from payouts
    'ready_to_order',     -- fee collected; Doer can start the check
    'invited',            -- Certn emailed the Doer its consent + info form
    'in_progress',        -- Doer submitted; Certn is running searches
    'clear',              -- passed; restricted jobs unlocked
    'needs_review',       -- Certn found something; admin reviews (FCRA)
    'pre_adverse_sent',   -- pre-adverse action notice sent; waiting period
    'cleared_after_review', -- admin reviewed and cleared
    'not_eligible',       -- final adverse action notice sent
    'canceled'
  )),
  provider_result text,
  provider_report_status text,
  invited_at timestamptz,
  completed_at timestamptz,
  pre_adverse_sent_at timestamptz,
  adverse_sent_at timestamptz,
  reviewed_by uuid, -- no FK, keeps profiles embeds unambiguous
  admin_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index doer_background_checks_one_open_per_doer
  on doer_background_checks (doer_id) where status <> 'canceled';

create trigger doer_background_checks_set_updated_at before update on doer_background_checks
  for each row execute function set_updated_at();

alter table doer_background_checks enable row level security;
create policy doer_background_checks_select on doer_background_checks for select
  using (doer_id = auth.uid() or is_admin(auth.uid()));
create policy doer_background_checks_admin_update on doer_background_checks for update
  using (is_admin(auth.uid())) with check (is_admin(auth.uid()));

-- Every Doer gets a check row (fee owed) when they apply.
create or replace function create_background_check_for_doer(p_doer_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  s vetting_settings%rowtype;
begin
  select * into s from vetting_settings where id;
  insert into doer_background_checks (doer_id, fee_cents)
  values (
    p_doer_id,
    s.full_check_fee_cents + case when s.deduct_id_check_fee then s.id_check_fee_cents else 0 end
  )
  on conflict do nothing;
end;
$$;

create or replace function doer_profiles_create_check()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform create_background_check_for_doer(new.user_id);
  return new;
end;
$$;

create trigger doer_profiles_create_check_trg
  after insert on doer_profiles
  for each row execute function doer_profiles_create_check();

-- Backfill existing Doers.
select create_background_check_for_doer(user_id) from doer_profiles;

-- Mirror the check's state onto doer_profiles.background_check_status, which
-- is what the visibility and claim rules read.
create or replace function doer_background_checks_sync_profile()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v background_check_status;
begin
  v := case new.status
    when 'clear' then 'clear'
    when 'cleared_after_review' then 'clear'
    when 'needs_review' then 'flagged'
    when 'pre_adverse_sent' then 'flagged'
    when 'not_eligible' then 'flagged'
    when 'invited' then 'pending'
    when 'in_progress' then 'pending'
    else 'not_started'
  end::background_check_status;
  update doer_profiles set background_check_status = v where user_id = new.doer_id;

  if new.status = 'ready_to_order' and old.status is distinct from 'ready_to_order' then
    insert into notifications (user_id, type, title, body, data)
    values (
      new.doer_id, 'background_check_ready', 'Your background check is paid for',
      'Start your background check to unlock in-home and other restricted jobs.',
      jsonb_build_object('check_id', new.id)
    );
  elsif new.status in ('clear', 'cleared_after_review')
        and old.status is distinct from new.status then
    insert into notifications (user_id, type, title, body, data)
    values (
      new.doer_id, 'background_check_clear', 'Background check cleared',
      'Every job type is now open to you, including in-home jobs.',
      jsonb_build_object('check_id', new.id)
    );
  end if;
  return new;
end;
$$;

create trigger doer_background_checks_sync_profile_trg
  after update of status on doer_background_checks
  for each row execute function doer_background_checks_sync_profile();

-- One row per payout that had part of the fee withheld (idempotent per task).
create table doer_vetting_deductions (
  id uuid primary key default gen_random_uuid(),
  check_id uuid not null references doer_background_checks(id) on delete restrict,
  doer_id uuid not null references profiles(id) on delete restrict,
  task_id uuid not null unique references tasks(id) on delete restrict,
  amount_cents integer not null check (amount_cents > 0),
  created_at timestamptz not null default now()
);

alter table doer_vetting_deductions enable row level security;
create policy doer_vetting_deductions_select on doer_vetting_deductions for select
  using (doer_id = auth.uid() or is_admin(auth.uid()));

alter table payouts add column vetting_deduction_cents integer not null default 0
  check (vetting_deduction_cents >= 0);
comment on column payouts.vetting_deduction_cents is
  'Part of the gross payout withheld toward the Doer''s background check fee; amount_cents is net of it.';

-- Called by the Stripe webhook (service role) right before a payout is
-- created. Returns how much to withhold from this payout. Idempotent: a
-- redelivered event for the same task returns the amount already taken.
create or replace function claim_vetting_deduction(p_task_id uuid, p_doer_id uuid, p_gross_cents integer)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  existing integer;
  c doer_background_checks%rowtype;
  share integer;
  take integer;
begin
  select amount_cents into existing from doer_vetting_deductions where task_id = p_task_id;
  if found then
    return existing;
  end if;

  select * into c from doer_background_checks
   where doer_id = p_doer_id and status = 'collecting_fee'
   for update;
  if not found or p_gross_cents <= 0 then
    return 0;
  end if;

  select max_payout_share_pct into share from vetting_settings where id;
  take := least(c.fee_cents - c.collected_cents, (p_gross_cents * share) / 100);
  if take <= 0 then
    if c.collected_cents >= c.fee_cents then
      update doer_background_checks set status = 'ready_to_order' where id = c.id;
    end if;
    return 0;
  end if;

  insert into doer_vetting_deductions (check_id, doer_id, task_id, amount_cents)
  values (c.id, p_doer_id, p_task_id, take);

  update doer_background_checks
     set collected_cents = collected_cents + take,
         status = case when collected_cents + take >= fee_cents then 'ready_to_order' else status end
   where id = c.id;

  return take;
end;
$$;

revoke all on function claim_vetting_deduction(uuid, uuid, integer) from public, anon, authenticated;
grant execute on function claim_vetting_deduction(uuid, uuid, integer) to service_role;
revoke all on function create_background_check_for_doer(uuid) from public, anon, authenticated;
grant execute on function create_background_check_for_doer(uuid) to service_role;
