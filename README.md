# ProofBox

Digital purchase and warranty manager: store receipts, track warranty end dates,
get maintenance reminders and prepare warranty claim reports.

University Innovation & Entrepreneurship project – MVP.

## Status

| Stage | Content | State |
|---|---|---|
| 1 | Project setup, brand, landing page, Supabase auth, database schema | done |
| 2 | Dashboard data, products, secure file storage | next |
| 3 | Receipt OCR (Tesseract.js, Turkish + English) | planned |
| 4 | Warranty management | planned |
| 5 | Maintenance + scheduled notifications | planned |
| 6 | Claim report PDF | planned |
| 7 | Testing and deployment | planned |

## Tech stack

- Next.js 16 (App Router) + React 19 + TypeScript
- Tailwind CSS 4 + shadcn/ui
- Supabase: PostgreSQL, Auth, Storage (all on the free plan)

## Project structure

```
proofbox/
├─ src/
│  ├─ app/
│  │  ├─ page.tsx                landing page
│  │  ├─ (auth)/                 login, register, forgot/reset password + actions.ts
│  │  ├─ auth/callback/route.ts  handles links from Supabase emails
│  │  └─ dashboard/              logged-in area (protected)
│  ├─ components/
│  │  ├─ logo.tsx                ProofBox logo
│  │  ├─ marketing/              landing page header, footer, preview
│  │  ├─ auth/                   form fields, alerts, submit button
│  │  └─ ui/                     shadcn/ui components
│  ├─ lib/
│  │  ├─ supabase/               browser, server and proxy Supabase clients
│  │  └─ auth/validation.ts      server-side input checks
│  └─ proxy.ts                   route protection (Next 16 name for middleware)
├─ supabase/migrations/0001_init.sql   full database schema + security rules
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
4. Check **Table Editor**: 8 tables, each marked RLS enabled.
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

## Security notes

- Every table has Row Level Security: a user only sees rows with their own `user_id`.
- Notifications can be read and marked as read by users, but only the backend creates them.
- Storage buckets are private; files must sit in a folder named after the user's id.
- Inputs are checked on the server (`src/lib/auth/validation.ts`), not only in the browser.
- Error messages shown to users never contain backend details.

## Free plan limits worth knowing

- Supabase free projects pause after about one week with no activity. Open the
  dashboard and click **Restore** to wake it (data is kept).
- Supabase's built-in email sender is for testing only (a few emails per hour).
  For real users, connect your own SMTP service later.
- Vercel's free (Hobby) plan is for non-commercial use.
