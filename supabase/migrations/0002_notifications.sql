-- =====================================================================
-- ProofBox — Stage 5: scheduled reminders
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run.
-- Safe to run again (replaces the function and the schedule).
--
-- What it does
--   1. public.generate_notifications(): creates the day's reminder rows.
--        Warranty   (profile.notify_warranty = true)
--          warranty_30d      8–30 days before the end date
--          warranty_7d       2–7 days before
--          warranty_1d       ends tomorrow or today
--          warranty_expired  ended 1–7 days ago
--        Maintenance (scheduled task, reminders on, profile.notify_maintenance = true)
--          maintenance_7d       1–7 days before the due date
--          maintenance_due      due today
--          maintenance_overdue  due date has passed
--      Each reminder is created at most once per product/task and date
--      (unique constraint notifications_no_duplicates). Dates are judged
--      in Europe/Istanbul. Read reminders older than 90 days are removed.
--   2. pg_cron job "proofbox-daily-notifications": runs it every day at
--      03:00 UTC (06:00 Istanbul). Reminders are therefore created by the
--      backend on a schedule, not when a page is opened.
--   3. Runs it once now, so existing data gets its reminders immediately.
-- =====================================================================

create extension if not exists pg_cron with schema pg_catalog;

create or replace function public.generate_notifications()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  today   date := (now() at time zone 'Europe/Istanbul')::date;
  added   integer := 0;
  n       integer;
begin
  -- ---- warranty reminders ----
  insert into public.notifications
    (user_id, product_id, notification_type, title, message, related_date, scheduled_for)
  select w.user_id, p.id, k.kind,
         case k.kind
           when 'warranty_expired' then 'Warranty expired'
           when 'warranty_1d'      then 'Warranty ends ' || case when d.left_days = 0 then 'today' else 'tomorrow' end
           else 'Warranty ending soon'
         end,
         case k.kind
           when 'warranty_expired' then
             format('The warranty for %s ended on %s.', p.product_name, to_char(w.expiration_date, 'DD.MM.YYYY'))
           else
             format('The warranty for %s ends on %s (%s day%s left). Check the product now if anything is wrong.',
                    p.product_name, to_char(w.expiration_date, 'DD.MM.YYYY'),
                    d.left_days, case when d.left_days = 1 then '' else 's' end)
         end,
         w.expiration_date, today
  from public.warranties w
  join public.products p  on p.id = w.product_id
  join public.profiles pr on pr.id = w.user_id
  cross join lateral (select w.expiration_date - today as left_days) d
  cross join lateral (
    select case
             when d.left_days between 8 and 30 then 'warranty_30d'
             when d.left_days between 2 and 7  then 'warranty_7d'
             when d.left_days between 0 and 1  then 'warranty_1d'
             when d.left_days between -7 and -1 then 'warranty_expired'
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
    (user_id, product_id, maintenance_task_id, notification_type, title, message, related_date, scheduled_for)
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
         m.due_date, today
  from public.maintenance_tasks m
  join public.products p  on p.id = m.product_id
  join public.profiles pr on pr.id = m.user_id
  cross join lateral (select m.due_date - today as left_days) d
  cross join lateral (
    select case
             when d.left_days between 1 and 7 then 'maintenance_7d'
             when d.left_days = 0             then 'maintenance_due'
             when d.left_days < 0             then 'maintenance_overdue'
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

-- Only the backend (database owner / cron) may run it.
revoke execute on function public.generate_notifications() from public, anon, authenticated;

-- Daily schedule (replaced if it already exists).
select cron.unschedule(jobid) from cron.job where jobname = 'proofbox-daily-notifications';
select cron.schedule('proofbox-daily-notifications', '0 3 * * *', 'select public.generate_notifications();');

-- First run now. The result is the number of reminders created.
select public.generate_notifications() as reminders_created;
