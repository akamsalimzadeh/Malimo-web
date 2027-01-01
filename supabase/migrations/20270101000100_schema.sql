-- Malimo platform: initial schema
-- Derived from the mobile app data model (daily financial records in tomans).
-- Money is stored as integer bigint tomans. Never store money as floating point.

create extension if not exists pgcrypto;

-- Private schema. It is not exposed through the Data API.
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Accounts
-- ---------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (display_name is null or char_length(display_name) <= 120),
  -- Trusted server-side activity time, updated only by the touch_activity function.
  last_activity_at timestamptz not null default now(),
  lifecycle_state text not null default 'active'
    check (lifecycle_state in ('active', 'warning_sent', 'deletion_pending', 'deletion_cancelled')),
  warning_sent_at timestamptz,
  scheduled_deletion_at timestamptz,
  suspended_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index profiles_lifecycle_activity_idx
  on public.profiles (lifecycle_state, last_activity_at);

-- Admin users are assigned only on the server with the service role.
-- Never derive admin status from user-editable metadata.
create table public.admin_users (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

-- Lifecycle and notification events. No OTPs, tokens or financial data here.
-- user_id has no foreign key on purpose: the audit trail must survive deletion.
create table public.account_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  event_type text not null check (event_type in (
    'warning_sent', 'warning_failed', 'deletion_scheduled', 'deletion_cancelled',
    'account_deleted', 'reactivation_confirmation', 'cleanup_failed'
  )),
  channel text check (channel in ('sms', 'email')),
  status text not null check (status in ('ok', 'failed', 'skipped')),
  detail text,
  created_at timestamptz not null default now()
);

create index account_events_user_created_idx on public.account_events (user_id, created_at desc);
create index account_events_created_idx on public.account_events (created_at desc);

create table public.admin_audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid not null,
  action text not null check (action in ('suspend_user', 'reactivate_user', 'delete_user', 'grant_admin', 'revoke_admin')),
  target_user_id uuid,
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index admin_audit_logs_created_idx on public.admin_audit_logs (created_at desc);

-- Delivery log for the SMS hook and lifecycle warnings. Masked phone only.
create table public.sms_delivery_logs (
  id uuid primary key default gen_random_uuid(),
  purpose text not null check (purpose in ('otp', 'inactivity_warning')),
  phone_masked text not null,
  status text not null check (status in ('sent', 'failed')),
  provider_status integer,
  created_at timestamptz not null default now()
);

create index sms_delivery_logs_created_idx on public.sms_delivery_logs (created_at desc);

-- ---------------------------------------------------------------------------
-- Financial records (registered users only; source: mobile Entry model)
-- ---------------------------------------------------------------------------

create table public.entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  entry_date date not null check (entry_date between date '1900-01-01' and date '2500-12-31'),
  shop_rent bigint not null default 0 check (shop_rent between 0 and 9007199254740991),
  home_rent bigint not null default 0 check (home_rent between 0 and 9007199254740991),
  gas bigint not null default 0 check (gas between 0 and 9007199254740991),
  water bigint not null default 0 check (water between 0 and 9007199254740991),
  electricity bigint not null default 0 check (electricity between 0 and 9007199254740991),
  external_amount bigint not null default 0 check (external_amount between 0 and 9007199254740991),
  version integer not null default 1 check (version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, entry_date)
);

create index entries_user_date_idx on public.entries (user_id, entry_date desc);
-- Full replica identity lets Realtime apply row-level security to deletes too.
alter table public.entries replica identity full;

create table public.entry_installments (
  entry_id uuid not null references public.entries (id) on delete cascade,
  position integer not null check (position >= 0),
  amount bigint not null check (amount between 0 and 9007199254740991),
  primary key (entry_id, position)
);

create table public.entry_home_expenses (
  entry_id uuid not null references public.entries (id) on delete cascade,
  position integer not null check (position >= 0),
  amount bigint not null check (amount between 0 and 9007199254740991),
  primary key (entry_id, position)
);

create table public.shop_expense_items (
  entry_id uuid not null references public.entries (id) on delete cascade,
  position integer not null check (position >= 0),
  name text not null default '' check (char_length(name) <= 200),
  unit_price bigint not null default 0 check (unit_price between 0 and 9007199254740991),
  quantity bigint not null default 1 check (quantity between 0 and 9007199254740991),
  amount bigint not null default 0 check (amount between 0 and 9007199254740991),
  primary key (entry_id, position)
);

create table public.profit_items (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null references public.entries (id) on delete cascade,
  position integer not null check (position >= 0),
  customer_family text not null default '' check (char_length(customer_family) <= 200),
  included boolean not null default true,
  unique (entry_id, position)
);

create table public.profit_products (
  id uuid primary key default gen_random_uuid(),
  profit_item_id uuid not null references public.profit_items (id) on delete cascade,
  position integer not null check (position >= 0),
  name text not null default '' check (char_length(name) <= 200),
  quantity bigint not null default 1 check (quantity between 0 and 9007199254740991),
  unit_price bigint not null default 0 check (unit_price between 0 and 9007199254740991),
  unique (profit_item_id, position)
);

-- ---------------------------------------------------------------------------
-- Row-level security
-- Clients can only SELECT their own rows. All writes go through the
-- ownership-checked database functions in 20270101000200_functions.sql.
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.admin_users enable row level security;
alter table public.account_events enable row level security;
alter table public.admin_audit_logs enable row level security;
alter table public.sms_delivery_logs enable row level security;
alter table public.entries enable row level security;
alter table public.entry_installments enable row level security;
alter table public.entry_home_expenses enable row level security;
alter table public.shop_expense_items enable row level security;
alter table public.profit_items enable row level security;
alter table public.profit_products enable row level security;

create policy "profiles_select_own"
  on public.profiles for select
  to authenticated
  using ((select auth.uid()) = id);

create policy "admin_users_select_own"
  on public.admin_users for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "entries_select_own"
  on public.entries for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "entry_installments_select_own"
  on public.entry_installments for select
  to authenticated
  using (exists (
    select 1 from public.entries e
    where e.id = entry_id and e.user_id = (select auth.uid())
  ));

create policy "entry_home_expenses_select_own"
  on public.entry_home_expenses for select
  to authenticated
  using (exists (
    select 1 from public.entries e
    where e.id = entry_id and e.user_id = (select auth.uid())
  ));

create policy "shop_expense_items_select_own"
  on public.shop_expense_items for select
  to authenticated
  using (exists (
    select 1 from public.entries e
    where e.id = entry_id and e.user_id = (select auth.uid())
  ));

create policy "profit_items_select_own"
  on public.profit_items for select
  to authenticated
  using (exists (
    select 1 from public.entries e
    where e.id = entry_id and e.user_id = (select auth.uid())
  ));

create policy "profit_products_select_own"
  on public.profit_products for select
  to authenticated
  using (exists (
    select 1
    from public.profit_items p
    join public.entries e on e.id = p.entry_id
    where p.id = profit_item_id and e.user_id = (select auth.uid())
  ));

-- account_events, admin_audit_logs and sms_delivery_logs have RLS enabled
-- with no policies: only the service role (server-side) can use them.

-- ---------------------------------------------------------------------------
-- Grants (Data API access is separate from RLS)
-- ---------------------------------------------------------------------------

revoke all on public.profiles, public.admin_users, public.account_events,
  public.admin_audit_logs, public.sms_delivery_logs, public.entries,
  public.entry_installments, public.entry_home_expenses, public.shop_expense_items,
  public.profit_items, public.profit_products
  from anon, authenticated;

grant select on public.profiles, public.admin_users, public.entries,
  public.entry_installments, public.entry_home_expenses, public.shop_expense_items,
  public.profit_items, public.profit_products
  to authenticated;

grant all on public.profiles, public.admin_users, public.account_events,
  public.admin_audit_logs, public.sms_delivery_logs, public.entries,
  public.entry_installments, public.entry_home_expenses, public.shop_expense_items,
  public.profit_items, public.profit_products
  to service_role;

-- ---------------------------------------------------------------------------
-- Profile creation for every new Auth user
-- ---------------------------------------------------------------------------

create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id) on conflict (id) do nothing;
  return new;
end;
$$;

revoke all on function private.handle_new_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

insert into public.profiles (id)
select id from auth.users
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- Realtime: publish entry changes (clients subscribe with RLS applied)
-- ---------------------------------------------------------------------------

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'entries'
     ) then
    alter publication supabase_realtime add table public.entries;
  end if;
end
$$;
