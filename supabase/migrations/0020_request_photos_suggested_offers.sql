-- Seamless posting (Nov 30):
--   1. Customers can attach up to 5 photos when they post a task, so they
--      don't have to type a long description.
--   2. suggested_offers(): the typical agreed price per task type, so the
--      offer box can start at a fair number ("Most people offer $45").
--
-- Photos live in a private bucket at request-photos/{requester_id}/{file}.
-- The task stores the paths. Anyone who can see the task under tasks RLS
-- (its Customer, its Doer, approved Doers while it's open, admins) can read
-- its photos, because the storage policy below checks the task with the
-- reader's own RLS.

-- ---------------------------------------------------------------------------
-- tasks.request_photo_paths
-- ---------------------------------------------------------------------------
alter table tasks
  add column if not exists request_photo_paths text[] not null default '{}';

alter table tasks
  drop constraint if exists request_photo_paths_max;
alter table tasks
  add constraint request_photo_paths_max check (cardinality(request_photo_paths) <= 5);

comment on column tasks.request_photo_paths is
  'Photos the Customer attached when posting (request-photos bucket). Each path must sit in the Customer''s own folder.';

-- A Customer can only attach their own uploads. Without this, a Customer
-- could put someone else's photo path on their task and then read it
-- through the select policy below.
create or replace function tasks_check_request_photos()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  p text;
begin
  foreach p in array coalesce(new.request_photo_paths, '{}'::text[]) loop
    if p is null
       or split_part(p, '/', 1) <> new.requester_id::text
       or p !~ '^[0-9a-f-]{36}/[A-Za-z0-9_-]{1,80}\.(jpg|jpeg|png|webp|heic)$' then
      raise exception 'Photos must be ones you uploaded.';
    end if;
  end loop;
  return new;
end;
$$;

drop trigger if exists tasks_check_request_photos_trg on tasks;
create trigger tasks_check_request_photos_trg
  before insert or update of request_photo_paths, requester_id on tasks
  for each row execute function tasks_check_request_photos();

-- ---------------------------------------------------------------------------
-- request-photos bucket
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'request-photos', 'request-photos', false, 10485760,
  array['image/jpeg', 'image/png', 'image/webp', 'image/heic']
)
on conflict (id) do nothing;

drop policy if exists request_photos_insert on storage.objects;
create policy request_photos_insert on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'request-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists request_photos_select on storage.objects;
create policy request_photos_select on storage.objects for select
  to authenticated
  using (
    bucket_id = 'request-photos'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or is_admin(auth.uid())
      -- tasks RLS applies here, so this is true only for tasks the reader
      -- may already see.
      or exists (
        select 1 from tasks t
        where storage.objects.name = any (t.request_photo_paths)
      )
    )
  );

drop policy if exists request_photos_delete on storage.objects;
create policy request_photos_delete on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'request-photos'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or is_admin(auth.uid())
    )
  );

-- ---------------------------------------------------------------------------
-- suggested_offers(): median agreed price of recent offer-priced tasks per
-- task type. Only types with at least 5 such tasks are returned, so no
-- single person's price can be read back. Types without enough history get
-- an estimate in the app from the task type's own prices.
-- ---------------------------------------------------------------------------
create or replace function suggested_offers()
returns table (task_type_id uuid, suggested_cents integer, sample_size integer)
language sql
stable
security definer
set search_path = public
as $$
  with recent as (
    select t.task_type_id, t.price_cents,
           row_number() over (partition by t.task_type_id order by t.created_at desc) as rn
    from tasks t
    where t.offer_cents is not null
      and t.price_cents > 0
      and t.status in (
        'accepted', 'scheduled', 'en_route', 'arrived', 'in_progress',
        'completed', 'payout_pending', 'payout_completed'
      )
  )
  select task_type_id,
         (percentile_disc(0.5) within group (order by price_cents))::integer,
         count(*)::integer
  from recent
  where rn <= 50
  group by task_type_id
  having count(*) >= 5;
$$;

revoke all on function suggested_offers() from public;
grant execute on function suggested_offers() to anon, authenticated, service_role;
