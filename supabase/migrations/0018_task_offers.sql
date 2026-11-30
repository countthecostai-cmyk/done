-- Done marketplace — customers name their price, Doers can counter.
--
-- Andre, Nov 30: "Make it to where people can counter offer on the doer
-- side and that people who need a doer offer their own price. I don't want
-- an initial set price, just a minimum price they have to set it at."
-- Andre, Nov 30: Done's cut from the Doer drops from 20% to 15%.
--
-- How it works:
--   * A Customer posts a task with their own offer (tasks.offer_cents). It
--     must be at least the task type's minimum (task_types.min_price_cents,
--     editable in the admin app, never below min_offer_floor_cents()).
--   * A Doer in the open pool can accept that offer (the existing claim,
--     unchanged) or send a counter-offer (make_task_offer).
--   * The Customer accepts a counter (the Doer gets the task at that price),
--     declines it, or counters back. The Doer can then accept, decline or
--     counter again. At most max_counter_rounds() counters per side, per
--     Doer, per task. Every offer is kept in task_offers as history.
--   * A Customer may raise (never lower) their open offer while waiting.
--   * The accepted amount becomes tasks.price_cents. Fees work exactly as
--     before on that price: Done keeps platform_fee_rate() (now 15%) of it
--     from the Doer's side, plus the Customer's service fee on top (0016,
--     unchanged). Tips are still 100% the Doer's.
--
-- Money rules: the price only ever moves UP from the Customer's own offer
-- (a counter must beat it, a raise must beat it), so an applied promo
-- discount can never exceed the price. Every money column stays
-- server-computed and locked against client writes, like 0013/0016.
--
-- Old tasks (offer_cents is null) keep their fixed-price calculation, so
-- nothing already posted or paid changes.

-- ============================================================================
-- Rates and limits — src/lib/pricing.ts mirrors these for display only.
-- Change both in the same commit.
-- ============================================================================

create or replace function platform_fee_rate() returns numeric
language sql immutable as $$ select 0.15::numeric $$;

-- No task type's minimum offer can go below this, whatever admin sets.
create or replace function min_offer_floor_cents() returns integer
language sql immutable as $$ select 1000 $$;

-- Sanity ceiling on any single offer ($10,000).
create or replace function max_offer_cents() returns integer
language sql immutable as $$ select 1000000 $$;

-- Counters each side may send, per Doer, per task.
create or replace function max_counter_rounds() returns integer
language sql immutable as $$ select 3 $$;

create or replace function min_offer_cents(p_task_type_id uuid)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select greatest(coalesce((select min_price_cents from task_types where id = p_task_type_id), 0),
                  min_offer_floor_cents());
$$;

grant execute on function min_offer_cents(uuid) to anon, authenticated, service_role;

create or replace function split_platform_fee(p_price_cents integer)
returns table (platform_fee_cents integer, doer_payout_cents integer)
language sql
immutable
as $$
  select floor(p_price_cents * platform_fee_rate())::integer,
         p_price_cents - floor(p_price_cents * platform_fee_rate())::integer;
$$;

-- Fixed-price (legacy) tasks: same formula as 0002, at the new 15% cut.
create or replace function compute_task_pricing(
  p_task_type_id uuid,
  p_quantity numeric,
  p_addon_ids uuid[]
)
returns table (price_cents integer, platform_fee_cents integer, doer_payout_cents integer)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_base integer;
  v_min integer;
  v_per_unit integer;
  v_model pricing_model;
  v_price integer;
  v_addons_total integer;
  v_fee integer;
begin
  select base_price_cents, min_price_cents, price_per_unit_cents, pricing_model
  into v_base, v_min, v_per_unit, v_model
  from task_types where id = p_task_type_id and active = true;

  if not found then
    raise exception 'invalid or inactive task_type_id';
  end if;

  select coalesce(sum(task_type_addons.price_cents), 0) into v_addons_total
  from task_type_addons
  where id = any(coalesce(p_addon_ids, '{}')) and task_type_id = p_task_type_id and active = true;

  case v_model
    when 'flat' then
      v_price := v_base;
    when 'hourly', 'quantity', 'distance' then
      v_price := v_base + (coalesce(v_per_unit, 0) * greatest(coalesce(p_quantity, 1), 0))::integer;
    else
      v_price := v_base;
  end case;

  v_price := greatest(v_price + v_addons_total, v_min);
  v_fee := floor(v_price * platform_fee_rate())::integer;

  return query select v_price, v_fee, (v_price - v_fee);
end;
$$;

-- ============================================================================
-- task_offers — every counter-offer, both directions, kept as history
-- ============================================================================

create table task_offers (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references tasks(id) on delete cascade,
  -- The Doer this negotiation is with (one thread per task + Doer).
  doer_id uuid not null references profiles(id) on delete cascade,
  from_role text not null check (from_role in ('doer', 'customer')),
  amount_cents integer not null check (amount_cents > 0),
  message text check (char_length(message) <= 500),
  status text not null default 'pending'
    check (status in ('pending', 'accepted', 'declined', 'countered', 'withdrawn', 'expired')),
  created_at timestamptz not null default now(),
  responded_at timestamptz
);

create index task_offers_task_idx on task_offers (task_id, created_at);
create index task_offers_doer_idx on task_offers (doer_id, created_at desc);
-- At most one live offer per negotiation.
create unique index task_offers_one_pending_idx on task_offers (task_id, doer_id) where status = 'pending';

comment on table task_offers is
  'Counter-offers on a task between its Customer and one Doer. Written only by the offer functions in 0018; read by the two parties and admins.';

alter table task_offers enable row level security;

create policy task_offers_select on task_offers for select
  using (
    doer_id = auth.uid()
    or is_admin(auth.uid())
    or exists (select 1 from tasks t where t.id = task_id and t.requester_id = auth.uid())
  );
-- No client write policies: only the functions below write here.

alter publication supabase_realtime add table task_offers;

-- ============================================================================
-- tasks — the Customer's offer and the counter that was accepted
-- ============================================================================

alter table tasks add column offer_cents integer check (offer_cents is null or offer_cents > 0);
alter table tasks add column agreed_offer_id uuid references task_offers(id) on delete set null;

comment on column tasks.offer_cents is
  'The price the Customer is offering (at least min_offer_cents for the task type). Null on old fixed-price tasks. Set on posting; raised only through raise_task_offer.';
comment on column tasks.agreed_offer_id is
  'The counter-offer that set this task''s price, if one was accepted. Cleared when the task goes back to the open pool. Server-set only.';

-- Price from the offer. Runs on every insert/update and FIRST among the
-- tasks BEFORE triggers (they fire in name order; "00" sorts first), so the
-- legacy recompute, the service fee trigger and the Agreed Scope snapshot
-- (legal migration) all see the final price.
create or replace function tasks_price_from_offer()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_price integer;
  v_min integer;
begin
  if tg_op = 'INSERT' then
    if new.agreed_offer_id is not null then
      raise exception 'agreed_offer_id is set server-side';
    end if;
    if new.offer_cents is not null then
      v_min := min_offer_cents(new.task_type_id);
      if new.offer_cents < v_min then
        raise exception 'Your offer must be at least %.', to_char(v_min / 100.0, 'FM$999,990.00')
          using errcode = 'P0001', hint = 'offer_below_minimum';
      end if;
      if new.offer_cents > max_offer_cents() then
        raise exception 'Offers are limited to %.', to_char(max_offer_cents() / 100.0, 'FM$999,990.00')
          using errcode = 'P0001', hint = 'offer_too_high';
      end if;
    end if;
  else
    -- Back to the open pool after a Doer had it: the counter no longer
    -- applies, the price returns to the Customer's own offer.
    if new.status = 'matching' and old.status is distinct from 'matching'
       and old.status is distinct from 'requested' then
      new.agreed_offer_id := null;
    end if;
  end if;

  if new.offer_cents is null then
    return new; -- legacy fixed-price task: tasks_recompute_pricing handles it
  end if;

  v_price := new.offer_cents;
  if new.agreed_offer_id is not null then
    select amount_cents into v_price from task_offers where id = new.agreed_offer_id;
    v_price := coalesce(v_price, new.offer_cents);
  end if;

  if tg_op = 'INSERT' or v_price is distinct from old.price_cents then
    new.price_cents := v_price;
    select s.platform_fee_cents, s.doer_payout_cents
      into new.platform_fee_cents, new.doer_payout_cents
      from split_platform_fee(v_price) s;
    if tg_op = 'UPDATE' then
      new.is_plus := is_plus_member(new.requester_id);
      new.service_fee_cents := compute_service_fee_cents(new.price_cents, new.requester_id);
    end if;
  end if;

  return new;
end;
$$;

create trigger tasks_00_price_from_offer_trg
  before insert or update on tasks
  for each row execute function tasks_price_from_offer();

-- The legacy recompute must leave offer-priced tasks alone.
create or replace function tasks_recompute_pricing()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  computed record;
begin
  if new.offer_cents is null then
    select * into computed
    from compute_task_pricing(new.task_type_id, new.quantity, new.selected_addon_ids);

    new.price_cents := computed.price_cents;
    new.platform_fee_cents := computed.platform_fee_cents;
    new.doer_payout_cents := computed.doer_payout_cents;
  end if;

  if tg_op = 'INSERT' then
    select requires_photo_proof into new.requires_photo_proof
    from task_types where id = new.task_type_id;
  end if;

  return new;
end;
$$;

-- Clients set offer_cents only when posting; afterwards both columns move
-- only through the functions below.
create or replace function tasks_lock_offer_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.role() = 'service_role' then
    return new;
  end if;
  raise exception 'offer_cents and agreed_offer_id change only through the offer functions';
end;
$$;

create trigger tasks_lock_offer_fields_trg
  before update of offer_cents, agreed_offer_id on tasks
  for each row execute function tasks_lock_offer_fields();

-- When a task leaves the open pool (taken, cancelled, expired), every
-- counter still waiting on it closes.
create or replace function tasks_close_pending_offers()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if old.status = 'matching' and new.status is distinct from 'matching' then
    update task_offers
    set status = 'expired', responded_at = now()
    where task_id = new.id and status = 'pending';
  end if;
  return new;
end;
$$;

create trigger tasks_close_pending_offers_trg
  after update of status on tasks
  for each row execute function tasks_close_pending_offers();

-- ============================================================================
-- Offer functions. Callable by signed-in users (the web apps and the phone
-- app call them the same way); each checks who is calling with auth.uid().
--
-- A few steps (a Customer handing the task to the Doer whose counter they
-- accepted, the price change) are writes the row-lock triggers otherwise
-- refuse from a client. After its own checks, a function marks itself
-- trusted for the rest of the call with the same request.jwt.claim.role
-- setting that auth.role() reads, then restores it.
-- ============================================================================

create or replace function offer_elevate() returns text
language plpgsql as $$
declare v_old text := current_setting('request.jwt.claim.role', true);
begin
  perform set_config('request.jwt.claim.role', 'service_role', true);
  return coalesce(v_old, '');
end;
$$;

create or replace function offer_restore(p_old text) returns void
language plpgsql as $$
begin
  perform set_config('request.jwt.claim.role', coalesce(p_old, ''), true);
end;
$$;

revoke all on function offer_elevate() from public, anon, authenticated;
revoke all on function offer_restore(text) from public, anon, authenticated;

create or replace function fmt_cents(p integer) returns text
language sql immutable as $$ select to_char(p / 100.0, 'FM$999,990.00') $$;

-- Same pool visibility a Doer gets when browsing (the rebook / priority
-- window from the keep-jobs-on-Done migration, when that is installed).
create or replace function offer_task_open_to_doer(t tasks, uid uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_open boolean := true;
  j jsonb := to_jsonb(t);
begin
  if to_regprocedure('public.task_open_to_doer(uuid,timestamptz,timestamptz,timestamptz,uuid)') is not null then
    execute 'select public.task_open_to_doer($1, $2, $3, $4, $5)'
      into v_open
      using (j ->> 'preferred_doer_id')::uuid, (j ->> 'preferred_until')::timestamptz,
            t.expires_at, t.created_at, uid;
  end if;
  return coalesce(v_open, false);
end;
$$;

-- Offer notes get the same contact masking as chat, when installed.
create or replace function offer_clean_message(p text)
returns text
language plpgsql
stable
set search_path = public
as $$
declare
  v text := nullif(left(trim(coalesce(p, '')), 500), '');
begin
  if v is not null and to_regprocedure('public.mask_contact_info(text)') is not null then
    execute 'select public.mask_contact_info($1)' into v using v;
  end if;
  return v;
end;
$$;

-- Send a counter-offer.
--   Doer:     p_doer_id ignored (it's them). Must be above the Customer's
--             current offer (or above the Customer's counter-back to them).
--   Customer: p_doer_id = the Doer they are answering. Must be above their
--             own offer and below that Doer's pending counter.
create or replace function make_task_offer(
  p_task_id uuid,
  p_amount_cents integer,
  p_message text default null,
  p_doer_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  t tasks;
  v_role text;
  v_doer uuid;
  v_pending task_offers;
  v_sent integer;
  v_floor integer;
  v_id uuid;
  v_old text;
begin
  if v_uid is null then
    raise exception 'Sign in first.' using errcode = 'P0001', hint = 'auth';
  end if;
  if p_amount_cents is null or p_amount_cents <= 0 or p_amount_cents > max_offer_cents() then
    raise exception 'Enter an amount up to %.', fmt_cents(max_offer_cents()) using errcode = 'P0001', hint = 'offer_invalid';
  end if;

  select * into t from tasks where id = p_task_id for update;
  if not found then
    raise exception 'Task not found.' using errcode = 'P0001', hint = 'not_found';
  end if;
  if t.status <> 'matching' or t.doer_id is not null then
    raise exception 'This task is no longer open for offers.' using errcode = 'P0001', hint = 'task_closed';
  end if;
  if t.offer_cents is null then
    raise exception 'This task has a fixed price.' using errcode = 'P0001', hint = 'fixed_price';
  end if;

  if t.requester_id = v_uid then
    v_role := 'customer';
    v_doer := p_doer_id;
    if v_doer is null then
      raise exception 'Choose which Doer you are answering.' using errcode = 'P0001', hint = 'offer_invalid';
    end if;
  else
    if not is_approved_doer(v_uid) or is_suspended(v_uid) then
      raise exception 'Only an approved Doer can make an offer.' using errcode = 'P0001', hint = 'not_doer';
    end if;
    if not offer_task_open_to_doer(t, v_uid) then
      raise exception 'This task isn''t open to you yet.' using errcode = 'P0001', hint = 'task_closed';
    end if;
    v_role := 'doer';
    v_doer := v_uid;
  end if;

  select * into v_pending from task_offers
  where task_id = p_task_id and doer_id = v_doer and status = 'pending';

  if v_role = 'customer' then
    if v_pending.id is null or v_pending.from_role <> 'doer' then
      raise exception 'There''s no counter-offer from this Doer to answer.' using errcode = 'P0001', hint = 'offer_invalid';
    end if;
    if p_amount_cents <= t.offer_cents or p_amount_cents >= v_pending.amount_cents then
      raise exception 'Counter with an amount between % and %.', fmt_cents(t.offer_cents + 1), fmt_cents(v_pending.amount_cents - 1)
        using errcode = 'P0001', hint = 'offer_out_of_range';
    end if;
  else
    if v_pending.id is not null and v_pending.from_role = 'doer' then
      raise exception 'You already have an offer waiting on this task.' using errcode = 'P0001', hint = 'offer_pending';
    end if;
    v_floor := case when v_pending.id is not null then v_pending.amount_cents else t.offer_cents end;
    if p_amount_cents <= v_floor then
      raise exception 'Your counter must be more than %. To take the task at that price, accept it instead.', fmt_cents(v_floor)
        using errcode = 'P0001', hint = 'offer_out_of_range';
    end if;
  end if;

  select count(*) into v_sent from task_offers
  where task_id = p_task_id and doer_id = v_doer and from_role = v_role;
  if v_sent >= max_counter_rounds() then
    raise exception 'You''ve used all % counter-offers on this task. Accept or decline instead.', max_counter_rounds()
      using errcode = 'P0001', hint = 'offer_rounds';
  end if;

  if v_pending.id is not null then
    update task_offers set status = 'countered', responded_at = now() where id = v_pending.id;
  end if;

  insert into task_offers (task_id, doer_id, from_role, amount_cents, message)
  values (p_task_id, v_doer, v_role, p_amount_cents, offer_clean_message(p_message))
  returning id into v_id;

  insert into notifications (user_id, type, title, body, data)
  values (
    case when v_role = 'doer' then t.requester_id else v_doer end,
    'offer_received',
    case when v_role = 'doer' then 'A Doer sent a counter-offer' else 'The customer countered your offer' end,
    fmt_cents(p_amount_cents) || ' for "' || t.title || '". Accept, decline or counter.',
    jsonb_build_object('task_id', p_task_id, 'offer_id', v_id)
  );

  return v_id;
end;
$$;

-- Accept a counter-offer. The Customer accepts a Doer's counter, or the
-- Doer accepts the Customer's counter-back. Either way the Doer gets the
-- task at that price, at once.
create or replace function accept_task_offer(p_offer_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  o task_offers;
  t tasks;
  v_old text;
begin
  if v_uid is null then
    raise exception 'Sign in first.' using errcode = 'P0001', hint = 'auth';
  end if;

  select * into o from task_offers where id = p_offer_id;
  if not found then
    raise exception 'Offer not found.' using errcode = 'P0001', hint = 'not_found';
  end if;
  select * into t from tasks where id = o.task_id for update;
  select * into o from task_offers where id = p_offer_id for update;

  if o.status <> 'pending' then
    raise exception 'This offer is no longer open.' using errcode = 'P0001', hint = 'offer_closed';
  end if;
  if t.status <> 'matching' or t.doer_id is not null then
    raise exception 'This task is no longer open.' using errcode = 'P0001', hint = 'task_closed';
  end if;
  if o.from_role = 'doer' and t.requester_id <> v_uid then
    raise exception 'Only the customer can accept this offer.' using errcode = 'P0001', hint = 'forbidden';
  end if;
  if o.from_role = 'customer' and o.doer_id <> v_uid then
    raise exception 'Only that Doer can accept this offer.' using errcode = 'P0001', hint = 'forbidden';
  end if;
  if not is_approved_doer(o.doer_id) or is_suspended(o.doer_id) then
    raise exception 'That Doer can''t take tasks right now.' using errcode = 'P0001', hint = 'not_doer';
  end if;

  v_old := offer_elevate();

  update task_offers set status = 'accepted', responded_at = now() where id = o.id;

  update tasks
  set agreed_offer_id = o.id, doer_id = o.doer_id, status = 'accepted'
  where id = t.id;

  insert into task_status_history (task_id, status, note, changed_by_actor, changed_by_user)
  values (t.id, 'accepted', 'Counter-offer of ' || fmt_cents(o.amount_cents) || ' accepted',
          case when o.from_role = 'doer' then 'requester' else 'doer' end::task_actor, v_uid);

  insert into notifications (user_id, type, title, body, data)
  values (
    case when o.from_role = 'doer' then o.doer_id else t.requester_id end,
    case when o.from_role = 'doer' then 'offer_accepted' else 'task_accepted' end,
    case when o.from_role = 'doer' then 'Your counter-offer was accepted' else 'A Doer accepted your counter-offer' end,
    '"' || t.title || '" is yours at ' || fmt_cents(o.amount_cents) || '.',
    jsonb_build_object('task_id', t.id, 'offer_id', o.id)
  );

  perform offer_restore(v_old);
  return t.id;
end;
$$;

-- Decline (by the other side) or withdraw (by the sender) a pending offer.
create or replace function decline_task_offer(p_offer_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  o task_offers;
  t tasks;
  v_withdraw boolean;
begin
  select * into o from task_offers where id = p_offer_id for update;
  if not found or o.status <> 'pending' then
    raise exception 'This offer is no longer open.' using errcode = 'P0001', hint = 'offer_closed';
  end if;
  select * into t from tasks where id = o.task_id;

  if v_uid = t.requester_id then
    v_withdraw := o.from_role = 'customer';
  elsif v_uid = o.doer_id then
    v_withdraw := o.from_role = 'doer';
  else
    raise exception 'Not your offer.' using errcode = 'P0001', hint = 'forbidden';
  end if;

  update task_offers
  set status = case when v_withdraw then 'withdrawn' else 'declined' end, responded_at = now()
  where id = o.id;

  if not v_withdraw then
    insert into notifications (user_id, type, title, body, data)
    values (
      case when o.from_role = 'doer' then o.doer_id else t.requester_id end,
      'offer_declined',
      'Your offer was declined',
      fmt_cents(o.amount_cents) || ' for "' || t.title || '" was declined.',
      jsonb_build_object('task_id', t.id, 'offer_id', o.id)
    );
  end if;
end;
$$;

-- The Customer raises their open offer while waiting for a Doer. Counters
-- at or below the new offer close (a Doer can now just accept the task).
create or replace function raise_task_offer(p_task_id uuid, p_amount_cents integer)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  t tasks;
  v_old text;
begin
  select * into t from tasks where id = p_task_id for update;
  if not found or t.requester_id <> v_uid then
    raise exception 'Task not found.' using errcode = 'P0001', hint = 'not_found';
  end if;
  if t.offer_cents is null then
    raise exception 'This task has a fixed price.' using errcode = 'P0001', hint = 'fixed_price';
  end if;
  if t.status not in ('matching', 'expired') or t.doer_id is not null then
    raise exception 'You can change your offer only while you wait for a Doer.' using errcode = 'P0001', hint = 'task_closed';
  end if;
  if p_amount_cents is null or p_amount_cents <= t.offer_cents then
    raise exception 'Your new offer must be more than %.', fmt_cents(t.offer_cents)
      using errcode = 'P0001', hint = 'offer_out_of_range';
  end if;
  if p_amount_cents > max_offer_cents() then
    raise exception 'Offers are limited to %.', fmt_cents(max_offer_cents()) using errcode = 'P0001', hint = 'offer_too_high';
  end if;

  v_old := offer_elevate();
  update tasks set offer_cents = p_amount_cents where id = t.id;
  update task_offers
  set status = 'expired', responded_at = now()
  where task_id = t.id and status = 'pending' and amount_cents <= p_amount_cents;
  perform offer_restore(v_old);
end;
$$;

-- Offers on a task with the Doer's public details, for the Customer, the
-- Doer (their own thread only) or an admin. doer_profiles isn't readable by
-- Customers under RLS, so this returns only the public fields.
create or replace function list_task_offers(p_task_id uuid)
returns table (
  id uuid,
  task_id uuid,
  doer_id uuid,
  doer_name text,
  doer_rating_avg numeric,
  doer_rating_count integer,
  from_role text,
  amount_cents integer,
  message text,
  status text,
  created_at timestamptz,
  responded_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select o.id, o.task_id, o.doer_id,
         coalesce(split_part(p.full_name, ' ', 1), 'Doer'),
         dp.rating_avg, coalesce(dp.rating_count, 0),
         o.from_role, o.amount_cents, o.message, o.status, o.created_at, o.responded_at
  from task_offers o
  join tasks t on t.id = o.task_id
  left join profiles p on p.id = o.doer_id
  left join doer_profiles dp on dp.user_id = o.doer_id
  where o.task_id = p_task_id
    and (t.requester_id = auth.uid() or o.doer_id = auth.uid() or is_admin(auth.uid())
         or auth.role() = 'service_role')
  order by o.created_at;
$$;

revoke all on function make_task_offer(uuid, integer, text, uuid) from public, anon;
revoke all on function accept_task_offer(uuid) from public, anon;
revoke all on function decline_task_offer(uuid) from public, anon;
revoke all on function raise_task_offer(uuid, integer) from public, anon;
revoke all on function list_task_offers(uuid) from public, anon;
grant execute on function make_task_offer(uuid, integer, text, uuid) to authenticated, service_role;
grant execute on function accept_task_offer(uuid) to authenticated, service_role;
grant execute on function decline_task_offer(uuid) to authenticated, service_role;
grant execute on function raise_task_offer(uuid, integer) to authenticated, service_role;
grant execute on function list_task_offers(uuid) to authenticated, service_role;
