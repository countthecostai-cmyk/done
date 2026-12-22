-- Done marketplace — legal protection: agreements, the Agreed Scope, and
-- incident reports.
--
-- Goal (Andre, Nov 29): Done must not be held responsible for anything a
-- Doer or Customer does beyond the task they agreed to in the app. The
-- legal text (Terms of Service + Doer Independent Contractor Agreement)
-- says so; this migration makes the app keep the evidence:
--
--   1. legal_acceptances — an append-only record of every "I agree":
--      who, which document, which version, when, where (signup, re-accept,
--      task post, task accept, scope change), plus the exact task scope
--      they agreed to. Nobody can edit or delete a row (not even admins;
--      only the service role may delete).
--   2. Enforcement in the database, not just the UI:
--        * posting a task needs the current Terms of Service accepted;
--        * publishing a task (requested -> matching) needs the Customer's
--          scope acknowledgement for that task;
--        * accepting a task, or making a counter-offer, needs the current
--          Doer Agreement accepted AND the Doer's acknowledgement of that
--          task's exact current scope (the work, at any price). Accepted
--          offers (0018) are checked too.
--   3. tasks.agreed_scope — a frozen snapshot of the task (type,
--      description, address, quantity, add-ons, price, payout) saved the
--      moment a Doer accepts. That snapshot is the record of what was
--      agreed. After acceptance the scope fields can only change through a
--      change request both sides accept in the app.
--   4. task_scope_changes — change requests and their answers, via RPCs.
--   5. incident_reports — the Report button (out-of-scope work, safety,
--      damage, prohibited task, ...), reviewed by admins.
--
-- Additive only: no existing column, policy or trigger is changed.
-- Existing tasks are unaffected; tasks already accepted get their scope
-- snapshot backfilled below.

-- ============================================================================
-- Versions — single source of truth for the database. src/lib/legal-content.ts
-- (identical in done, doer and doneadmin) mirrors them. Change all four in
-- the same commit; a new version makes everyone accept again.
-- ============================================================================

create or replace function current_terms_version() returns text
language sql immutable as $$ select '2026-11-29'::text $$;

create or replace function current_doer_agreement_version() returns text
language sql immutable as $$ select '2026-11-29'::text $$;

-- ============================================================================
-- legal_acceptances
-- ============================================================================

create table legal_acceptances (
  id uuid primary key default gen_random_uuid(),
  -- set null (not cascade) so the record survives an account deletion
  user_id uuid references profiles(id) on delete set null,
  document text not null
    check (document in ('customer_terms', 'doer_agreement', 'task_scope')),
  version text not null,
  context text not null
    check (context in (
      'signup', 'reaccept', 'task_post', 'task_accept',
      'scope_change_proposed', 'scope_change_accepted'
    )),
  task_id uuid references tasks(id) on delete set null,
  scope_hash text,
  scope_snapshot jsonb,
  ip_address text,
  user_agent text,
  accepted_at timestamptz not null default now(),
  constraint task_scope_rows_have_task check (
    document <> 'task_scope' or (scope_hash is not null and scope_snapshot is not null)
  )
);

create index legal_acceptances_user_idx on legal_acceptances (user_id, document, version);
create index legal_acceptances_task_idx on legal_acceptances (task_id, user_id, context);
create index legal_acceptances_recent_idx on legal_acceptances (accepted_at desc);

comment on table legal_acceptances is
  'Append-only record of every agreement a user accepted (Terms, Doer Agreement, a task''s exact scope). Evidence for disputes; never edited.';

-- Server sets the timestamp and the version; clients can't backdate or
-- pick a version they never saw.
create or replace function legal_acceptances_stamp()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.role() = 'service_role' then
    return new;
  end if;
  new.accepted_at := now();
  if new.document = 'customer_terms' then
    new.version := current_terms_version();
  elsif new.document = 'doer_agreement' then
    new.version := current_doer_agreement_version();
  end if;
  return new;
end;
$$;

create trigger legal_acceptances_stamp_trg
  before insert on legal_acceptances
  for each row execute function legal_acceptances_stamp();

-- Append-only. The only UPDATE allowed is the FK "on delete set null"
-- clearing user_id / task_id when an account or task is deleted. DELETE
-- only by the service role.
create or replace function legal_acceptances_append_only()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'DELETE' then
    if auth.role() = 'service_role' then
      return old;
    end if;
    raise exception 'legal acceptance records cannot be deleted';
  end if;

  if (to_jsonb(new) - 'user_id' - 'task_id') is distinct from (to_jsonb(old) - 'user_id' - 'task_id')
     or (new.user_id is not null and new.user_id is distinct from old.user_id)
     or (new.task_id is not null and new.task_id is distinct from old.task_id) then
    raise exception 'legal acceptance records cannot be changed';
  end if;
  return new;
end;
$$;

create trigger legal_acceptances_append_only_trg
  before update or delete on legal_acceptances
  for each row execute function legal_acceptances_append_only();

alter table legal_acceptances enable row level security;

create policy legal_acceptances_select on legal_acceptances for select
  using (user_id = auth.uid() or is_admin(auth.uid()));

-- Clients may only record their own Terms / Doer Agreement acceptance.
-- Task-scope rows are written by record_task_scope_acceptance() and the
-- scope-change RPCs, which compute the scope themselves.
create policy legal_acceptances_insert_own on legal_acceptances for insert
  with check (
    user_id = auth.uid()
    and document in ('customer_terms', 'doer_agreement')
    and context in ('signup', 'reaccept')
    and task_id is null
    and scope_hash is null
    and scope_snapshot is null
  );

create or replace function has_current_acceptance(uid uuid, p_document text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from legal_acceptances a
    where a.user_id = uid
      and a.document = p_document
      and a.version = case p_document
        when 'customer_terms' then current_terms_version()
        when 'doer_agreement' then current_doer_agreement_version()
      end
  );
$$;

-- Sign-up acceptance. Sign-up may need email confirmation, so there is no
-- session to insert with yet: the app passes the versions the person
-- ticked in the sign-up metadata and this records them when the auth user
-- is created. Runs after handle_new_user (trigger names sort
-- alphabetically: on_auth_user_created < on_auth_user_legal), so the
-- profiles row exists for the FK.
create or replace function record_signup_acceptances()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_ua text := left(v_meta ->> 'accepted_user_agent', 500);
begin
  if v_meta ->> 'accepted_terms_version' = current_terms_version() then
    insert into legal_acceptances (user_id, document, version, context, user_agent)
    values (new.id, 'customer_terms', current_terms_version(), 'signup', v_ua);
  end if;
  if v_meta ->> 'accepted_doer_agreement_version' = current_doer_agreement_version() then
    insert into legal_acceptances (user_id, document, version, context, user_agent)
    values (new.id, 'doer_agreement', current_doer_agreement_version(), 'signup', v_ua);
  end if;
  return new;
end;
$$;

create trigger on_auth_user_legal
  after insert on auth.users
  for each row execute function record_signup_acceptances();

-- ============================================================================
-- The task scope: what a Customer posts and a Doer agrees to
-- ============================================================================

create or replace function task_scope_snapshot(t tasks)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'title', t.title,
    'task_type', (select tt.name from task_types tt where tt.id = t.task_type_id),
    'description', coalesce(t.description, ''),
    'address', t.address,
    'zip_code', t.zip_code,
    'quantity', t.quantity,
    'unit_label', (select tt.unit_label from task_types tt where tt.id = t.task_type_id),
    'addons', coalesce((
      select jsonb_agg(a.name order by a.name)
      from task_type_addons a
      where a.id = any (t.selected_addon_ids)
    ), '[]'::jsonb),
    'price_cents', t.price_cents,
    'doer_payout_cents', t.doer_payout_cents,
    'currency', t.currency,
    'scheduled_at', t.scheduled_at
  );
$$;

-- The hash identifies the WORK (what, where, how much, when), not the price.
-- With offers and counter-offers (0018) the price can change between the
-- moment a Doer confirms the task and the moment a deal is struck, so the
-- price is kept in the snapshot as a record but left out of the hash.
create or replace function scope_hash(p_scope jsonb)
returns text
language sql
immutable
as $$ select md5((p_scope - 'price_cents' - 'doer_payout_cents' - 'currency')::text) $$;

alter table tasks add column agreed_scope jsonb;
alter table tasks add column agreed_scope_hash text;
alter table tasks add column agreed_scope_at timestamptz;
alter table tasks add column agreed_scope_version integer not null default 0;

comment on column tasks.agreed_scope is
  'Frozen copy of the task scope saved when a Doer accepted (and replaced only by a change request both sides accepted). The record of what was agreed. Server-set only.';
comment on column tasks.agreed_scope_version is
  '0 = not accepted yet; 1 = scope at acceptance; +1 per accepted change request.';

-- Backfill: tasks a Doer already accepted get their current scope frozen
-- now (the closest record available). Runs before the lock trigger exists.
update tasks t
set agreed_scope = task_scope_snapshot(t),
    agreed_scope_hash = scope_hash(task_scope_snapshot(t)),
    agreed_scope_at = now(),
    agreed_scope_version = 1
where t.doer_id is not null
  and t.status not in ('requested', 'matching', 'quoted', 'declined', 'expired');

-- A Customer (task_post) or a Doer about to accept (task_accept) confirms
-- the task's exact current scope. Returns the scope hash.
create or replace function record_task_scope_acceptance(
  p_task_id uuid,
  p_context text,
  p_user_agent text default null
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_task tasks;
  v_scope jsonb;
  v_version text;
begin
  if v_uid is null then
    raise exception 'sign in first';
  end if;

  select * into v_task from tasks where id = p_task_id;
  if not found then
    raise exception 'task not found';
  end if;

  if p_context = 'task_post' then
    if v_task.requester_id <> v_uid then
      raise exception 'only the Customer can confirm this task''s scope';
    end if;
    if not has_current_acceptance(v_uid, 'customer_terms') then
      raise exception 'accept the current Terms of Service first';
    end if;
    v_version := current_terms_version();
  elsif p_context = 'task_accept' then
    if v_task.status not in ('matching', 'quoted')
       or (v_task.doer_id is not null and v_task.doer_id <> v_uid) then
      raise exception 'this task is no longer open';
    end if;
    if not is_approved_doer(v_uid) then
      raise exception 'only an approved Doer can accept a task';
    end if;
    if not has_current_acceptance(v_uid, 'doer_agreement') then
      raise exception 'accept the current Doer Agreement first';
    end if;
    v_version := current_doer_agreement_version();
  else
    raise exception 'unknown context %', p_context;
  end if;

  v_scope := task_scope_snapshot(v_task);

  insert into legal_acceptances
    (user_id, document, version, context, task_id, scope_hash, scope_snapshot, user_agent)
  values
    (v_uid, 'task_scope', v_version, p_context, p_task_id, scope_hash(v_scope), v_scope, left(p_user_agent, 500));

  return scope_hash(v_scope);
end;
$$;

revoke all on function record_task_scope_acceptance(uuid, text, text) from public;
grant execute on function record_task_scope_acceptance(uuid, text, text) to authenticated;

-- Has this Doer confirmed the task's CURRENT scope? Used by the accept
-- check, the counter-offer check and the Doer apps (to show or skip the
-- "confirm the task" step).
create or replace function doer_has_scope_ack(p_task tasks, p_doer uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select p_doer is not null and exists (
    select 1 from legal_acceptances a
    where a.task_id = p_task.id
      and a.user_id = p_doer
      and a.document = 'task_scope'
      and a.context = 'task_accept'
      and a.scope_hash = scope_hash(task_scope_snapshot(p_task))
  );
$$;

revoke all on function doer_has_scope_ack(tasks, uuid) from public, anon, authenticated;

create or replace function has_task_scope_ack(p_task_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select doer_has_scope_ack(t, auth.uid()) from tasks t where t.id = p_task_id), false);
$$;

revoke all on function has_task_scope_ack(uuid) from public;
grant execute on function has_task_scope_ack(uuid) to authenticated;

-- ============================================================================
-- Enforcement on tasks
-- ============================================================================

-- Posting a task needs the current Terms of Service.
create or replace function tasks_require_terms_on_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.role() = 'service_role' or is_admin(auth.uid()) then
    return new;
  end if;
  if not has_current_acceptance(new.requester_id, 'customer_terms') then
    raise exception 'Accept the current Terms of Service before posting a task.'
      using errcode = 'P0001', hint = 'terms_required';
  end if;
  return new;
end;
$$;

create trigger tasks_require_terms_on_insert_trg
  before insert on tasks
  for each row execute function tasks_require_terms_on_insert();

-- Publishing needs the Customer's scope acknowledgement; accepting needs
-- the Doer Agreement plus the Doer's acknowledgement of THIS scope (any
-- time while the task was open, at any price), and freezes the Agreed Scope
-- with the final price. Checked for every caller (the first publish is a
-- system transition through the service role, so it can't be exempt),
-- except an admin / service-role hand assignment on the accept path; the
-- snapshot is still frozen for them.
create or replace function tasks_enforce_scope_on_status()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_scope jsonb;
  v_hash text;
  v_privileged boolean := auth.role() = 'service_role' or is_admin(auth.uid());
begin
  if new.status is not distinct from old.status then
    return new;
  end if;

  -- First publish: requested -> matching.
  if old.status = 'requested' and new.status = 'matching' then
    if not exists (
      select 1 from legal_acceptances a
      where a.task_id = new.id
        and a.user_id = new.requester_id
        and a.document = 'task_scope'
        and a.context = 'task_post'
    ) then
      raise exception 'The Customer has not confirmed this task''s scope and the prohibited-task rules.'
        using errcode = 'P0001', hint = 'scope_ack_required';
    end if;
  end if;

  -- Accept: freeze the Agreed Scope.
  if new.status = 'accepted' and old.status in ('matching', 'quoted') then
    v_scope := task_scope_snapshot(new);
    v_hash := scope_hash(v_scope);

    -- An accepted offer (0018) runs with raised rights, but it is still a
    -- Doer taking the job on agreed terms, so it is always checked. Only a
    -- hand assignment by an admin or the service role skips the check.
    if not v_privileged or new.agreed_offer_id is not null then
      if not has_current_acceptance(new.doer_id, 'doer_agreement') then
        raise exception 'The Doer needs to accept the current Doer Agreement before taking this task.'
          using errcode = 'P0001', hint = 'doer_agreement_required';
      end if;
      if not doer_has_scope_ack(new, new.doer_id) then
        if auth.uid() is not distinct from new.doer_id then
          raise exception 'Confirm the task''s details before accepting it. If the task changed, review it again.'
            using errcode = 'P0001', hint = 'scope_ack_required';
        else
          raise exception 'This Doer hasn''t confirmed the task as it is now, so it can''t be agreed yet. Ask them to review it again.'
            using errcode = 'P0001', hint = 'doer_scope_ack_required';
        end if;
      end if;
    end if;

    new.agreed_scope := v_scope;
    new.agreed_scope_hash := v_hash;
    new.agreed_scope_at := now();
    new.agreed_scope_version := 1;
  end if;

  -- Requeue (doer dropped / declined): the old agreement no longer applies.
  if new.status = 'matching' and old.status <> 'requested' then
    new.agreed_scope := null;
    new.agreed_scope_hash := null;
    new.agreed_scope_at := null;
    new.agreed_scope_version := 0;
  end if;

  return new;
end;
$$;

create trigger tasks_enforce_scope_on_status_trg
  before update of status on tasks
  for each row execute function tasks_enforce_scope_on_status();

-- After acceptance, the scope can only change through an accepted change
-- request, and the Agreed Scope columns are server-set only. The
-- scope-change RPC sets done.scope_write for its own transaction; clients
-- going through PostgREST can't set it.
create or replace function tasks_lock_scope_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.role() = 'service_role'
     or coalesce(current_setting('done.scope_write', true), '') = 'on' then
    return new;
  end if;

  if new.agreed_scope is distinct from old.agreed_scope
     or new.agreed_scope_hash is distinct from old.agreed_scope_hash
     or new.agreed_scope_at is distinct from old.agreed_scope_at
     or new.agreed_scope_version is distinct from old.agreed_scope_version then
    -- Allowed only when the status trigger above set them in this same
    -- statement (an accept or a requeue changes status).
    if new.status is not distinct from old.status then
      raise exception 'the Agreed Scope is server-set and cannot be written directly';
    end if;
  end if;

  if old.status not in ('requested', 'matching', 'quoted')
     and (new.title is distinct from old.title
       or new.description is distinct from old.description
       or new.address is distinct from old.address
       or new.zip_code is distinct from old.zip_code
       or new.quantity is distinct from old.quantity
       or new.selected_addon_ids is distinct from old.selected_addon_ids) then
    raise exception 'This task was already accepted. Send a change request in the app to change it.'
      using errcode = 'P0001', hint = 'use_change_request';
  end if;

  return new;
end;
$$;

-- Named to sort after tasks_enforce_scope_on_status_trg, so it sees the
-- snapshot that trigger set.
create trigger tasks_zz_lock_scope_fields_trg
  before update on tasks
  for each row execute function tasks_lock_scope_fields();

-- A Doer's counter-offer (0018) is a promise to do this exact task at that
-- price, so the Doer confirms the task first, the same as a direct accept.
create or replace function task_offers_require_scope_ack()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  t tasks;
begin
  if new.from_role <> 'doer' then
    return new;
  end if;
  select * into t from tasks where id = new.task_id;
  if not doer_has_scope_ack(t, new.doer_id) then
    raise exception 'Confirm the task''s details before making an offer. If the task changed, review it again.'
      using errcode = 'P0001', hint = 'scope_ack_required';
  end if;
  return new;
end;
$$;

create trigger task_offers_require_scope_ack_trg
  before insert on task_offers
  for each row execute function task_offers_require_scope_ack();

-- ============================================================================
-- task_scope_changes — both sides must agree, in the app
-- ============================================================================

create table task_scope_changes (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references tasks(id) on delete cascade,
  proposed_by uuid references profiles(id) on delete set null,
  proposer_role text not null check (proposer_role in ('requester', 'doer')),
  new_description text not null check (char_length(new_description) between 3 and 2000),
  reason text check (reason is null or char_length(reason) <= 500),
  status text not null default 'pending'
    check (status in ('pending', 'accepted', 'declined', 'withdrawn')),
  from_scope_version integer not null,
  proposed_scope jsonb not null,
  proposed_scope_hash text not null,
  responded_by uuid references profiles(id) on delete set null,
  responded_at timestamptz,
  created_at timestamptz not null default now()
);

create index task_scope_changes_task_idx on task_scope_changes (task_id, created_at desc);
-- one open change request per task at a time
create unique index task_scope_changes_one_pending on task_scope_changes (task_id)
  where status = 'pending';

alter table task_scope_changes enable row level security;

-- Read-only to the two parties and admins; all writes go through the
-- RPCs below (no insert/update/delete policies).
create policy task_scope_changes_select on task_scope_changes for select
  using (
    is_admin(auth.uid())
    or exists (
      select 1 from tasks t where t.id = task_id
      and (t.requester_id = auth.uid() or t.doer_id = auth.uid())
    )
  );

create or replace function scope_change_open_statuses()
returns task_status[]
language sql immutable as $$
  select array['accepted', 'scheduled', 'en_route', 'arrived', 'in_progress']::task_status[]
$$;

create or replace function propose_scope_change(
  p_task_id uuid,
  p_new_description text,
  p_reason text default null,
  p_user_agent text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_task tasks;
  v_role text;
  v_other uuid;
  v_scope jsonb;
  v_id uuid;
  v_desc text := btrim(coalesce(p_new_description, ''));
begin
  select * into v_task from tasks where id = p_task_id for update;
  if not found then
    raise exception 'task not found';
  end if;

  if v_uid = v_task.requester_id then
    v_role := 'requester'; v_other := v_task.doer_id;
  elsif v_uid = v_task.doer_id then
    v_role := 'doer'; v_other := v_task.requester_id;
  else
    raise exception 'only the Customer or the Doer on this task can request a change';
  end if;

  if not (v_task.status = any (scope_change_open_statuses())) then
    raise exception 'changes can only be requested while the task is accepted and not yet complete';
  end if;
  if v_desc = coalesce(v_task.description, '') then
    raise exception 'the new description is the same as the current one';
  end if;
  if exists (select 1 from task_scope_changes c where c.task_id = p_task_id and c.status = 'pending') then
    raise exception 'there is already a change request waiting for an answer';
  end if;

  v_scope := jsonb_set(coalesce(v_task.agreed_scope, task_scope_snapshot(v_task)), '{description}', to_jsonb(v_desc));

  insert into task_scope_changes
    (task_id, proposed_by, proposer_role, new_description, reason,
     from_scope_version, proposed_scope, proposed_scope_hash)
  values
    (p_task_id, v_uid, v_role, v_desc, nullif(btrim(coalesce(p_reason, '')), ''),
     v_task.agreed_scope_version, v_scope, scope_hash(v_scope))
  returning id into v_id;

  -- The proposer agrees to the proposed scope by sending it.
  insert into legal_acceptances
    (user_id, document, version, context, task_id, scope_hash, scope_snapshot, user_agent)
  values
    (v_uid, 'task_scope',
     case v_role when 'doer' then current_doer_agreement_version() else current_terms_version() end,
     'scope_change_proposed', p_task_id, scope_hash(v_scope), v_scope, left(p_user_agent, 500));

  if v_other is not null then
    insert into notifications (user_id, type, title, body, data)
    values (v_other, 'scope_change_requested', 'Change requested on your task',
            'Review the requested change. It only applies if you accept it.',
            jsonb_build_object('task_id', p_task_id, 'change_id', v_id));
  end if;

  return v_id;
end;
$$;

create or replace function respond_scope_change(
  p_change_id uuid,
  p_accept boolean,
  p_user_agent text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_change task_scope_changes;
  v_task tasks;
  v_role text;
  v_scope jsonb;
begin
  select * into v_change from task_scope_changes where id = p_change_id for update;
  if not found or v_change.status <> 'pending' then
    raise exception 'this change request is no longer open';
  end if;

  select * into v_task from tasks where id = v_change.task_id for update;

  -- Withdraw: the proposer takes it back.
  if v_uid = v_change.proposed_by and not p_accept then
    update task_scope_changes
      set status = 'withdrawn', responded_by = v_uid, responded_at = now()
      where id = p_change_id;
    return;
  end if;

  if v_uid = v_task.requester_id and v_change.proposer_role = 'doer' then
    v_role := 'requester';
  elsif v_uid = v_task.doer_id and v_change.proposer_role = 'requester' then
    v_role := 'doer';
  else
    raise exception 'only the other person on this task can answer this change request';
  end if;

  if not p_accept then
    update task_scope_changes
      set status = 'declined', responded_by = v_uid, responded_at = now()
      where id = p_change_id;
    insert into notifications (user_id, type, title, body, data)
    values (v_change.proposed_by, 'scope_change_declined', 'Change request declined',
            'The task stays as originally agreed.',
            jsonb_build_object('task_id', v_task.id, 'change_id', p_change_id));
    return;
  end if;

  if not (v_task.status = any (scope_change_open_statuses())) then
    raise exception 'this task can no longer be changed';
  end if;
  if v_task.agreed_scope_version <> v_change.from_scope_version then
    raise exception 'the task changed since this request was sent; ask for a new change request';
  end if;

  perform set_config('done.scope_write', 'on', true);

  update tasks set description = v_change.new_description where id = v_task.id
    returning * into v_task;

  v_scope := task_scope_snapshot(v_task);
  update tasks
    set agreed_scope = v_scope,
        agreed_scope_hash = scope_hash(v_scope),
        agreed_scope_at = now(),
        agreed_scope_version = agreed_scope_version + 1
    where id = v_task.id;

  perform set_config('done.scope_write', 'off', true);

  update task_scope_changes
    set status = 'accepted', responded_by = v_uid, responded_at = now()
    where id = p_change_id;

  insert into legal_acceptances
    (user_id, document, version, context, task_id, scope_hash, scope_snapshot, user_agent)
  values
    (v_uid, 'task_scope',
     case v_role when 'doer' then current_doer_agreement_version() else current_terms_version() end,
     'scope_change_accepted', v_task.id, scope_hash(v_scope), v_scope, left(p_user_agent, 500));

  insert into notifications (user_id, type, title, body, data)
  values (v_change.proposed_by, 'scope_change_accepted', 'Change request accepted',
          'The task''s Agreed Scope now includes your change.',
          jsonb_build_object('task_id', v_task.id, 'change_id', p_change_id));
end;
$$;

revoke all on function propose_scope_change(uuid, text, text, text) from public;
revoke all on function respond_scope_change(uuid, boolean, text) from public;
grant execute on function propose_scope_change(uuid, text, text, text) to authenticated;
grant execute on function respond_scope_change(uuid, boolean, text) to authenticated;

-- ============================================================================
-- incident_reports — the Report button
-- ============================================================================

create table incident_reports (
  id uuid primary key default gen_random_uuid(),
  task_id uuid references tasks(id) on delete set null,
  reporter_id uuid references profiles(id) on delete set null,
  reporter_role text not null default 'other'
    check (reporter_role in ('requester', 'doer', 'other')),
  category text not null check (category in (
    'out_of_scope', 'safety', 'injury', 'property_damage', 'theft',
    'harassment', 'prohibited_task', 'off_platform_payment', 'other'
  )),
  description text not null check (char_length(description) between 10 and 4000),
  status text not null default 'open' check (status in ('open', 'reviewing', 'resolved')),
  admin_note text,
  resolved_by uuid references profiles(id) on delete set null,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index incident_reports_status_idx on incident_reports (status, created_at desc);
create index incident_reports_task_idx on incident_reports (task_id);

create trigger incident_reports_set_updated_at before update on incident_reports
  for each row execute function set_updated_at();

-- Reporter fields are server-set: reporter is always the caller, role is
-- derived from the task, status starts open.
create or replace function incident_reports_stamp()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_task tasks;
begin
  if auth.role() = 'service_role' then
    return new;
  end if;
  new.reporter_id := auth.uid();
  new.status := 'open';
  new.admin_note := null;
  new.resolved_by := null;
  new.resolved_at := null;
  new.created_at := now();
  new.reporter_role := 'other';
  if new.task_id is not null then
    select * into v_task from tasks where id = new.task_id;
    if v_task.requester_id = auth.uid() then
      new.reporter_role := 'requester';
    elsif v_task.doer_id = auth.uid() then
      new.reporter_role := 'doer';
    end if;
  end if;
  return new;
end;
$$;

create trigger incident_reports_stamp_trg
  before insert on incident_reports
  for each row execute function incident_reports_stamp();

-- Only admins change a report, and only its review fields.
create or replace function incident_reports_lock()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.role() = 'service_role' then
    return new;
  end if;
  if not is_admin(auth.uid()) then
    raise exception 'only an admin can update a report';
  end if;
  if new.task_id is distinct from old.task_id
     or new.reporter_id is distinct from old.reporter_id
     or new.reporter_role is distinct from old.reporter_role
     or new.category is distinct from old.category
     or new.description is distinct from old.description
     or new.created_at is distinct from old.created_at then
    raise exception 'a report''s own content cannot be changed';
  end if;
  if new.status = 'resolved' and old.status <> 'resolved' then
    new.resolved_by := auth.uid();
    new.resolved_at := now();
  end if;
  return new;
end;
$$;

create trigger incident_reports_lock_trg
  before update on incident_reports
  for each row execute function incident_reports_lock();

alter table incident_reports enable row level security;

create policy incident_reports_select on incident_reports for select
  using (reporter_id = auth.uid() or is_admin(auth.uid()));

create policy incident_reports_insert on incident_reports for insert
  with check (
    auth.uid() is not null
    and (
      task_id is null
      or exists (
        select 1 from tasks t where t.id = task_id
        and (
          t.requester_id = auth.uid()
          or t.doer_id = auth.uid()
          -- an approved Doer may report an open task they can see in the pool
          -- (for example a prohibited task) without accepting it
          or (t.doer_id is null and t.status in ('matching', 'quoted') and is_approved_doer(auth.uid()))
        )
      )
    )
  );

create policy incident_reports_admin_update on incident_reports for update
  using (is_admin(auth.uid()))
  with check (is_admin(auth.uid()));

-- ============================================================================
-- Realtime: the other party sees a change request without refreshing.
-- ============================================================================

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table task_scope_changes;
  end if;
end;
$$;
