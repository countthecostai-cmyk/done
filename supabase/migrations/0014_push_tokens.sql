-- ============================================================================
-- 0014 PUSH TOKENS — phone push alerts for the Done and Doer iPhone apps.
-- One row per device (Expo push token). Users can read and remove only their own rows;
-- notify() reads them with the service role to send alerts. Additive only.
-- ============================================================================

create table if not exists push_tokens (
  token text primary key,
  user_id uuid not null references profiles(id) on delete cascade,
  platform text not null default 'ios',
  app text not null check (app in ('done', 'doer')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists push_tokens_user_idx on push_tokens (user_id);

alter table push_tokens enable row level security;

drop policy if exists push_tokens_select_own on push_tokens;
create policy push_tokens_select_own on push_tokens
  for select using (user_id = auth.uid());

-- Inserts/updates go through the server (service role) after it checks
-- who is signed in, so a token can move to whoever signs in on that phone.

drop policy if exists push_tokens_delete_own on push_tokens;
create policy push_tokens_delete_own on push_tokens
  for delete using (user_id = auth.uid());
