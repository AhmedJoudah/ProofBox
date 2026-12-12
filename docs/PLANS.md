# ProofBox Free and ProofBox Plus (freemium, demonstration mode)

| | Free | Plus |
|---|---|---|
| Price | $0 / month | $3.99 / month (**shown only; no payment is processed**) |
| Products | up to 10 | unlimited |
| Receipt upload + OCR, warranty tracking, claim PDF | yes | yes |
| Warranty reminders (bell + email) | 7 days before | 30, 14, 7, 1 days before + after it ends, or the user's own days |
| Maintenance reminders | on the due day + overdue | days ahead (default 7, user's choice) + due + overdue |
| Repeating maintenance | – | yes |
| Email order | normal | sent first in each daily run |
| Claim report | standard | detailed: service history, open tasks, warranty days left |
| Insights (spending per year, categories, warranty coverage) | – | yes |
| Export / backup (CSV, JSON) | – | yes |
| Household members (whose product is whose) | – | yes |

## Setup (once)

1. Supabase > SQL Editor > New query > paste `supabase/migrations/0004_plans.sql` > **Run**
   (expected: one row `reminders_created`). Every existing account starts on Free.
2. Choose the demonstration accounts and an administrator (SQL Editor; use real login emails):

```sql
-- may switch Plus on and off for themselves on the website (demo checkout)
insert into public.demo_accounts (user_id) select id from auth.users where email = 'demo@example.com';
-- may switch any account between Free and Plus on /admin
insert into public.app_admins (user_id) select id from auth.users where email = 'admin@example.com';
```

## Implementation report

### 1. How the plan is stored
- `public.subscriptions`: one row per account (`plan` free/plus, `status`, `source`
  default/demo/admin/payment, `price_cents` 399, `currency`, `current_period_end`,
  `provider`, `provider_customer_id`, `provider_subscription_id`, dates).
  A trigger on `auth.users` gives every new account a Free row.
- `public.subscription_events`: history of every change (from, to, source, who, when).
- `public.demo_accounts`, `public.app_admins`: who may use the demo checkout / admin page.
- `public.user_plan(user)` is the single answer to "is this account Plus right now":
  plan = plus, status = active, and the period (if any) has not ended.
- Users can read only their own subscription rows. They have **no insert, update or
  delete rights** on any of these tables; plans change only through database functions.

### 2. How the limits are enforced
In the database, so a changed request or browser storage cannot get around them:

| Rule | Mechanism |
|---|---|
| Free: max 10 products | trigger `enforce_product_limit` on insert (locked per user, so two parallel inserts cannot both pass) |
| Repeating maintenance is Plus | trigger `enforce_recurring_plus` (new or changed repeat only) |
| Household members are Plus | RLS insert policy + trigger `enforce_member_plus` on products |
| Reminder days per plan | `generate_notifications()` reads `effective_reminder_days()` |
| Emails follow the current plan | `email_claim_batch()` skips reminders not allowed by `reminder_allowed()` |
| Insights, export, detailed report | server pages / route check `my_account()` and show an upgrade prompt or redirect |

The website reads the plan with `my_account()` on the server (`src/lib/account.ts`);
if the plan cannot be read it treats the account as Free. The pages only *explain*
limits (usage bar, upgrade prompt, locked "Repeats" box); the database *enforces* them,
and its error hints (`PLAN_LIMIT_PRODUCTS`, …) are turned into friendly messages.

Downgrading never deletes data: products above 10, existing repeating tasks and household
members stay and stay editable; only *new* products, *new* repeats and *new* members are blocked.

### 3. Demonstration upgrades and downgrades
- **Demo account**: Plans > Upgrade to Plus > demonstration checkout (order summary,
  "Charged today $0.00 (demo)", no card fields) > tick the confirmation > **Activate Plus (demo)**.
  This calls `change_my_plan('plus')`, which refuses every account not in `demo_accounts`.
- **Administrator**: `/admin` lists all accounts with plan, source and product count;
  **Set Plus / Set Free** calls `admin_set_plan()`, which refuses non-admins.
- **Downgrade**: Plans > Switch to Free > the page explains what changes > **Yes, switch to Free**.
  Allowed for everyone (`change_my_plan('free')`).
- Demo subscriptions are labelled: badge "Plus · demo", source "demonstration upgrade"
  or "set by an administrator"; a real one would be `source = 'payment'` and shows "Plus".

### 4. Notifications per plan
- The daily generator (06:00 Istanbul) picks, per user, the days of their current plan:
  Free warranty `{7}` and maintenance on the day; Plus `{30,14,7,1}` (or the user's choice
  from 60/30/14/7/3/1) and maintenance `{7}` (or 14/7/3/1). Defaults live in
  `reminder_settings` (`warranty_days`, `maintenance_days` for Free;
  `plus_warranty_days`, `plus_maintenance_days` for Plus).
- Duplicates: still the unique constraint on (user, type, product, task, date) plus the
  pending → sending → sent email states (unchanged from 0003).
- Downgrade: the next email run marks Plus-only reminders still waiting as `skipped`
  ("not part of the current plan"); the generator only creates Free reminders from then on.
- Priority: Plus users' emails are claimed first, which matters when the daily Gmail
  quota is short. With few users every email goes out in the same run.

### 5. Working vs demonstration-only
| Working for real | Demonstration only |
|---|---|
| Plan storage, limits and all Plus features above | Payment: none is processed; $3.99 is display only |
| Upgrade / downgrade flows, plan history, admin page | "Checkout" activates Plus without payment, for demo accounts only |
| Plan-dependent reminders and email order | |
| Insights, CSV/JSON export, detailed claim PDF, household members | |

"Cloud backup" means: all records are already stored in Supabase (cloud); Plus adds a
downloadable backup (JSON) and CSV. Uploaded files are not inside the JSON. "Family
sharing" is implemented as household members inside one account (who owns which
product); several logins sharing one household is not built.

### 6. Adding real payments later (e.g. Stripe, Iyzico, Paddle)
No redesign needed:
1. Replace the demo checkout button with a server action that creates the provider's
   checkout session for the $3.99 monthly price and redirects to it.
2. Add a webhook route (server only, provider secret in Vercel env) that verifies the
   signature and, with the Supabase **secret** key, calls
   `set_plan_internal(user, 'plus', 'payment', null)` and fills `provider`,
   `provider_customer_id`, `provider_subscription_id`, `current_period_end`.
3. On cancellation / failed renewal the webhook sets `status = 'canceled'` / `'past_due'`
   or lets `current_period_end` pass: `user_plan()` then returns Free automatically.
4. Remove the `demo_accounts` path (or keep it for testing).

## Tests
- Database (`supabase/tests`, local Postgres, `python run_all.py`): 46 plan checks,
  including every item of the brief's section F: new accounts Free; 10-product limit;
  Plus over 10; Plus-only features blocked on Free; demo upgrade; downgrade restores
  limits; reminder schedule differs per plan (Free 7d only, Plus 30/14/7/1, custom 60d,
  maintenance ahead only on Plus); plan unchanged in a new session; data kept after
  changes; self-upgrade by direct table writes, internal functions, the admin function
  or the demo list all refused; Plus emails first; downgrade drops Plus-only pending emails.
- Unit tests (`npm test`): insights figures.
- Live guest check (`npm run check:security`): plan and email functions and tables refused.

Manual test on the live site (after setup):
1. Register a new account > Plans shows "ProofBox Free", Products shows "0 of 10".
2. Add 10 products > Add product shows the limit prompt; the 11th cannot be saved.
3. Make it a demo account (SQL above) > Plans > Upgrade > Activate Plus (demo) >
   header shows "Plus" badge; add an 11th product; Insights, export, household, repeating tasks work.
4. Log out and in again > still Plus.
5. Plans > Switch to Free > all 11 products are still there; adding a 12th is refused.
6. Reminder schedules: Free product ending in 7 days gets a reminder, one ending in 30 does not;
   on Plus both do (run `select public.generate_notifications();` to create them at once).
