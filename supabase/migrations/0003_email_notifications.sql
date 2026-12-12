-- =====================================================================
-- ProofBox — email reminders
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run.
-- Needs 0001 and 0002 first. Safe to run again.
--
-- How it fits together
--   06:00 Istanbul  pg_cron runs public.generate_notifications() (0002, updated
--                   here). Each new reminder row gets email_status 'pending'
--                   when the user wants email, otherwise 'skipped'.
--   ~07:00          A Google Apps Script (email/apps-script/) calls
--                   public.email_claim_batch() with the service key, sends
--                   each email from Gmail and reports back with
--                   public.email_mark(). Both functions can only be called
--                   with the service key, never from the website.
--
-- Duplicates are impossible by construction:
--   * one reminder row per (user, type, product, task, date)  (unique constraint)
--   * a row is emailed only while 'pending'; claiming moves it to 'sending',
--     success to 'sent', and a sent row is never picked again.
--
-- Reminder days are configurable in public.reminder_settings (one row):
--   warranty_days     default {30,7,1}  -> warranty_30d, warranty_7d, warranty_1d
--   maintenance_days  default {7}       -> maintenance_7d (plus due / overdue)
-- Change them with e.g.:
--   update public.reminder_settings set warranty_days = '{60,30,7,1}';
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. Settings (backend only; not reachable through the website API)
-- ---------------------------------------------------------------------
create table if not exists public.reminder_settings (
  id                boolean primary key default true check (id),   -- exactly one row
  warranty_days     integer[] not null default '{30,7,1}',
  maintenance_days  integer[] not null default '{7}',
  email_enabled     boolean not null default true,                  -- master switch for all emails
  updated_at        timestamptz not null default now(),
  check (cardinality(warranty_days) between 1 and 10 and 1 <= all (warranty_days) and 365 >= all (warranty_days)),
  check (cardinality(maintenance_days) between 1 and 10 and 1 <= all (maintenance_days) and 365 >= all (maintenance_days))
);
insert into public.reminder_settings (id) values (true) on conflict (id) do nothing;
alter table public.reminder_settings enable row level security;
revoke all on public.reminder_settings from anon, authenticated;


-- ---------------------------------------------------------------------
-- 2. Per-user switch: "also send my reminders by email"
-- ---------------------------------------------------------------------
alter table public.profiles add column if not exists notify_email boolean not null default true;
grant update (full_name, notify_warranty, notify_maintenance, notify_email) on public.profiles to authenticated;


-- ---------------------------------------------------------------------
-- 3. Delivery record on each reminder
--    Existing rows default to 'skipped' (they were shown in the app already).
--    Users can read these columns for their own rows but cannot change them
--    (their only update right on notifications is is_read).
-- ---------------------------------------------------------------------
alter table public.notifications
  add column if not exists email_status     text not null default 'skipped',
  add column if not exists email_attempts   integer not null default 0,
  add column if not exists email_claimed_at timestamptz,
  add column if not exists email_sent_at    timestamptz,
  add column if not exists email_error      text;

alter table public.notifications drop constraint if exists notifications_email_status_check;
alter table public.notifications add constraint notifications_email_status_check
  check (email_status in ('pending', 'sending', 'sent', 'failed', 'skipped'));

-- reminder types now follow the configured days, e.g. warranty_60d
alter table public.notifications drop constraint if exists notifications_notification_type_check;
alter table public.notifications drop constraint if exists notifications_type_format;
alter table public.notifications add constraint notifications_type_format
  check (notification_type ~ '^(warranty_([0-9]{1,3}d|expired)|maintenance_([0-9]{1,3}d|due|overdue))$');

create index if not exists notifications_email_queue_idx
  on public.notifications (created_at) where email_status in ('pending', 'sending');


-- ---------------------------------------------------------------------
-- 4. Reminder generator (replaces the 0002 version; same schedule)
-- ---------------------------------------------------------------------
create or replace function public.generate_notifications()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  today   date := (now() at time zone 'Europe/Istanbul')::date;
  cfg     public.reminder_settings%rowtype;
  added   integer := 0;
  n       integer;
begin
  select * into cfg from public.reminder_settings where id;
  if not found then
    cfg.warranty_days := '{30,7,1}';
    cfg.maintenance_days := '{7}';
    cfg.email_enabled := true;
  end if;

  -- ---- warranty reminders ----
  -- The reminder for a product is the smallest configured day count that is
  -- still >= the days left (30/7/1: 8–30 days -> 30d, 2–7 -> 7d, 0–1 -> 1d).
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
         case when cfg.email_enabled and pr.notify_email then 'pending' else 'skipped' end
  from public.warranties w
  join public.products p  on p.id = w.product_id and p.user_id = w.user_id
  join public.profiles pr on pr.id = w.user_id
  cross join lateral (select w.expiration_date - today as left_days) d
  cross join lateral (
    select case
             when d.left_days between -7 and -1 then 'warranty_expired'
             when d.left_days >= 0 then
               (select 'warranty_' || min(t) || 'd' from unnest(cfg.warranty_days) t where d.left_days <= t)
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
         case when cfg.email_enabled and pr.notify_email then 'pending' else 'skipped' end
  from public.maintenance_tasks m
  join public.products p  on p.id = m.product_id and p.user_id = m.user_id
  join public.profiles pr on pr.id = m.user_id
  cross join lateral (select m.due_date - today as left_days) d
  cross join lateral (
    select case
             when d.left_days = 0 then 'maintenance_due'
             when d.left_days between -30 and -1 then 'maintenance_overdue'   -- only recent misses
             when d.left_days >= 1 then
               (select 'maintenance_' || min(t) || 'd' from unnest(cfg.maintenance_days) t where d.left_days <= t)
           end as kind
  ) k
  where m.status = 'scheduled'
    and m.reminders_enabled
    and pr.notify_maintenance
    and k.kind is not null
  on conflict on constraint notifications_no_duplicates do nothing;
  get diagnostics n = row_count;
  added := added + n;

  -- ---- housekeeping ----
  delete from public.notifications where is_read and created_at < now() - interval '90 days';

  return added;
end;
$$;

revoke execute on function public.generate_notifications() from public, anon, authenticated;


-- ---------------------------------------------------------------------
-- 5. Email queue for the sender (service key only)
-- ---------------------------------------------------------------------

-- Picks up to p_limit reminders to email and marks them 'sending'.
-- Before that it drops reminders that no longer apply:
--   user turned email off, task done / rescheduled, warranty date changed,
--   or the reminder is older than 7 days.
-- The recipient is always the owner's login email from auth.users.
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
  -- a run that crashed mid-way: hand its rows back
  update public.notifications
     set email_status = 'pending'
   where email_status = 'sending' and email_claimed_at < now() - interval '30 minutes';

  update public.notifications n
     set email_status = 'skipped', email_error = 'email reminders turned off'
    from public.profiles pr
   where pr.id = n.user_id and n.email_status = 'pending'
     and (not pr.notify_email or not coalesce((select s.email_enabled from public.reminder_settings s where s.id), true));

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
     order by n.created_at
     limit greatest(1, least(coalesce(p_limit, 50), 100))
       for update skip locked
  ), claimed as (
    update public.notifications n
       set email_status = 'sending', email_claimed_at = now(), email_attempts = n.email_attempts + 1
      from picked
     where n.id = picked.id
    returning n.id, n.user_id, n.product_id, n.maintenance_task_id, n.notification_type,
              n.title, n.message, n.related_date
  )
  select c.id, u.email::text, pr.full_name, c.notification_type, c.title, c.message, c.related_date,
         (c.related_date - today)::integer, p.id, p.product_name, t.id, t.task_name
    from claimed c
    join auth.users u on u.id = c.user_id
    left join public.profiles pr on pr.id = c.user_id
    left join public.products p on p.id = c.product_id and p.user_id = c.user_id
    left join public.maintenance_tasks t on t.id = c.maintenance_task_id and t.user_id = c.user_id;
end;
$$;

-- Records the result of one email. A failed email is retried on later runs
-- (at most 3 attempts in total); p_permanent = true stops retries at once
-- (e.g. invalid address).
create or replace function public.email_mark(
  p_id uuid, p_sent boolean, p_error text default null, p_permanent boolean default false
)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.notifications
     set email_status  = case when p_sent then 'sent'
                              when p_permanent or email_attempts >= 3 then 'failed'
                              else 'pending' end,
         email_sent_at = case when p_sent then now() else null end,
         email_error   = case when p_sent then null else left(coalesce(p_error, 'unknown error'), 500) end
   where id = p_id and email_status = 'sending';
$$;

-- Counts per status, for checking the sender (service key only).
create or replace function public.email_queue_status()
returns table (status text, reminders bigint)
language sql
security definer
set search_path = ''
as $$
  select email_status, count(*) from public.notifications group by email_status order by 1;
$$;

revoke execute on function public.email_claim_batch(integer)                     from public, anon, authenticated;
revoke execute on function public.email_mark(uuid, boolean, text, boolean)       from public, anon, authenticated;
revoke execute on function public.email_queue_status()                            from public, anon, authenticated;
grant  execute on function public.email_claim_batch(integer)                     to service_role;
grant  execute on function public.email_mark(uuid, boolean, text, boolean)       to service_role;
grant  execute on function public.email_queue_status()                            to service_role;

-- Run the generator once so today's reminders exist with the new columns.
select public.generate_notifications() as reminders_created;
