-- Done marketplace — customer service fee + Done Plus membership.
--
-- Growth plan, "How Done makes money": keep the 20% take rate on Doer
-- earnings, add a small customer service fee (8%, $2 minimum), and add
-- Done Plus at $9.99 a month (no service fee, priority matching, 5% credit
-- back).
--
-- Money rules, deliberately explicit:
--   * The Doer's share never changes. price_cents / platform_fee_cents /
--     doer_payout_cents (compute_task_pricing, 0002) are untouched. The
--     service fee is charged ON TOP of the task price and is 100% Done's.
--   * The service fee is computed on the task price only (never the tip,
--     which is 100% the Doer's, 0006).
--   * Promo discounts (0011) and Plus credit both come out of Done's share,
--     never the Doer's payout.
--   * Like every other money column, these are server-computed and locked
--     against client writes (same pattern as 0013).
--
-- Done's revenue on a task is now:
--   platform_fee_cents + service_fee_cents - discount_cents - credit_applied_cents

-- ============================================================================
-- Rates — single source of truth for the database. src/lib/pricing.ts
-- mirrors them for display only. Change both in the same commit.
-- ============================================================================

create or replace function service_fee_rate() returns numeric
language sql immutable as $$ select 0.08::numeric $$;

create or replace function service_fee_min_cents() returns integer
language sql immutable as $$ select 200 $$;

create or replace function plus_credit_rate() returns numeric
language sql immutable as $$ select 0.05::numeric $$;

-- Stripe's minimum USD charge; mirrors MIN_CHARGE_CENTS in pricing.ts.
create or replace function min_charge_cents() returns integer
language sql immutable as $$ select 50 $$;

-- ============================================================================
-- plus_memberships — one row per customer, mirrored from their Stripe
-- subscription by the webhook (service role only). Stripe is the source of
-- truth for billing; this row is the source of truth for benefits.
-- ============================================================================

create table plus_memberships (
  user_id uuid primary key references profiles(id) on delete cascade,
  stripe_customer_id text,
  stripe_subscription_id text unique,
  -- Stripe subscription status: active, trialing, past_due, canceled, ...
  status text not null default 'incomplete',
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger plus_memberships_set_updated_at before update on plus_memberships
  for each row execute function set_updated_at();

alter table plus_memberships enable row level security;

-- Read-only for the member (and admins). No insert/update/delete policy:
-- only the service role (Stripe webhook, membership actions) writes here,
-- so nobody can grant themselves Plus.
create policy plus_memberships_select on plus_memberships for select
  using (user_id = auth.uid() or is_admin(auth.uid()));

create or replace function is_plus_member(uid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from plus_memberships m
    where m.user_id = uid
      and m.status in ('active', 'trialing')
      and (m.current_period_end is null or m.current_period_end > now())
  );
$$;

-- ============================================================================
-- Service fee
-- ============================================================================

create or replace function compute_service_fee_cents(p_price_cents integer, p_requester uuid)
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
  return greatest(round(p_price_cents * service_fee_rate())::integer, service_fee_min_cents());
end;
$$;

alter table tasks add column service_fee_cents integer not null default 0
  check (service_fee_cents >= 0);
-- Requester was a Plus member when this was last priced: drives priority
-- matching in the Doer pool and 5% credit back on payment.
alter table tasks add column is_plus boolean not null default false;
alter table tasks add column credit_applied_cents integer not null default 0
  check (credit_applied_cents >= 0);

comment on column tasks.service_fee_cents is
  'Customer service fee charged on top of price_cents (8%, $2 min; 0 for Done Plus). 100% Done revenue, never part of the Doer split.';
comment on column tasks.is_plus is
  'Requester was a Done Plus member when the task was priced (posting) and again at Confirm & Pay. Server-set only.';
comment on column tasks.credit_applied_cents is
  'Done Plus credit applied to this task''s charge at checkout (apply_plus_credit). Comes out of Done''s share, never the Doer''s.';

-- Backfill tasks that haven't reached Confirm & Pay yet, so the fee shows
-- on them now rather than appearing for the first time at checkout. Tasks
-- already paid keep a 0 fee. Runs BEFORE the lock trigger below exists.
update tasks
set service_fee_cents = compute_service_fee_cents(price_cents, requester_id)
where status in ('requested', 'matching', 'quoted', 'accepted', 'scheduled',
                 'en_route', 'arrived', 'in_progress', 'completed', 'expired');

-- Priority matching: Plus tasks first in the open pool.
create index tasks_matching_priority_idx on tasks (is_plus desc, created_at)
  where status = 'matching' and doer_id is null;

-- Set the fee and Plus flag when a task is posted, whenever its price is
-- recomputed, and once more at Confirm & Pay (completed -> payout_pending),
-- so a customer who joins Plus before paying pays no fee, and one whose
-- membership lapsed pays it. Fires after tasks_recompute_pricing_trg
-- (BEFORE triggers run in name order: "recompute" < "set_service_fee"), so
-- NEW.price_cents is already final here.
create or replace function tasks_set_service_fee()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT'
     or new.price_cents is distinct from old.price_cents
     or (old.status = 'completed' and new.status = 'payout_pending') then
    new.is_plus := is_plus_member(new.requester_id);
    new.service_fee_cents := compute_service_fee_cents(new.price_cents, new.requester_id);
  end if;
  return new;
end;
$$;

create trigger tasks_set_service_fee_trg
  before insert or update of status, task_type_id, quantity, selected_addon_ids on tasks
  for each row execute function tasks_set_service_fee();

create or replace function tasks_lock_fee_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.role() = 'service_role' then
    return new;
  end if;
  raise exception 'service_fee_cents, is_plus and credit_applied_cents are computed server-side and cannot be written directly';
end;
$$;

create trigger tasks_lock_fee_fields_trg
  before update of service_fee_cents, is_plus, credit_applied_cents on tasks
  for each row execute function tasks_lock_fee_fields();

-- ============================================================================
-- Done Plus credit — append-only ledger. Earned: +5% of the task price when
-- a Plus member's task is paid. Redeemed: applied automatically to the
-- member's next checkout. Balance = sum(amount_cents).
-- ============================================================================

create table plus_credit_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  task_id uuid references tasks(id) on delete set null,
  kind text not null check (kind in ('earned', 'redeemed', 'adjustment')),
  amount_cents integer not null check (amount_cents <> 0),
  note text,
  created_at timestamptz not null default now(),
  -- one earn and one redemption per task, at most
  unique (task_id, kind),
  constraint plus_credit_sign check (
    (kind = 'earned' and amount_cents > 0)
    or (kind = 'redeemed' and amount_cents < 0)
    or kind = 'adjustment'
  )
);

create index plus_credit_ledger_user_idx on plus_credit_ledger (user_id, created_at);

alter table plus_credit_ledger enable row level security;

create policy plus_credit_ledger_select on plus_credit_ledger for select
  using (user_id = auth.uid() or is_admin(auth.uid()));
-- No client write policies: service role only.

create or replace function plus_credit_balance(uid uuid)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(sum(amount_cents), 0)::integer from plus_credit_ledger where user_id = uid;
$$;

-- Apply the Requester's available credit to a task's checkout. Re-entrant:
-- a "Pay now" retry releases this task's earlier redemption first, then
-- re-applies against the current balance. An advisory lock per user stops
-- two simultaneous checkouts from spending the same credit twice. Never
-- reduces the charge below Stripe's minimum. Returns cents applied.
create or replace function apply_plus_credit(p_task_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  t record;
  v_balance integer;
  v_max integer;
  v_apply integer;
begin
  select id, requester_id, price_cents, service_fee_cents, tip_cents, discount_cents, status
  into t from tasks where id = p_task_id for update;
  if t is null then
    raise exception 'task not found';
  end if;
  if t.status <> 'payout_pending' then
    raise exception 'credit can only be applied at checkout';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('plus_credit:' || t.requester_id::text, 0));

  delete from plus_credit_ledger where task_id = p_task_id and kind = 'redeemed';

  v_balance := plus_credit_balance(t.requester_id);
  v_max := t.price_cents + t.service_fee_cents + t.tip_cents - t.discount_cents - min_charge_cents();
  v_apply := greatest(least(v_balance, v_max), 0);

  if v_apply > 0 then
    insert into plus_credit_ledger (user_id, task_id, kind, amount_cents, note)
    values (t.requester_id, p_task_id, 'redeemed', -v_apply, 'Applied at checkout');
  end if;

  update tasks set credit_applied_cents = v_apply where id = p_task_id;
  return v_apply;
end;
$$;

-- Credit 5% of the task price to a Plus member once their task is paid.
-- Idempotent (one 'earned' row per task). Returns cents earned (0 if none).
create or replace function award_plus_credit(p_task_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  t record;
  v_earn integer;
begin
  select id, requester_id, price_cents, is_plus into t from tasks where id = p_task_id;
  if t is null or not t.is_plus then
    return 0;
  end if;
  v_earn := floor(t.price_cents * plus_credit_rate())::integer;
  if v_earn <= 0 then
    return 0;
  end if;
  insert into plus_credit_ledger (user_id, task_id, kind, amount_cents, note)
  values (t.requester_id, p_task_id, 'earned', v_earn, 'Done Plus 5% credit back')
  on conflict (task_id, kind) do nothing;
  return case when found then v_earn else 0 end;
end;
$$;

revoke all on function apply_plus_credit(uuid) from public, anon, authenticated;
revoke all on function award_plus_credit(uuid) from public, anon, authenticated;
grant execute on function apply_plus_credit(uuid) to service_role;
grant execute on function award_plus_credit(uuid) to service_role;

-- Live membership/credit updates on the /plus page.
alter publication supabase_realtime add table plus_memberships;
