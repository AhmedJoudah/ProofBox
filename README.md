# ProofBox

Digital purchase and warranty manager: store receipts, track warranty end dates,
get maintenance reminders and prepare warranty claim reports.

University Innovation & Entrepreneurship project – MVP.

## Status

| Stage | Content | State |
|---|---|---|
| 1 | Project setup, brand, landing page, Supabase auth, database schema | done |
| 2 | Dashboard data, products, secure file storage | done |
| 3 | Receipt OCR (Tesseract.js, Turkish + English) | done |
| 4 | Warranty management (documents, Warranties page) | done |
| 5 | Maintenance + scheduled notifications + settings | done (run `0002_notifications.sql`) |
| 6 | Claim report PDF | done |
| 7 | Testing and deployment guide | done (see `DEPLOYMENT.md`) |

## Features

- **Account**: register, log in, forgot / reset password, change password, log out.
- **Products**: add, edit, delete, search, filter (category, warranty status), sort; photo upload.
- **Receipts**: upload JPG / PNG / PDF; OCR runs in the browser with Tesseract.js
  (Turkish + English, no paid AI service); review the suggested store, date, total
  and items, then create products from them in one step.
- **Warranties**: start date + length (end date calculated) or end date only; provider,
  notes, certificate / card upload; status Active / Expiring soon (≤ 30 days) /
  Expired / Not specified; `/warranties` page sorted by urgency.
- **Maintenance**: one-time or repeating tasks (every N days / weeks / months / years),
  mark done with a note, full history, next due date set automatically.
- **Notifications**: created every morning by the database scheduler (pg_cron), not
  when a page is opened. Warranty: 30, 7, 1 day before and after it ended.
  Maintenance: 7 days before, on the day, overdue. Bell with unread count, filters,
  mark read / all read, delete. Switch each kind off in Settings.
- **Email reminders**: the same reminders by email (branded HTML, link to the product
  or task), sent daily from Gmail by Google Apps Script; never twice; each user can
  turn email off. Setup and tests: `docs/EMAIL_REMINDERS.md`.
- **ProofBox Free / Plus** (freemium, demonstration mode, no payments): Free holds 10
  products and a 7-day warranty reminder; Plus ($3.99/month, shown only) adds unlimited
  products, 30/14/7/1-day and custom reminders, repeating maintenance, priority email,
  detailed claim PDF, Insights, CSV/JSON export and household members. Limits are
  enforced in the database. Pricing page `/pricing`, plans `/plans`, admin `/admin`.
  Details and report: `docs/PLANS.md`.
- **Claim report**: describe the problem, preview, create a PDF (customer, product,
  purchase, warranty, problem, copies of receipt / warranty document / photo).
  Saved privately and downloadable again later.

## Tech stack

- Next.js 16 (App Router) + React 19 + TypeScript
- Tailwind CSS 4 + shadcn/ui
- Supabase: PostgreSQL, Auth, Storage, pg_cron (all on the free plan)
- Tesseract.js 7 (OCR) and PDF.js (PDF pages to images), both in the browser
- jsPDF + DejaVu Sans (claim PDFs with Turkish letters)

## Project structure

```
proofbox/
├─ src/
│  ├─ app/
│  │  ├─ page.tsx                landing page
│  │  ├─ (auth)/                 login, register, forgot/reset password + actions.ts
│  │  ├─ auth/callback/route.ts  handles links from Supabase emails
│  │  └─ (app)/                  logged-in area (protected)
│  │     ├─ dashboard/            overview
│  │     ├─ products/             list, new, [id], [id]/edit, [id]/claim + actions
│  │     ├─ receipts/             list, new, [id], [id]/scan + actions
│  │     ├─ warranties/           warranties by status
│  │     ├─ maintenance/          list, new, [id], [id]/edit + actions
│  │     ├─ notifications/        notification center + actions
│  │     └─ settings/             profile, reminders, password
│  ├─ components/
│  │  ├─ logo.tsx                ProofBox logo
│  │  ├─ marketing/              landing page header, footer, preview
│  │  ├─ auth/                   form fields, alerts, submit button
│  │  ├─ products/ receipts/ maintenance/ claims/   feature components
│  │  └─ ui/                     shadcn/ui components
│  ├─ lib/
│  │  ├─ supabase/               browser, server and proxy Supabase clients
│  │  ├─ auth/validation.ts      server-side input checks
│  │  ├─ ocr/                    Tesseract engine, PDF/image preparation, receipt text extraction
│  │  ├─ warranty.ts maintenance.ts   status and date rules (unit-tested)
│  │  ├─ claim-pdf.ts            claim report PDF builder
│  │  └─ storage-upload.ts       direct, checked uploads to private buckets
│  └─ proxy.ts                   route protection (Next 16 name for middleware)
├─ supabase/migrations/0001_init.sql   full database schema + security rules
├─ supabase/migrations/0002_notifications.sql   reminder generator + daily schedule
├─ supabase/migrations/0003_email_notifications.sql   email queue, reminder settings
├─ supabase/migrations/0004_plans.sql   Free / Plus plans, limits, plan-based reminders
├─ supabase/tests/               database tests on a local Postgres (python run_all.py)
├─ email/apps-script/            Google Apps Script that sends the reminder emails
├─ docs/                         EMAIL_REMINDERS.md, CUSTOM_DOMAIN.md, PLANS.md
├─ tests/                        unit tests (receipt extraction, maintenance rules)
├─ scripts/check-security.mjs    proves a logged-out visitor cannot reach any data
├─ test-data/receipts/           sample receipts for OCR testing
├─ DEPLOYMENT.md                 GitHub + Vercel + Supabase production steps
├─ .env.example                  list of required settings (no real keys)
└─ README.md
```

Colours live in one place: `src/app/globals.css` (`--color-brand`, `--color-navy`, …).

## Setup (first time)

### 1. Install Node.js

Node.js 20 or newer. Check with `node -v`.

### 2. Create a Supabase project (free)

1. Go to https://supabase.com and sign up.
2. **New project**. Pick a name (`proofbox`), a strong database password
   (save it in a password manager), and the region closest to you
   (for Turkey: *Central EU (Frankfurt)*).
3. Wait about 2 minutes until the project is ready.

### 3. Create the database

1. In Supabase open **SQL Editor** > **New query**.
2. Open `supabase/migrations/0001_init.sql`, copy everything, paste it, press **Run**.
3. Expected: "Success. No rows returned".
4. New query again: paste `supabase/migrations/0002_notifications.sql`, press **Run**.
   Expected: one row `reminders_created` (a number, 0 on an empty database).
5. Check **Table Editor**: 8 tables, each marked RLS enabled.
   Check **Storage**: 4 private buckets.

### 4. Connect the app to Supabase

1. In the project folder copy `.env.example` to `.env.local`.
2. In Supabase click **Connect** (top bar) or go to **Project Settings > API Keys**.
3. Paste the **Project URL** into `NEXT_PUBLIC_SUPABASE_URL`.
4. Paste the **Publishable key** into `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
5. Leave `NEXT_PUBLIC_SITE_URL=http://localhost:3000` for local work.

Never put the `service_role` / secret key in this file.

### 5. Set the auth URLs in Supabase

**Authentication > URL Configuration**:

- Site URL: `http://localhost:3000` (change to the Vercel address at deployment)
- Redirect URLs: add `http://localhost:3000/**`

Without this, links in confirmation and reset emails will not work.

### 6. Run

```
npm install
npm run dev
```

Open http://localhost:3000.

## Testing Stage 1

1. Landing page: links Home / Features / About scroll to the right sections; resize
   the window to phone width and use the ☰ menu.
2. Open http://localhost:3000/dashboard while logged out: you are sent to the login page.
3. **Register** with a real email address you can open. Wrong inputs (short password,
   different confirm password) show an error.
4. Open the confirmation email and click the link: you land on the dashboard, which
   says "Account and database connected".
5. **Log out**, then **Log in** again. A wrong password shows "Email or password is incorrect".
6. **Forgot password**: request a link, open it, set a new password, log in with it.

Open the email links in the same browser you used for the form (Supabase security
check). Supabase's built-in email sender allows only a few emails per hour; if you
hit the limit, wait or temporarily turn off **Confirm email** under
**Authentication > Sign In / Providers > Email** while testing.

### Current development setting (remember before launch)

**Confirm email is OFF** (Authentication > Sign In / Providers > Email), because
Supabase's built-in sender allows only about 2 emails per hour and only to project
team members. New accounts are logged in straight away. Before deployment: connect
a real SMTP service (Authentication > Emails > SMTP Settings) and turn Confirm email
back ON. Password-reset emails still use the built-in sender until then.

## Checks

```
npm test                 # unit tests (receipt extraction, maintenance rules, reminder emails)
npm run lint
npm run build
npm run check:security   # logged-out visitor: no table rows, no files, no scheduler
```

## Known limitations (MVP)

- OCR quality depends on the photo: flat, sharp, well-lit receipts work best. The
  first scan downloads the Tesseract language data (about 15 MB, then cached).
  Every suggestion must be checked by the user before saving.
- Only the first 3 pages of a PDF receipt are scanned.
- Reminders are created once a day (06:00 Istanbul time) and emailed around 07:00
  through Gmail by a Google Apps Script (`docs/EMAIL_REMINDERS.md`); free Gmail
  allows about 100 emails a day.
- A file uploaded in a form that is then abandoned (never saved) stays in storage
  as an orphan; it is private and only costs space.
- Amounts are stored per product with their currency; there is no currency conversion.

## Security notes

- Every table has Row Level Security: a user only sees rows with their own `user_id`.
- Notifications can be read and marked as read by users, but only the backend creates them.
- Storage buckets are private; files must sit in a folder named after the user's id.
- Inputs are checked on the server (`src/lib/auth/validation.ts`), not only in the browser.
- Error messages shown to users never contain backend details.
- Reminder generation runs as a database function that only the scheduler can call
  (execute revoked from all API roles).
- Changing the password requires the current password.

## Free plan limits worth knowing

- Supabase free projects pause after about one week with no activity. Open the
  dashboard and click **Restore** to wake it (data is kept).
- Supabase's built-in email sender is for testing only (a few emails per hour).
  For real users, connect your own SMTP service later.
- Vercel's free (Hobby) plan is for non-commercial use.
