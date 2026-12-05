-- =====================================================================
-- ProofBox – initial database schema (Stage 1)
-- Run once in Supabase: Dashboard > SQL Editor > New query > paste > Run.
-- Safe to run again: existing tables are kept, policies are recreated.
--
-- Contents
--   1. Helper functions (updated_at, new-user profile)
--   2. Tables: profiles, receipts, products, warranties, maintenance_tasks,
--      maintenance_completions, notifications, claim_reports
--   3. Indexes
--   4. Row Level Security (each user sees only their own rows)
--   5. Private storage buckets + per-user folder policies
-- Notification scheduling (pg_cron) is added in Stage 5.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. Helper functions
-- ---------------------------------------------------------------------

-- Keeps updated_at current on every UPDATE.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;


-- ---------------------------------------------------------------------
-- 2. Tables
-- ---------------------------------------------------------------------

-- One row per user, created automatically at signup (see trigger below).
create table if not exists public.profiles (
  id                  uuid primary key references auth.users (id) on delete cascade,
  full_name           text check (char_length(full_name) <= 100),
  email               text,
  notify_warranty     boolean not null default true,  -- warranty expiry reminders
  notify_maintenance  boolean not null default true,  -- maintenance reminders
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

-- Creates the profile row when someone signs up.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, email)
  values (
    new.id,
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    new.email
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

-- Keeps profiles.email in step when the user changes their login email.
create or replace function public.handle_user_email_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles set email = new.email where id = new.id;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

drop trigger if exists on_auth_user_email_changed on auth.users;
create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row
  when (old.email is distinct from new.email)
  execute function public.handle_user_email_change();

-- Uploaded receipts / invoices. One receipt can hold many products.
create table if not exists public.receipts (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null default auth.uid() references auth.users (id) on delete cascade,
  file_path          text not null,              -- path inside the 'receipts' storage bucket
  original_filename  text not null check (char_length(original_filename) <= 255),
  mime_type          text not null check (mime_type in ('image/jpeg', 'image/png', 'application/pdf')),
  file_size_bytes    integer not null check (file_size_bytes > 0 and file_size_bytes <= 10485760),
  extracted_text     text,                       -- raw OCR text (Stage 3)
  processing_status  text not null default 'pending'
                     check (processing_status in ('pending', 'processing', 'processed', 'failed', 'manual')),
  upload_date        timestamptz not null default now()
);

-- Registered products / purchases.
create table if not exists public.products (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  receipt_id      uuid references public.receipts (id) on delete set null,
  product_name    text not null check (char_length(product_name) between 1 and 200),
  brand           text check (char_length(brand) <= 100),
  model           text check (char_length(model) <= 100),
  category        text not null default 'other'
                  check (category in ('phone_tablet', 'computer', 'home_appliance', 'electronics',
                                      'automotive', 'other')),
  purchase_date   date,
  purchase_price  numeric(12, 2) check (purchase_price >= 0),
  currency        char(3) not null default 'TRY' check (currency ~ '^[A-Z]{3}$'),
  seller_name     text check (char_length(seller_name) <= 200),
  invoice_number  text check (char_length(invoice_number) <= 100),
  description     text check (char_length(description) <= 2000),
  image_path      text,                          -- path inside the 'product-images' bucket
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

-- Warranty for a product (at most one per product).
create table if not exists public.warranties (
  id               uuid primary key default gen_random_uuid(),
  product_id       uuid not null unique references public.products (id) on delete cascade,
  user_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  start_date       date,
  duration_months  integer check (duration_months between 1 and 600),
  expiration_date  date,     -- calculated from start + duration, or entered directly
  provider         text check (char_length(provider) <= 200),
  terms            text check (char_length(terms) <= 5000),
  document_path    text,     -- path inside the 'warranty-docs' bucket
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  check (expiration_date is null or start_date is null or expiration_date >= start_date)
);

-- Fills expiration_date when start_date and duration_months are both known.
-- If either is missing, a manually entered expiration_date is kept.
create or replace function public.compute_warranty_expiration()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.start_date is not null and new.duration_months is not null then
    new.expiration_date := (new.start_date + make_interval(months => new.duration_months))::date;
  end if;
  return new;
end;
$$;

-- Maintenance schedule for a product.
create table if not exists public.maintenance_tasks (
  id                 uuid primary key default gen_random_uuid(),
  product_id         uuid not null references public.products (id) on delete cascade,
  user_id            uuid not null default auth.uid() references auth.users (id) on delete cascade,
  task_name          text not null check (char_length(task_name) between 1 and 200),
  description        text check (char_length(description) <= 2000),
  due_date           date not null,
  recurrence_value   integer check (recurrence_value between 1 and 120),  -- e.g. 6
  recurrence_unit    text check (recurrence_unit in ('day', 'week', 'month', 'year')),  -- e.g. 'month'
  status             text not null default 'scheduled'
                     check (status in ('scheduled', 'completed', 'cancelled')),
  reminders_enabled  boolean not null default true,
  last_completed_at  timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  -- recurrence is either fully set or not set at all
  check ((recurrence_value is null) = (recurrence_unit is null))
);

-- Completion history (one row each time a task is marked done).
create table if not exists public.maintenance_completions (
  id            uuid primary key default gen_random_uuid(),
  task_id       uuid not null references public.maintenance_tasks (id) on delete cascade,
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  completed_at  timestamptz not null default now(),
  due_date      date not null,   -- the due date that was completed
  notes         text check (char_length(notes) <= 2000)
);

-- Notifications. Rows are created by the backend scheduler (Stage 5), not by users.
create table if not exists public.notifications (
  id                   uuid primary key default gen_random_uuid(),
  user_id              uuid not null references auth.users (id) on delete cascade,
  product_id           uuid references public.products (id) on delete cascade,
  maintenance_task_id  uuid references public.maintenance_tasks (id) on delete cascade,
  notification_type    text not null check (notification_type in (
                         'warranty_30d', 'warranty_7d', 'warranty_1d', 'warranty_expired',
                         'maintenance_7d', 'maintenance_due', 'maintenance_overdue')),
  title                text not null,
  message              text not null,
  related_date         date,            -- the expiry / due date the reminder is about
  scheduled_for        date not null default current_date,
  is_read              boolean not null default false,
  created_at           timestamptz not null default now(),
  -- the scheduler never creates the same reminder twice
  constraint notifications_no_duplicates unique nulls not distinct
    (user_id, notification_type, product_id, maintenance_task_id, related_date)
);

-- Warranty claim reports (PDF generated in Stage 6).
create table if not exists public.claim_reports (
  id                    uuid primary key default gen_random_uuid(),
  product_id            uuid not null references public.products (id) on delete cascade,
  user_id               uuid not null default auth.uid() references auth.users (id) on delete cascade,
  issue_description     text not null check (char_length(issue_description) between 1 and 5000),
  issue_date            date,
  requested_resolution  text check (char_length(requested_resolution) <= 1000),
  additional_notes      text check (char_length(additional_notes) <= 5000),
  generated_file_path   text,   -- path inside the 'reports' bucket
  created_at            timestamptz not null default now()
);

-- updated_at + warranty triggers
drop trigger if exists set_updated_at on public.profiles;
create trigger set_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

drop trigger if exists set_updated_at on public.products;
create trigger set_updated_at before update on public.products
  for each row execute function public.set_updated_at();

drop trigger if exists set_updated_at on public.warranties;
create trigger set_updated_at before update on public.warranties
  for each row execute function public.set_updated_at();

drop trigger if exists set_updated_at on public.maintenance_tasks;
create trigger set_updated_at before update on public.maintenance_tasks
  for each row execute function public.set_updated_at();

drop trigger if exists compute_expiration on public.warranties;
create trigger compute_expiration before insert or update on public.warranties
  for each row execute function public.compute_warranty_expiration();


-- ---------------------------------------------------------------------
-- 3. Indexes (every foreign key + the columns used for sorting/filtering)
-- ---------------------------------------------------------------------
create index if not exists receipts_user_idx            on public.receipts (user_id, upload_date desc);
create index if not exists products_user_date_idx       on public.products (user_id, purchase_date desc);
create index if not exists products_user_category_idx   on public.products (user_id, category);
create index if not exists products_receipt_idx         on public.products (receipt_id);
create index if not exists warranties_user_idx          on public.warranties (user_id);
create index if not exists warranties_expiration_idx    on public.warranties (expiration_date);
create index if not exists maintenance_user_due_idx     on public.maintenance_tasks (user_id, due_date);
create index if not exists maintenance_product_idx      on public.maintenance_tasks (product_id);
create index if not exists maintenance_due_idx          on public.maintenance_tasks (due_date) where status = 'scheduled';
create index if not exists completions_task_idx         on public.maintenance_completions (task_id, completed_at desc);
create index if not exists completions_user_idx         on public.maintenance_completions (user_id);
create index if not exists notifications_user_idx       on public.notifications (user_id, is_read, created_at desc);
create index if not exists notifications_product_idx    on public.notifications (product_id);
create index if not exists notifications_task_idx       on public.notifications (maintenance_task_id);
create index if not exists claim_reports_user_idx       on public.claim_reports (user_id, created_at desc);
create index if not exists claim_reports_product_idx    on public.claim_reports (product_id);


-- ---------------------------------------------------------------------
-- 4. Row Level Security
--    Rule: a logged-in user can only touch rows where user_id = their id.
--    Child rows (warranty, task, ...) must also point at the user's own product.
--    Guests (anon role) get no access at all.
-- ---------------------------------------------------------------------
alter table public.profiles                enable row level security;
alter table public.receipts                enable row level security;
alter table public.products                enable row level security;
alter table public.warranties              enable row level security;
alter table public.maintenance_tasks       enable row level security;
alter table public.maintenance_completions enable row level security;
alter table public.notifications           enable row level security;
alter table public.claim_reports           enable row level security;

revoke all on public.profiles, public.receipts, public.products, public.warranties,
              public.maintenance_tasks, public.maintenance_completions,
              public.notifications, public.claim_reports
  from anon;

grant select, insert, update, delete on public.receipts, public.products, public.warranties,
              public.maintenance_tasks, public.maintenance_completions, public.claim_reports
  to authenticated;

-- profiles: read own; update only name and notification settings
revoke insert, update, delete on public.profiles from authenticated;
grant select on public.profiles to authenticated;
grant update (full_name, notify_warranty, notify_maintenance) on public.profiles to authenticated;

drop policy if exists "profiles: read own" on public.profiles;
create policy "profiles: read own" on public.profiles
  for select to authenticated using ((select auth.uid()) = id);

drop policy if exists "profiles: update own" on public.profiles;
create policy "profiles: update own" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

-- receipts
drop policy if exists "receipts: own rows" on public.receipts;
create policy "receipts: own rows" on public.receipts
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- products (a linked receipt must also belong to the user)
drop policy if exists "products: own rows" on public.products;
create policy "products: own rows" on public.products
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and (receipt_id is null or exists (
      select 1 from public.receipts r where r.id = receipt_id and r.user_id = (select auth.uid())))
  );

-- warranties
drop policy if exists "warranties: own rows" on public.warranties;
create policy "warranties: own rows" on public.warranties
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.products p
                where p.id = product_id and p.user_id = (select auth.uid()))
  );

-- maintenance tasks
drop policy if exists "maintenance: own rows" on public.maintenance_tasks;
create policy "maintenance: own rows" on public.maintenance_tasks
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.products p
                where p.id = product_id and p.user_id = (select auth.uid()))
  );

-- maintenance completion history
drop policy if exists "completions: own rows" on public.maintenance_completions;
create policy "completions: own rows" on public.maintenance_completions
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.maintenance_tasks t
                where t.id = task_id and t.user_id = (select auth.uid()))
  );

-- notifications: users read, mark as read, and delete their own.
-- They cannot create notifications or change the text (backend only).
revoke insert, update on public.notifications from authenticated;
grant select, delete on public.notifications to authenticated;
grant update (is_read) on public.notifications to authenticated;

drop policy if exists "notifications: read own" on public.notifications;
create policy "notifications: read own" on public.notifications
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "notifications: mark own" on public.notifications;
create policy "notifications: mark own" on public.notifications
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "notifications: delete own" on public.notifications;
create policy "notifications: delete own" on public.notifications
  for delete to authenticated using ((select auth.uid()) = user_id);

-- claim reports
drop policy if exists "claim_reports: own rows" on public.claim_reports;
create policy "claim_reports: own rows" on public.claim_reports
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.products p
                where p.id = product_id and p.user_id = (select auth.uid()))
  );


-- ---------------------------------------------------------------------
-- 5. Storage: private buckets, size and type limits
--    Files are stored as  <user id>/<file name>; a user can only reach
--    files inside the folder named after their own user id.
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('receipts',       'receipts',       false, 10485760, array['image/jpeg', 'image/png', 'application/pdf']),
  ('product-images', 'product-images', false,  5242880, array['image/jpeg', 'image/png', 'image/webp']),
  ('warranty-docs',  'warranty-docs',  false, 10485760, array['image/jpeg', 'image/png', 'application/pdf']),
  ('reports',        'reports',        false, 10485760, array['application/pdf'])
on conflict (id) do update set
  public             = excluded.public,
  file_size_limit    = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "proofbox files: read own" on storage.objects;
create policy "proofbox files: read own" on storage.objects
  for select to authenticated
  using (
    bucket_id in ('receipts', 'product-images', 'warranty-docs', 'reports')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "proofbox files: upload own" on storage.objects;
create policy "proofbox files: upload own" on storage.objects
  for insert to authenticated
  with check (
    bucket_id in ('receipts', 'product-images', 'warranty-docs', 'reports')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "proofbox files: update own" on storage.objects;
create policy "proofbox files: update own" on storage.objects
  for update to authenticated
  using (
    bucket_id in ('receipts', 'product-images', 'warranty-docs', 'reports')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id in ('receipts', 'product-images', 'warranty-docs', 'reports')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "proofbox files: delete own" on storage.objects;
create policy "proofbox files: delete own" on storage.objects
  for delete to authenticated
  using (
    bucket_id in ('receipts', 'product-images', 'warranty-docs', 'reports')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- Done. Check: Table Editor shows 8 tables, each with an "RLS enabled" badge;
-- Storage shows 4 private buckets.
