-- =====================================================================
-- ProofBox — Freemium plans: ProofBox Free and ProofBox Plus
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run.
-- Needs 0001–0003 first. Safe to run again.
--
-- DEMONSTRATION MODE: no payment is processed anywhere. A Plus subscription
-- is switched on by
--   * a designated demo account itself (table public.demo_accounts), or
--   * an administrator (table public.app_admins).
-- Both tables are filled only from the SQL Editor, e.g.
--   insert into public.demo_accounts (user_id) select id from auth.users where email = 'tester@example.com';
--   insert into public.app_admins   (user_id) select id from auth.users where email = 'admin@example.com';
--
-- Every rule is enforced inside the database, so changing requests in the
-- browser cannot unlock Plus:
--   * plan stored in public.subscriptions; users can read their own row only
--   * plan changes only through change_my_plan() / admin_set_plan()
--   * Free: at most 10 products (trigger), no repeating maintenance (trigger),
--     no household members (policy + trigger), reminders 7 days before
--     warranty end and on the maintenance due day (generator)
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. Subscriptions
-- ---------------------------------------------------------------------
create table if not exists public.subscriptions (
  user_id                   uuid primary key references auth.users (id) on delete cascade,
  plan                      text not null default 'free' check (plan in ('free', 'plus')),
  status                    text not null default 'active' check (status in ('active', 'canceled', 'past_due')),
  -- where the plan came from: 'default' (signup), 'demo' (demo checkout),
  -- 'admin' (set by an administrator), 'payment' (reserved for a real gateway)
  source                    text not null default 'default' check (source in ('default', 'demo', 'admin', 'payment')),
  price_cents               integer,            -- 399 for Plus ($3.99 / month), shown only
  currency                  text,
  current_period_end        timestamptz,        -- null = no end (demo); a gateway would set this
  provider                  text,               -- e.g. 'stripe' later
  provider_customer_id      text,
  provider_subscription_id  text,
  started_at                timestamptz not null default now(),
  updated_at                timestamptz not null default now()
);

-- History of every plan change (shown to the user, kept for audit).
create table if not exists public.subscription_events (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  from_plan   text,
  to_plan     text not null,
  source      text not null,
  actor_id    uuid,                -- who made the change (the user, or an admin)
  created_at  timestamptz not null default now()
);
create index if not exists subscription_events_user_idx on public.subscription_events (user_id, created_at desc);

-- People allowed to use the demo checkout on their own account, and administrators.
create table if not exists public.demo_accounts (
  user_id   uuid primary key references auth.users (id) on delete cascade,
  added_at  timestamptz not null default now()
);
create table if not exists public.app_admins (
  user_id   uuid primary key references auth.users (id) on delete cascade,
  added_at  timestamptz not null default now()
);

alter table public.subscriptions       enable row level security;
alter table public.subscription_events enable row level security;
alter table public.demo_accounts       enable row level security;
alter table public.app_admins          enable row level security;
revoke all on public.subscriptions, public.subscription_events, public.demo_accounts, public.app_admins
  from anon, authenticated;
grant select on public.subscriptions, public.subscription_events to authenticated;   -- own rows (policies below)

drop policy if exists "subscriptions: read own" on public.subscriptions;
create policy "subscriptions: read own" on public.subscriptions
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "subscription_events: read own" on public.subscription_events;
create policy "subscription_events: read own" on public.subscription_events
  for select to authenticated using ((select auth.uid()) = user_id);

-- Every account starts on Free.
create or replace function public.handle_new_subscription()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.subscriptions (user_id) values (new.id) on conflict (user_id) do nothing;
  return new;
end;
$$;
drop trigger if exists on_auth_user_created_subscription on auth.users;
create trigger on_auth_user_created_subscription
  after insert on auth.users
  for each row execute function public.handle_new_subscription();

-- existing accounts: Free
insert into public.subscriptions (user_id) select id from auth.users on conflict (user_id) do nothing;

-- The plan that counts right now (an ended period falls back to Free).
create or replace function public.user_plan(p_user uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case when exists (
    select 1 from public.subscriptions s
     where s.user_id = p_user and s.plan = 'plus' and s.status = 'active'
       and (s.current_period_end is null or s.current_period_end > now())
  ) then 'plus' else 'free' end;
$$;

create or replace function public.free_product_limit()
returns integer language sql immutable set search_path = '' as $$ select 10 $$;


-- ---------------------------------------------------------------------
-- 2. Plan changes (demo mode)
-- ---------------------------------------------------------------------
create or replace function public.set_plan_internal(p_user uuid, p_plan text, p_source text, p_actor uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  old_plan text;
begin
  if p_plan not in ('free', 'plus') then raise exception 'Unknown plan.'; end if;
  select plan into old_plan from public.subscriptions where user_id = p_user for update;
  if not found then
    insert into public.subscriptions (user_id) values (p_user);
    old_plan := 'free';
  end if;
  update public.subscriptions
     set plan = p_plan,
         status = 'active',
         source = p_source,
         price_cents = case when p_plan = 'plus' then 399 else 0 end,
         currency = 'USD',
         current_period_end = null,
         started_at = case when old_plan is distinct from p_plan then now() else started_at end,
         updated_at = now()
   where user_id = p_user;
  if old_plan is distinct from p_plan then
    insert into public.subscription_events (user_id, from_plan, to_plan, source, actor_id)
    values (p_user, old_plan, p_plan, p_source, p_actor);
  end if;
  return p_plan;
end;
$$;
revoke execute on function public.set_plan_internal(uuid, text, text, uuid) from public, anon, authenticated;

-- The logged-in user changes their own plan.
-- Downgrade to Free: always allowed. Upgrade to Plus: demo accounts only
-- (until a payment gateway exists, see docs/PLANS.md).
create or replace function public.change_my_plan(p_plan text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then raise exception 'Not logged in.' using errcode = '42501'; end if;
  if p_plan = 'plus' and not exists (select 1 from public.demo_accounts d where d.user_id = me) then
    raise exception 'Online payment is not enabled yet. Plus can only be activated on demonstration accounts.'
      using errcode = 'P0001', hint = 'DEMO_ONLY';
  end if;
  return public.set_plan_internal(me, p_plan, 'demo', me);
end;
$$;

create or replace function public.is_app_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.app_admins a where a.user_id = auth.uid())
$$;

create or replace function public.admin_set_plan(p_user uuid, p_plan text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_app_admin() then raise exception 'Administrators only.' using errcode = '42501'; end if;
  return public.set_plan_internal(p_user, p_plan, 'admin', auth.uid());
end;
$$;

create or replace function public.admin_list_subscriptions()
returns table (user_id uuid, email text, full_name text, plan text, source text, updated_at timestamptz,
               products bigint, is_demo_account boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_app_admin() then raise exception 'Administrators only.' using errcode = '42501'; end if;
  return query
  select u.id, u.email::text, pr.full_name, public.user_plan(u.id), coalesce(s.source, 'default'), s.updated_at,
         (select count(*) from public.products p where p.user_id = u.id),
         exists (select 1 from public.demo_accounts d where d.user_id = u.id)
    from auth.users u
    left join public.subscriptions s on s.user_id = u.id
    left join public.profiles pr on pr.id = u.id
   order by u.email;
end;
$$;

-- Everything the app needs to know about the current account, in one call.
create or replace function public.my_account()
returns table (plan text, source text, since timestamptz, is_demo_account boolean, is_admin boolean,
               product_count bigint, product_limit integer)
language sql
stable
security definer
set search_path = ''
as $$
  select public.user_plan(auth.uid()),
         coalesce(s.source, 'default'),
         s.started_at,
         exists (select 1 from public.demo_accounts d where d.user_id = auth.uid()),
         public.is_app_admin(),
         (select count(*) from public.products p where p.user_id = auth.uid()),
         case when public.user_plan(auth.uid()) = 'plus' then null else public.free_product_limit() end
    from (select auth.uid() as uid) me
    left join public.subscriptions s on s.user_id = me.uid
   where me.uid is not null;
$$;

revoke execute on function public.change_my_plan(text), public.admin_set_plan(uuid, text),
                           public.admin_list_subscriptions(), public.my_account(), public.is_app_admin(),
                           public.user_plan(uuid), public.free_product_limit()
  from public, anon;
grant execute on function public.change_my_plan(text), public.admin_set_plan(uuid, text),
                          public.admin_list_subscriptions(), public.my_account(), public.is_app_admin(),
                          public.user_plan(uuid), public.free_product_limit()
  to authenticated, service_role;


-- ---------------------------------------------------------------------
-- 3. Free plan limits, enforced by the database
--    Existing data is never removed: a user who goes back to Free keeps
--    all products, tasks and household members; only new additions are limited.
-- ---------------------------------------------------------------------

-- Products: Free accounts can hold at most 10.
create or replace function public.enforce_product_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtext('products:' || new.user_id::text));   -- no race between two inserts
  if public.user_plan(new.user_id) = 'free'
     and (select count(*) from public.products p where p.user_id = new.user_id) >= public.free_product_limit() then
    raise exception 'The Free plan holds up to % products. Upgrade to ProofBox Plus for unlimited products.',
      public.free_product_limit() using errcode = 'P0001', hint = 'PLAN_LIMIT_PRODUCTS';
  end if;
  return new;
end;
$$;
drop trigger if exists enforce_product_limit on public.products;
create trigger enforce_product_limit before insert on public.products
  for each row execute function public.enforce_product_limit();

-- Maintenance: repeating schedules are a Plus feature (existing ones stay).
create or replace function public.enforce_recurring_plus()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.recurrence_value is not null
     and (tg_op = 'INSERT'
          or old.recurrence_value is distinct from new.recurrence_value
          or old.recurrence_unit  is distinct from new.recurrence_unit)
     and public.user_plan(new.user_id) = 'free' then
    raise exception 'Repeating maintenance schedules are part of ProofBox Plus.'
      using errcode = 'P0001', hint = 'PLAN_RECURRING';
  end if;
  return new;
end;
$$;
drop trigger if exists enforce_recurring_plus on public.maintenance_tasks;
create trigger enforce_recurring_plus before insert or update of recurrence_value, recurrence_unit on public.maintenance_tasks
  for each row execute function public.enforce_recurring_plus();


-- ---------------------------------------------------------------------
-- 4. Household members (Plus): group products by the person they belong to
-- ---------------------------------------------------------------------
create table if not exists public.household_members (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 60),
  created_at  timestamptz not null default now(),
  unique (user_id, name)
);
create index if not exists household_members_user_idx on public.household_members (user_id);
alter table public.household_members enable row level security;
revoke all on public.household_members from anon;
grant select, insert, update, delete on public.household_members to authenticated;

drop policy if exists "household: read own" on public.household_members;
create policy "household: read own" on public.household_members
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "household: add (Plus)" on public.household_members;
create policy "household: add (Plus)" on public.household_members
  for insert to authenticated
  with check ((select auth.uid()) = user_id and public.user_plan((select auth.uid())) = 'plus');
drop policy if exists "household: rename own" on public.household_members;
create policy "household: rename own" on public.household_members
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "household: delete own" on public.household_members;
create policy "household: delete own" on public.household_members
  for delete to authenticated using ((select auth.uid()) = user_id);

alter table public.products add column if not exists member_id uuid
  references public.household_members (id) on delete set null;
create index if not exists products_member_idx on public.products (member_id);

-- a product can only point at one of the user's own members
drop policy if exists "products: own rows" on public.products;
create policy "products: own rows" on public.products
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and (receipt_id is null or exists (
      select 1 from public.receipts r where r.id = receipt_id and r.user_id = (select auth.uid())))
    and (member_id is null or exists (
      select 1 from public.household_members hm where hm.id = member_id and hm.user_id = (select auth.uid())))
  );

-- assigning a product to a member is a Plus feature (keeping an old assignment is fine)
create or replace function public.enforce_member_plus()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.member_id is not null
     and (tg_op = 'INSERT' or old.member_id is distinct from new.member_id)
     and public.user_plan(new.user_id) = 'free' then
    raise exception 'Household members are part of ProofBox Plus.' using errcode = 'P0001', hint = 'PLAN_HOUSEHOLD';
  end if;
  return new;
end;
$$;
drop trigger if exists enforce_member_plus on public.products;
create trigger enforce_member_plus before insert or update of member_id on public.products
  for each row execute function public.enforce_member_plus();


-- ---------------------------------------------------------------------
-- 5. Reminders per plan
--    Free:  warranty 7 days before (reminder_settings.warranty_days),
--           maintenance on the due day and when overdue
--    Plus:  warranty 30, 14, 7, 1 days before + when it ended
--           (reminder_settings.plus_warranty_days, or the user's own choice),
--           maintenance 7 days before (or the user's choice) + due + overdue,
--           emails sent first in each run (priority)
-- ---------------------------------------------------------------------
alter table public.reminder_settings add column if not exists plus_warranty_days    integer[] not null default '{30,14,7,1}';
alter table public.reminder_settings add column if not exists plus_maintenance_days integer[] not null default '{7}';
alter table public.reminder_settings drop constraint if exists reminder_settings_maintenance_days_check;
alter table public.reminder_settings drop constraint if exists reminder_settings_maintenance_days_range;
alter table public.reminder_settings add constraint reminder_settings_maintenance_days_range
  check (cardinality(maintenance_days) <= 10 and 1 <= all (maintenance_days) and 365 >= all (maintenance_days));
alter table public.reminder_settings drop constraint if exists reminder_settings_plus_days_range;
alter table public.reminder_settings add constraint reminder_settings_plus_days_range
  check (cardinality(plus_warranty_days) between 1 and 10 and 1 <= all (plus_warranty_days) and 365 >= all (plus_warranty_days)
     and cardinality(plus_maintenance_days) <= 10 and 1 <= all (plus_maintenance_days) and 365 >= all (plus_maintenance_days));
comment on column public.reminder_settings.warranty_days    is 'Free plan: days before warranty end';
comment on column public.reminder_settings.maintenance_days is 'Free plan: days before maintenance due (empty = only on the day)';
update public.reminder_settings set warranty_days = '{7}', maintenance_days = '{}' where id;

-- Plus users' own choice (null = plan default). Ignored while on Free.
alter table public.profiles add column if not exists warranty_reminder_days    integer[];
alter table public.profiles add column if not exists maintenance_reminder_days integer[];
alter table public.profiles drop constraint if exists profiles_reminder_days_check;
alter table public.profiles add constraint profiles_reminder_days_check check (
  (warranty_reminder_days is null or (cardinality(warranty_reminder_days) between 1 and 6
     and 1 <= all (warranty_reminder_days) and 90 >= all (warranty_reminder_days)))
  and (maintenance_reminder_days is null or (cardinality(maintenance_reminder_days) <= 6
     and 1 <= all (maintenance_reminder_days) and 90 >= all (maintenance_reminder_days))));
grant update (full_name, notify_warranty, notify_maintenance, notify_email,
              warranty_reminder_days, maintenance_reminder_days) on public.profiles to authenticated;

-- Days in effect for a user right now.
create or replace function public.effective_reminder_days(p_user uuid, p_kind text)
returns integer[]
language sql
stable
security definer
set search_path = ''
as $$
  select case
           when public.user_plan(p_user) = 'plus' and p_kind = 'warranty'
             then coalesce(pr.warranty_reminder_days, s.plus_warranty_days, '{30,14,7,1}')
           when public.user_plan(p_user) = 'plus'
             then coalesce(pr.maintenance_reminder_days, s.plus_maintenance_days, '{7}')
           when p_kind = 'warranty' then coalesce(s.warranty_days, '{7}')
           else coalesce(s.maintenance_days, '{}')
         end
    from (select 1) one
    left join public.profiles pr on pr.id = p_user
    left join public.reminder_settings s on s.id;
$$;

-- Is this reminder type part of the user's current plan? (used before emailing)
create or replace function public.reminder_allowed(p_user uuid, p_type text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_type in ('maintenance_due', 'maintenance_overdue') then true
    when p_type = 'warranty_expired' then public.user_plan(p_user) = 'plus'
    when p_type like 'warranty%' then
      p_type = any (select 'warranty_' || t || 'd' from unnest(public.effective_reminder_days(p_user, 'warranty')) t)
    else
      p_type = any (select 'maintenance_' || t || 'd' from unnest(public.effective_reminder_days(p_user, 'maintenance')) t)
  end;
$$;
revoke execute on function public.effective_reminder_days(uuid, text), public.reminder_allowed(uuid, text)
  from public, anon, authenticated;

create or replace function public.generate_notifications()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  today   date := (now() at time zone 'Europe/Istanbul')::date;
  mail_on boolean := coalesce((select email_enabled from public.reminder_settings where id), true);
  added   integer := 0;
  n       integer;
begin
  -- ---- warranty reminders: smallest of the user's days that is >= days left ----
  insert into public.notifications
    (user_id, product_id, notification_type, title, message, related_date, scheduled_for, email_status)
  select w.user_id, p.id, k.kind,
         case
           when k.kind = 'warranty_expired' then 'Warranty expired'
           when d.left_days = 0 then 'Warranty ends today'
           when d.left_days = 1 then 'Warranty ends tomorrow'
           else 'Warranty ending soon'
         end,
         case
           when k.kind = 'warranty_expired' then
             format('The warranty for %s ended on %s.', p.product_name, to_char(w.expiration_date, 'DD.MM.YYYY'))
           else
             format('The warranty for %s ends on %s (%s day%s left). Check the product now if anything is wrong.',
                    p.product_name, to_char(w.expiration_date, 'DD.MM.YYYY'),
                    d.left_days, case when d.left_days = 1 then '' else 's' end)
         end,
         w.expiration_date, today,
         case when mail_on and pr.notify_email then 'pending' else 'skipped' end
  from public.warranties w
  join public.products p  on p.id = w.product_id and p.user_id = w.user_id
  join public.profiles pr on pr.id = w.user_id
  cross join lateral (select w.expiration_date - today as left_days,
                             public.user_plan(w.user_id) as plan,
                             public.effective_reminder_days(w.user_id, 'warranty') as days) d
  cross join lateral (
    select case
             when d.left_days between -7 and -1 then case when d.plan = 'plus' then 'warranty_expired' end
             when d.left_days >= 0 then
               (select 'warranty_' || min(t) || 'd' from unnest(d.days) t where d.left_days <= t)
           end as kind
  ) k
  where w.expiration_date is not null
    and pr.notify_warranty
    and k.kind is not null
  on conflict on constraint notifications_no_duplicates do nothing;
  get diagnostics n = row_count;
  added := added + n;

  -- ---- maintenance reminders ----
  insert into public.notifications
    (user_id, product_id, maintenance_task_id, notification_type, title, message, related_date, scheduled_for, email_status)
  select m.user_id, m.product_id, m.id, k.kind,
         case k.kind
           when 'maintenance_overdue' then 'Maintenance overdue'
           when 'maintenance_due'     then 'Maintenance due today'
           else 'Maintenance coming up'
         end,
         case k.kind
           when 'maintenance_overdue' then
             format('%s for %s was due on %s.', m.task_name, p.product_name, to_char(m.due_date, 'DD.MM.YYYY'))
           when 'maintenance_due' then
             format('%s for %s is due today.', m.task_name, p.product_name)
           else
             format('%s for %s is due on %s (in %s day%s).', m.task_name, p.product_name,
                    to_char(m.due_date, 'DD.MM.YYYY'), d.left_days, case when d.left_days = 1 then '' else 's' end)
         end,
         m.due_date, today,
         case when mail_on and pr.notify_email then 'pending' else 'skipped' end
  from public.maintenance_tasks m
  join public.products p  on p.id = m.product_id and p.user_id = m.user_id
  join public.profiles pr on pr.id = m.user_id
  cross join lateral (select m.due_date - today as left_days,
                             public.effective_reminder_days(m.user_id, 'maintenance') as days) d
  cross join lateral (
    select case
             when d.left_days = 0 then 'maintenance_due'
             when d.left_days between -30 and -1 then 'maintenance_overdue'
             when d.left_days >= 1 then
               (select 'maintenance_' || min(t) || 'd' from unnest(d.days) t where d.left_days <= t)
           end as kind
  ) k
  where m.status = 'scheduled'
    and m.reminders_enabled
    and pr.notify_maintenance
    and k.kind is not null
  on conflict on constraint notifications_no_duplicates do nothing;
  get diagnostics n = row_count;
  added := added + n;

  delete from public.notifications where is_read and created_at < now() - interval '90 days';
  return added;
end;
$$;
revoke execute on function public.generate_notifications() from public, anon, authenticated;

-- Email queue: same as 0003, plus
--   * reminders outside the user's current plan are skipped (a downgrade applies at once)
--   * Plus users' emails go first (priority when the daily Gmail quota is short)
create or replace function public.email_claim_batch(p_limit integer default 50)
returns table (
  notification_id      uuid,
  recipient            text,
  recipient_name       text,
  kind                 text,
  reminder_title       text,
  reminder_message     text,
  reminder_date        date,
  days_left            integer,
  ref_product_id       uuid,
  ref_product_name     text,
  ref_task_id          uuid,
  ref_task_name        text
)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  today date := (now() at time zone 'Europe/Istanbul')::date;
begin
  update public.notifications
     set email_status = 'pending'
   where email_status = 'sending' and email_claimed_at < now() - interval '30 minutes';

  update public.notifications n
     set email_status = 'skipped', email_error = 'email reminders turned off'
    from public.profiles pr
   where pr.id = n.user_id and n.email_status = 'pending'
     and (not pr.notify_email or not coalesce((select s.email_enabled from public.reminder_settings s where s.id), true));

  update public.notifications n
     set email_status = 'skipped', email_error = 'not part of the current plan'
   where n.email_status = 'pending'
     and not public.reminder_allowed(n.user_id, n.notification_type);

  update public.notifications n
     set email_status = 'skipped', email_error = 'no longer applies'
   where n.email_status = 'pending'
     and (
       n.created_at < now() - interval '7 days'
       or (n.maintenance_task_id is not null and not exists (
             select 1 from public.maintenance_tasks t
              where t.id = n.maintenance_task_id and t.status = 'scheduled' and t.due_date = n.related_date))
       or (n.maintenance_task_id is null and n.notification_type like 'warranty%' and not exists (
             select 1 from public.warranties w
              where w.product_id = n.product_id and w.expiration_date = n.related_date))
     );

  return query
  with picked as (
    select n.id
      from public.notifications n
     where n.email_status = 'pending'
       and n.email_attempts < 3
       and n.scheduled_for <= today
     order by (public.user_plan(n.user_id) = 'plus') desc, n.created_at
     limit greatest(1, least(coalesce(p_limit, 50), 100))
       for update skip locked
  ), claimed as (
    update public.notifications n
       set email_status = 'sending', email_claimed_at = now(), email_attempts = n.email_attempts + 1
      from picked
     where n.id = picked.id
    returning n.id, n.user_id, n.product_id, n.maintenance_task_id, n.notification_type,
              n.title, n.message, n.related_date, n.created_at
  )
  select c.id, u.email::text, pr.full_name, c.notification_type, c.title, c.message, c.related_date,
         (c.related_date - today)::integer, p.id, p.product_name, t.id, t.task_name
    from claimed c
    join auth.users u on u.id = c.user_id
    left join public.profiles pr on pr.id = c.user_id
    left join public.products p on p.id = c.product_id and p.user_id = c.user_id
    left join public.maintenance_tasks t on t.id = c.maintenance_task_id and t.user_id = c.user_id
   order by (public.user_plan(c.user_id) = 'plus') desc, c.created_at;
end;
$$;
revoke execute on function public.email_claim_batch(integer) from public, anon, authenticated;
grant  execute on function public.email_claim_batch(integer) to service_role;

select public.generate_notifications() as reminders_created;
