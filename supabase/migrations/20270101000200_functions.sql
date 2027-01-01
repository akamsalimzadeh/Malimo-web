-- Malimo platform: functions
-- Every write goes through an ownership-checked function. The public wrappers
-- call security-definer functions in the private (non-exposed) schema.

-- ---------------------------------------------------------------------------
-- Validation helpers
-- ---------------------------------------------------------------------------

create or replace function private.require_amount(value jsonb)
returns bigint
language plpgsql
immutable
set search_path = ''
as $$
declare
  n numeric;
begin
  if value is null or jsonb_typeof(value) <> 'number' then
    raise exception 'invalid_amount' using errcode = '22023';
  end if;
  n := (value #>> '{}')::numeric;
  if n <> trunc(n) or n < 0 or n > 9007199254740991 then
    raise exception 'invalid_amount' using errcode = '22023';
  end if;
  return n::bigint;
end;
$$;

create or replace function private.require_text(value jsonb, max_len integer)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  s text;
begin
  if value is null or jsonb_typeof(value) <> 'string' then
    raise exception 'invalid_text' using errcode = '22023';
  end if;
  s := value #>> '{}';
  if char_length(s) > max_len then
    raise exception 'invalid_text' using errcode = '22023';
  end if;
  return s;
end;
$$;

-- ---------------------------------------------------------------------------
-- Insert or update one entry with all child rows.
-- p_force = false: p_expected_version must equal the current version
-- (null means "must not exist"). A mismatch raises 'version_conflict'.
-- p_force = true is used only by the idempotent migration function.
-- ---------------------------------------------------------------------------

create or replace function private.apply_entry(
  p_user_id uuid,
  p_date date,
  p_payload jsonb,
  p_expected_version integer,
  p_force boolean
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_existing public.entries%rowtype;
  v_id uuid;
  v_version integer;
  v_shop_rent bigint;
  v_home_rent bigint;
  v_gas bigint;
  v_water bigint;
  v_electricity bigint;
  v_external bigint;
  v_item jsonb;
  v_product jsonb;
  v_idx integer;
  v_pidx integer;
  v_amount bigint;
  v_unit_price bigint;
  v_quantity bigint;
  v_total numeric;
  v_profit_id uuid;
  v_name text;
  v_customer text;
  v_included boolean;
  v_products jsonb;
begin
  if auth.uid() is null or p_user_id is null or p_user_id <> auth.uid() then
    raise exception 'not_authorized' using errcode = '42501';
  end if;
  if p_date is null or p_date < date '1900-01-01' or p_date > date '2500-12-31' then
    raise exception 'invalid_date' using errcode = '22007';
  end if;
  if p_payload is null or jsonb_typeof(p_payload) <> 'object'
     or jsonb_typeof(p_payload -> 'installments') is distinct from 'array'
     or jsonb_typeof(p_payload -> 'home') is distinct from 'array'
     or jsonb_typeof(p_payload -> 'shopExpense') is distinct from 'array'
     or jsonb_typeof(p_payload -> 'profit') is distinct from 'array' then
    raise exception 'invalid_payload' using errcode = '22023';
  end if;
  if jsonb_array_length(p_payload -> 'installments') > 1000
     or jsonb_array_length(p_payload -> 'home') > 1000
     or jsonb_array_length(p_payload -> 'shopExpense') > 1000
     or jsonb_array_length(p_payload -> 'profit') > 1000 then
    raise exception 'invalid_payload' using errcode = '22023';
  end if;

  v_shop_rent := private.require_amount(p_payload -> 'shopRent');
  v_home_rent := private.require_amount(p_payload -> 'homeRent');
  v_gas := private.require_amount(p_payload -> 'gas');
  v_water := private.require_amount(p_payload -> 'water');
  v_electricity := private.require_amount(p_payload -> 'electricity');
  v_external := private.require_amount(p_payload -> 'external');

  select * into v_existing
  from public.entries
  where user_id = p_user_id and entry_date = p_date
  for update;

  if found then
    if not p_force and p_expected_version is distinct from v_existing.version then
      raise exception 'version_conflict' using errcode = '40001';
    end if;
    v_version := v_existing.version + 1;
    update public.entries set
      shop_rent = v_shop_rent,
      home_rent = v_home_rent,
      gas = v_gas,
      water = v_water,
      electricity = v_electricity,
      external_amount = v_external,
      version = v_version,
      updated_at = now()
    where id = v_existing.id;
    v_id := v_existing.id;
    delete from public.entry_installments where entry_id = v_id;
    delete from public.entry_home_expenses where entry_id = v_id;
    delete from public.shop_expense_items where entry_id = v_id;
    delete from public.profit_items where entry_id = v_id;
  else
    if not p_force and p_expected_version is not null then
      raise exception 'version_conflict' using errcode = '40001';
    end if;
    v_version := 1;
    insert into public.entries (
      user_id, entry_date, shop_rent, home_rent, gas, water, electricity, external_amount, version
    ) values (
      p_user_id, p_date, v_shop_rent, v_home_rent, v_gas, v_water, v_electricity, v_external, v_version
    ) returning id into v_id;
  end if;

  for v_item, v_idx in
    select t.value, (t.ord - 1)::integer
    from jsonb_array_elements(p_payload -> 'installments') with ordinality as t(value, ord)
  loop
    insert into public.entry_installments (entry_id, position, amount)
    values (v_id, v_idx, private.require_amount(v_item));
  end loop;

  for v_item, v_idx in
    select t.value, (t.ord - 1)::integer
    from jsonb_array_elements(p_payload -> 'home') with ordinality as t(value, ord)
  loop
    insert into public.entry_home_expenses (entry_id, position, amount)
    values (v_id, v_idx, private.require_amount(v_item));
  end loop;

  for v_item, v_idx in
    select t.value, (t.ord - 1)::integer
    from jsonb_array_elements(p_payload -> 'shopExpense') with ordinality as t(value, ord)
  loop
    if jsonb_typeof(v_item) <> 'object' then
      raise exception 'invalid_payload' using errcode = '22023';
    end if;
    v_name := private.require_text(v_item -> 'name', 200);
    v_unit_price := private.require_amount(v_item -> 'unitPrice');
    v_quantity := private.require_amount(v_item -> 'quantity');
    if v_unit_price > 0 and v_quantity > 9007199254740991 / v_unit_price then
      raise exception 'invalid_amount' using errcode = '22023';
    end if;
    v_amount := v_unit_price * v_quantity;
    insert into public.shop_expense_items (entry_id, position, name, unit_price, quantity, amount)
    values (v_id, v_idx, v_name, v_unit_price, v_quantity, v_amount);
  end loop;

  for v_item, v_idx in
    select t.value, (t.ord - 1)::integer
    from jsonb_array_elements(p_payload -> 'profit') with ordinality as t(value, ord)
  loop
    if jsonb_typeof(v_item) <> 'object' then
      raise exception 'invalid_payload' using errcode = '22023';
    end if;
    v_customer := private.require_text(v_item -> 'customerFamily', 200);
    if jsonb_typeof(v_item -> 'included') is distinct from 'boolean' then
      raise exception 'invalid_payload' using errcode = '22023';
    end if;
    v_included := (v_item ->> 'included')::boolean;
    v_products := v_item -> 'products';
    if jsonb_typeof(v_products) is distinct from 'array'
       or jsonb_array_length(v_products) > 1000 then
      raise exception 'invalid_payload' using errcode = '22023';
    end if;

    insert into public.profit_items (entry_id, position, customer_family, included)
    values (v_id, v_idx, v_customer, v_included)
    returning id into v_profit_id;

    v_total := 0;
    for v_product, v_pidx in
      select t.value, (t.ord - 1)::integer
      from jsonb_array_elements(v_products) with ordinality as t(value, ord)
    loop
      if jsonb_typeof(v_product) <> 'object' then
        raise exception 'invalid_payload' using errcode = '22023';
      end if;
      v_name := private.require_text(v_product -> 'name', 200);
      v_unit_price := private.require_amount(v_product -> 'unitPrice');
      v_quantity := private.require_amount(v_product -> 'quantity');
      if v_unit_price > 0 and v_quantity > 9007199254740991 / v_unit_price then
        raise exception 'invalid_amount' using errcode = '22023';
      end if;
      v_total := v_total + (v_unit_price * v_quantity);
      if v_total > 9007199254740991 then
        raise exception 'invalid_amount' using errcode = '22023';
      end if;
      insert into public.profit_products (profit_item_id, position, name, quantity, unit_price)
      values (v_profit_id, v_pidx, v_name, v_quantity, v_unit_price);
    end loop;
  end loop;

  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- JSON shape shared by mobile and web clients.
-- Only returns rows that belong to the calling user.
-- ---------------------------------------------------------------------------

create or replace function private.entry_json(p_entry_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', e.id,
    'date', to_char(e.entry_date, 'YYYY-MM-DD'),
    'version', e.version,
    'updatedAt', e.updated_at,
    'installments', coalesce((
      select jsonb_agg(i.amount order by i.position)
      from public.entry_installments i where i.entry_id = e.id
    ), '[]'::jsonb),
    'home', coalesce((
      select jsonb_agg(h.amount order by h.position)
      from public.entry_home_expenses h where h.entry_id = e.id
    ), '[]'::jsonb),
    'shopExpense', coalesce((
      select jsonb_agg(jsonb_build_object(
        'name', s.name, 'unitPrice', s.unit_price, 'quantity', s.quantity, 'amount', s.amount
      ) order by s.position)
      from public.shop_expense_items s where s.entry_id = e.id
    ), '[]'::jsonb),
    'shopRent', e.shop_rent,
    'homeRent', e.home_rent,
    'gas', e.gas,
    'water', e.water,
    'electricity', e.electricity,
    'profit', coalesce((
      select jsonb_agg(jsonb_build_object(
        'customerFamily', p.customer_family,
        'included', p.included,
        'amount', coalesce((
          select sum(pp.unit_price * pp.quantity)
          from public.profit_products pp where pp.profit_item_id = p.id
        ), 0),
        'products', coalesce((
          select jsonb_agg(jsonb_build_object(
            'name', pp.name, 'quantity', pp.quantity, 'unitPrice', pp.unit_price
          ) order by pp.position)
          from public.profit_products pp where pp.profit_item_id = p.id
        ), '[]'::jsonb)
      ) order by p.position)
      from public.profit_items p where p.entry_id = e.id
    ), '[]'::jsonb),
    'external', e.external_amount
  )
  from public.entries e
  where e.id = p_entry_id
    and e.user_id = (select auth.uid());
$$;

-- ---------------------------------------------------------------------------
-- Public RPCs
-- ---------------------------------------------------------------------------

create or replace function public.save_entry(
  p_date date,
  p_payload jsonb,
  p_expected_version integer default null
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_expected_version is not null and p_expected_version < 1 then
    raise exception 'invalid_version' using errcode = '22023';
  end if;
  v_id := private.apply_entry(v_uid, p_date, p_payload, p_expected_version, false);
  return private.entry_json(v_id);
end;
$$;

-- Security definer is required because clients have no DELETE grant.
-- Ownership is enforced with auth.uid() inside the function.
create or replace function public.delete_entry(
  p_entry_date date,
  p_expected_version integer default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_existing public.entries%rowtype;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  select * into v_existing
  from public.entries
  where user_id = v_uid and entry_date = p_entry_date
  for update;
  if not found then
    return jsonb_build_object('deleted', false);
  end if;
  if p_expected_version is not null and p_expected_version <> v_existing.version then
    raise exception 'version_conflict' using errcode = '40001';
  end if;
  delete from public.entries where id = v_existing.id;
  return jsonb_build_object('deleted', true, 'date', to_char(p_entry_date, 'YYYY-MM-DD'));
end;
$$;

-- Idempotent guest-to-cloud migration.
-- missing_only: adds dates not already in the cloud account (default, safe).
-- replace_all: replaces cloud entries that share a date with the guest entry.
-- Both modes never create duplicate rows because of the (user_id, entry_date)
-- unique constraint.
create or replace function public.migrate_guest_entries(
  p_entries jsonb,
  p_mode text default 'missing_only'
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_item jsonb;
  v_date_text text;
  v_date date;
  v_existing_id uuid;
  v_received integer;
  v_migrated integer := 0;
  v_skipped integer := 0;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_mode is null or p_mode not in ('missing_only', 'replace_all') then
    raise exception 'invalid_mode' using errcode = '22023';
  end if;
  if p_entries is null or jsonb_typeof(p_entries) <> 'array' then
    raise exception 'invalid_payload' using errcode = '22023';
  end if;
  if jsonb_array_length(p_entries) > 50000 then
    raise exception 'invalid_payload' using errcode = '22023';
  end if;
  v_received := jsonb_array_length(p_entries);

  for v_item in select value from jsonb_array_elements(p_entries) loop
    if jsonb_typeof(v_item) <> 'object' then
      raise exception 'invalid_payload' using errcode = '22023';
    end if;
    v_date_text := v_item ->> 'date';
    if v_date_text is null or v_date_text !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
      raise exception 'invalid_date' using errcode = '22007';
    end if;
    v_date := v_date_text::date;

    select id into v_existing_id
    from public.entries
    where user_id = v_uid and entry_date = v_date;

    if v_existing_id is not null and p_mode = 'missing_only' then
      v_skipped := v_skipped + 1;
      continue;
    end if;

    perform private.apply_entry(v_uid, v_date, v_item, null, true);
    v_migrated := v_migrated + 1;
  end loop;

  return jsonb_build_object(
    'received', v_received,
    'migrated', v_migrated,
    'skipped', v_skipped,
    'cloudCount', (select count(*) from public.entries where user_id = v_uid)
  );
end;
$$;

-- Trusted activity time. Server clock only. Throttled to one write per 5
-- minutes unless the account is pending deletion, in which case signing in
-- cancels the deletion immediately.
create or replace function private.touch_activity_for(p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile public.profiles%rowtype;
  v_now timestamptz := now();
  v_cancelled boolean := false;
begin
  if (select auth.uid()) is null or p_user is null or p_user <> (select auth.uid()) then
    raise exception 'not_authorized' using errcode = '42501';
  end if;

  select * into v_profile from public.profiles where id = p_user for update;
  if not found then
    insert into public.profiles (id, last_activity_at) values (p_user, v_now);
    return;
  end if;

  if v_profile.suspended_at is not null then
    raise exception 'account_suspended' using errcode = '42501';
  end if;

  if v_profile.lifecycle_state in ('warning_sent', 'deletion_pending', 'deletion_cancelled') then
    v_cancelled := true;
  end if;

  if v_cancelled or v_profile.last_activity_at <= v_now - interval '5 minutes' then
    update public.profiles set
      last_activity_at = v_now,
      updated_at = v_now,
      lifecycle_state = 'active',
      warning_sent_at = case when v_cancelled then null else warning_sent_at end,
      scheduled_deletion_at = case when v_cancelled then null else scheduled_deletion_at end
    where id = p_user;

    if v_cancelled then
      insert into public.account_events (user_id, event_type, status, detail)
      values (p_user, 'deletion_cancelled', 'ok', 'reactivated_by_sign_in');
    end if;
  end if;
end;
$$;

create or replace function public.touch_activity()
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  perform private.touch_activity_for((select auth.uid()));
end;
$$;

-- ---------------------------------------------------------------------------
-- Function grants
-- ---------------------------------------------------------------------------

revoke all on function private.require_amount(jsonb) from public, anon;
revoke all on function private.require_text(jsonb, integer) from public, anon;
revoke all on function private.apply_entry(uuid, date, jsonb, integer, boolean) from public, anon;
revoke all on function private.entry_json(uuid) from public, anon;
revoke all on function private.touch_activity_for(uuid) from public, anon;

grant execute on function private.require_amount(jsonb) to authenticated;
grant execute on function private.require_text(jsonb, integer) to authenticated;
grant execute on function private.apply_entry(uuid, date, jsonb, integer, boolean) to authenticated;
grant execute on function private.entry_json(uuid) to authenticated;
grant execute on function private.touch_activity_for(uuid) to authenticated;

revoke all on function public.save_entry(date, jsonb, integer) from public, anon;
revoke all on function public.delete_entry(date, integer) from public, anon;
revoke all on function public.migrate_guest_entries(jsonb, text) from public, anon;
revoke all on function public.touch_activity() from public, anon;

grant execute on function public.save_entry(date, jsonb, integer) to authenticated;
grant execute on function public.delete_entry(date, integer) to authenticated;
grant execute on function public.migrate_guest_entries(jsonb, text) to authenticated;
grant execute on function public.touch_activity() to authenticated;

grant execute on all functions in schema private to service_role;
grant execute on all functions in schema public to service_role;
