# Own domain through the GitHub Student Developer Pack

## What the pack offers (checked December 2026; confirm on the offers page)

| Provider | Offer | After year 1 |
|---|---|---|
| **Namecheap** | one free **.me** domain for 1 year, with SSL | renews at the normal price (about $5–20/year) unless auto-renew is turned off |
| **Name.com** | one free domain for 1 year from 25+ endings (.live, .studio, .software, .app, .dev …) | normal price |
| **.TECH Domains** | one free **.tech** domain for 1 year | normal price |

Offers page: https://education.github.com/pack/offers (search "domain").
Eligibility: a GitHub account with an **approved** Student Developer Pack
(enrolled student, 13+, proof such as a school email or student ID).

The site does not need the registrar's SSL: Vercel issues a free HTTPS
certificate automatically for any domain pointed at it.

## Steps

### 1. Student Pack (skip if already approved)

https://education.github.com/pack > **Sign up for Student Developer Pack** >
school email or photo of student ID. Approval can take from minutes to a few days.

### 2. Claim and register the domain

Pick one name and check it is free on the provider's search, e.g.
`proofbox.me`, `getproofbox.me`, `proofbox.tech`, `proofbox.live`.

Namecheap (.me):
1. Offers page > **Namecheap** > **Get access** / **Claim** > sign in with GitHub.
2. Search the name, choose the **.me** result marked free with the GitHub Student offer.
3. Create the Namecheap account, check out at **$0.00**.
4. Namecheap > **Domain List** > your domain > **Auto-Renew: OFF** (no surprise charge next year).

(Name.com or .TECH work the same way: claim through the offers page, register at $0, turn off auto-renew.)

Do not enter a payment card for a $0 order if the site lets you skip it.

### 3. Point it at Vercel (Claude runs the Vercel part)

1. Vercel: `vercel domains add <domain>` (adds it to the `proofbox` project) and
   `vercel domains add www.<domain>`.
2. At the registrar (Namecheap: Domain List > **Manage** > **Advanced DNS**):
   delete the parking records, then add the records Vercel shows, normally:

   | Type | Host | Value |
   |---|---|---|
   | A | `@` | `76.76.21.21` |
   | CNAME | `www` | `cname.vercel-dns.com.` |

   (Use the exact values printed by Vercel if they differ.)
3. Wait 5–60 minutes. Vercel then shows the domain as **Valid Configuration**
   and issues the HTTPS certificate by itself.

### 4. Switch the app to the new address

1. Vercel env `NEXT_PUBLIC_SITE_URL=https://<domain>` and redeploy (Claude).
2. Supabase > **Authentication > URL Configuration**: Site URL `https://<domain>`;
   Redirect URLs add `https://<domain>/**` (keep the old ones while testing).
3. Apps Script > Script Properties: `SITE_URL=https://<domain>` (links in emails).

### 5. Checks

- `nslookup <domain>` returns Vercel's address; `https://<domain>` opens with a valid lock.
- `https://www.<domain>` redirects to the main address.
- Logged out, `https://<domain>/dashboard` goes to the login page.
- Register / log in / forgot-password email links open the new domain.
- `npm run check:security` still passes.
