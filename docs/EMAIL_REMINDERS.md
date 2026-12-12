# Email reminders

## How reminders work

```
06:00 Istanbul   Supabase pg_cron ──> generate_notifications()
                 (database)           creates reminder rows (in-app bell)
                                      email_status = 'pending' if the user wants email

~07:00 Istanbul  Google Apps Script ──> email_claim_batch()   (service key)
                 (Google's servers)     MailApp.sendEmail()   (Gmail)
                                        email_mark()          sent / failed
```

Both steps run on servers (Supabase and Google), so they work when nobody has
the website open and the PC is off.

| Rule | Where |
|---|---|
| Warranty days before the end date, per plan (since 0004): Free 7; Plus 30, 14, 7, 1 or the user's own days | `reminder_settings.warranty_days` (Free), `plus_warranty_days` (Plus), `profiles.warranty_reminder_days` |
| Warranty ended (1–7 days ago): Plus | generator |
| Maintenance: on the day and overdue (last 30 days); Plus also days ahead (default 7) | `reminder_settings.maintenance_days` (Free, empty), `plus_maintenance_days`, `profiles.maintenance_reminder_days` |
| Plus emails sent first; after a downgrade, Plus-only reminders are skipped | `email_claim_batch()` (see `docs/PLANS.md`) |
| User switches: warranty, maintenance, email | Settings page (`profiles.notify_*`) |
| Master switch for all emails | `reminder_settings.email_enabled` |
| No duplicates | unique reminder per user/type/product/task/date; an email is sent only while `pending`, then `sending` → `sent` |
| Only the owner is emailed | recipient = the owner's login email from `auth.users`; product and task are joined with the same `user_id` |
| Invalid address | not sent, marked `failed` at once |
| Gmail or network error | marked for retry; at most 3 attempts, then `failed` |
| Reminder no longer true (task done, warranty date changed, email turned off, older than 7 days) | `skipped`, not sent |
| Gmail quota (about 100 recipients a day for a normal account) | each run sends at most 80 and never more than the remaining quota; the rest waits for the next day |

The website itself never sends email and cannot call the email functions:
`email_claim_batch`, `email_mark` and `email_queue_status` can only be called
with the Supabase secret key, which is stored only in the Apps Script's
Script Properties (not in the code, not in GitHub, not in Vercel).

To change the reminder days (SQL Editor):

```sql
update public.reminder_settings set warranty_days = '{7}', plus_warranty_days = '{30,14,7,1}', plus_maintenance_days = '{7}';
```

## Setup (once, about 15 minutes)

You need: the Supabase dashboard, and a Gmail account to send from. Use a
**separate Gmail made for the project** (for example `proofbox.reminders@gmail.com`),
not a personal one: the emails show this address as the sender.

### 1. Database

Supabase > **SQL Editor** > New query > paste all of
`supabase/migrations/0003_email_notifications.sql` > **Run**.
Expected: one row `reminders_created`.

### 2. Secret key

Supabase > **Project Settings > API Keys**:
- tab **API Keys** > *Secret keys* > **Add new secret key** (name it `apps-script`) > copy it (`sb_secret_...`),
- or, on older projects, tab **Legacy API keys** > `service_role` > copy.

Treat it like a password. It only goes into step 4 below.

### 3. Create the script

1. Log in to Google with the project Gmail, open https://script.google.com > **New project**.
   Rename it (top left) to `ProofBox reminders`.
2. **Project Settings** (gear icon, left):
   tick **Show "appsscript.json" manifest file in editor**,
   time zone **(GMT+03:00) Istanbul**.
3. Back in **Editor** (`< >` icon):
   - `appsscript.json`: replace everything with `email/apps-script/appsscript.json`.
   - `Code.gs`: replace everything with `email/apps-script/Code.gs`.
   - **+** > **Script**, name it `Email`, replace everything with `email/apps-script/Email.gs`.
   - Press **Ctrl+S**.

### 4. Script Properties (the secrets)

**Project Settings** > **Script Properties** > **Add script property**, three times:

| Property | Value |
|---|---|
| `SUPABASE_URL` | `https://ctnjrlccunnkjcyuaphv.supabase.co` |
| `SUPABASE_SECRET_KEY` | the key from step 2 |
| `SITE_URL` | the website address, e.g. `https://proofbox-ashen.vercel.app` (later: your own domain) |

Click **Save script properties**.

### 5. Allow and test

1. In the Editor, choose the function **sendTestEmail** in the drop-down at the top and click **Run**.
2. Google asks for permission: **Review permissions** > choose the project Gmail >
   **Advanced** > **Go to ProofBox reminders (unsafe)** > **Allow**.
   ("unsafe" only means Google has not reviewed this private script; it is your own code.)
3. The project Gmail receives 3 test emails (30, 7 and 1 day). Check them on phone and computer.
4. Choose **setup** > **Run**. The log shows the queue counts and
   "Daily trigger created". The **Triggers** page (clock icon) now lists `sendReminderEmails`, daily, 7–8 am.
5. Choose **sendReminderEmails** > **Run** to send today's waiting reminders right away.

## Testing with real data (no waiting for real dates)

1. On the website, log in with an account whose email you can open. Check that
   **Settings > Also send these reminders to my email address** is ticked.
2. Add three products with warranty **end dates** of today + 30 days, today + 7 days
   and today + 1 day (enter the end date directly).
3. Supabase SQL Editor: `select public.generate_notifications();`
   (creates the reminders now instead of waiting for 06:00).
4. Apps Script: run **sendReminderEmails**. Expected log: `3 picked, 3 sent, 0 failed`.
   Three emails arrive: "Warranty ends in 30 days", "in 7 days", "tomorrow".
5. Duplicate check: run step 3 and step 4 again. Expected: `0` and `0 picked`. No new email.
6. The notification center on the website shows "Sent by email" under each reminder.
7. Run **showQueue** to see counts per status (pending / sent / failed / skipped).
8. Scheduled check: next morning the Apps Script **Executions** page shows a run
   of `sendReminderEmails` started by a time trigger.

The database logic was also tested automatically on a local Postgres
(`supabase/tests/`, 19 checks: 30/7/1 buckets, no duplicates, owner-only,
permissions, retries, stale reminders, configurable days), and the email
template and sender on fake Google services (`tests/email.test.ts`).

## Limits

- Free Gmail: about 100 recipients a day from Apps Script. Enough for a class
  project; a larger user base needs a mail service with a higher quota.
- Gmail reports some delivery problems (bounces) later, by email to the sender
  account; those are not written back to the database.
- If the Supabase project is paused (free plan, 7 days without activity),
  neither reminders nor emails are created until it is restored.
