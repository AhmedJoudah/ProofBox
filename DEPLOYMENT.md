# Deploying ProofBox (GitHub + Vercel + Supabase)

Everything below uses free plans. Time needed: about 30 minutes.

## 0. Before you start

- Local app works (`npm run dev`), and both SQL files have been run in Supabase
  (`0001_init.sql`, then `0002_notifications.sql`).
- `npm test`, `npm run lint`, `npm run build` and `npm run check:security` all pass.
- `.env.local` is **not** committed (it is in `.gitignore`). Never upload it.

## 1. Put the code on GitHub

1. Create a free account at https://github.com.
2. Click **+** (top right) > **New repository**. Name: `proofbox`. Choose **Private**.
   Do **not** tick "Add a README" (the project already has one). Click **Create repository**.
3. GitHub shows a box "…or push an existing repository from the command line".
   In a terminal inside the `proofbox` folder run the two lines it shows, e.g.:

   ```
   git remote add origin https://github.com/<your-name>/proofbox.git
   git push -u origin main
   ```

   (If the branch is called `master`, use `git branch -M main` first.)
4. Refresh the GitHub page: the files are there, without `.env.local`.

## 2. Deploy on Vercel

1. Go to https://vercel.com and **Sign up with GitHub**.
2. **Add New… > Project**, pick the `proofbox` repository, click **Import**.
3. Framework: Next.js (detected). Leave the build settings as they are.
4. Open **Environment Variables** and add:

   | Name | Value |
   |---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | same as in `.env.local` |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | same as in `.env.local` |
   | `NEXT_PUBLIC_SITE_URL` | `https://<project>.vercel.app` (fill in after step 5 if you do not know it yet) |

5. Click **Deploy**. After about 2 minutes you get an address like
   `https://proofbox-xyz.vercel.app`.
6. If you guessed `NEXT_PUBLIC_SITE_URL` wrong: **Settings > Environment Variables**,
   fix it, then **Deployments > … > Redeploy**.

Every later `git push` deploys automatically.

## 3. Tell Supabase the live address

Supabase > **Authentication > URL Configuration**:

- **Site URL**: `https://<project>.vercel.app`
- **Redirect URLs**: keep `http://localhost:3000/**` and add `https://<project>.vercel.app/**`

Without this, confirmation and password-reset links point to the wrong place.

## 4. Real email sending (needed before real users)

Supabase's built-in sender only sends a few emails per hour, to team members only.

1. Create a free account with an email service that offers SMTP
   (for example Resend, Brevo or SendGrid) and verify a sending address or domain.
2. Supabase > **Authentication > Emails > SMTP Settings** > enable custom SMTP and
   enter host, port, user, password and sender address from that service.
3. Supabase > **Authentication > Sign In / Providers > Email** > turn **Confirm email** back **ON**.
4. Test: register a new account on the live site, open the email, click the link.

## 5. Check the live site

1. Open the Vercel address on a phone and a computer.
2. Register, log in, add a product with a warranty, upload a receipt and scan it,
   add a maintenance task, create a claim report PDF.
3. Log out and open `/dashboard`: you must be sent to the login page.
4. Supabase > **Integrations > Cron** (or SQL: `select * from cron.job;`): the job
   `proofbox-daily-notifications` is listed and active. Its run history appears after 06:00 Istanbul time.

## 6. Custom domain (optional)

Vercel > project > **Settings > Domains** > add your domain and follow the DNS
instructions shown. Then update `NEXT_PUBLIC_SITE_URL` (Vercel) and the Site URL /
Redirect URLs (Supabase) to the new domain and redeploy.

## Free plan limits

- **Supabase free**: 500 MB database, 1 GB file storage, 50,000 monthly users;
  the project **pauses after about 7 days without activity** (open the Supabase
  dashboard and click **Restore**; data is kept, but cron jobs do not run while paused).
- **Vercel Hobby**: free for personal, non-commercial projects; serverless request
  bodies are limited to 4.5 MB, which is why files are uploaded straight from the
  browser to Supabase Storage.
- **Tesseract.js** language data is downloaded from a public CDN by each browser on
  first use (about 15 MB, then cached).

## If something goes wrong

| Symptom | Fix |
|---|---|
| Page says "Your data could not be loaded" | SQL not run, or wrong URL/key in Vercel variables; redeploy after fixing. |
| Email links open localhost | Site URL / Redirect URLs in Supabase (step 3). |
| "Too many attempts" when registering | Built-in email limit: set up SMTP (step 4). |
| No reminders appear | `0002_notifications.sql` not run, or the project was paused. Run `select public.generate_notifications();` in the SQL editor to create today's reminders now. |
