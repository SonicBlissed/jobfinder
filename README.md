# JobFinder

A personal job-search app: Supabase auth → profile → dashboard that aggregates
recent listings and uses **Claude** to rank them against your profile. Clicked
jobs are tracked in an "applied to" list, newest first.

Stack: **Next.js 15 (App Router)** · **Supabase** (auth, Postgres, storage) ·
**Anthropic Claude** · **Adzuna** (licensed job listings source).

---

## 1. Prerequisites

- Node.js 18.18+ (20+ recommended)
- A Supabase project — https://supabase.com
- An Anthropic API key — https://console.anthropic.com
- An Adzuna API key (free dev tier) — https://developer.adzuna.com

## 2. Install

```bash
npm install
cp .env.local.example .env.local   # then fill in the values
```

## 3. Set up the database

In the Supabase dashboard → **SQL Editor**, paste and run the contents of
`supabase/schema.sql`. This creates the `profiles` and `applied_jobs` tables,
row-level-security policies (each user sees only their own rows), the
auto-profile trigger, and a private `resumes` storage bucket.

## 4. Configure auth redirect

Supabase dashboard → **Authentication → URL Configuration**:
- Site URL: `http://localhost:3000` (and your production URL later)
- Redirect URLs: add `http://localhost:3000/auth/callback`

## 5. Run

```bash
npm run dev
```

Open http://localhost:3000 → create an account → fill out your profile →
back to the dashboard → **Aggregate listings**.

---

## How the AI aggregation works

`app/api/aggregate-jobs/route.js` runs entirely server-side (your Anthropic key
is never exposed to the browser):

1. **Claude pass A** turns your profile (the free-text "jobs comfortable with",
   remote/relocate/local flags, location, salary) into a small set of concrete
   search queries + a location strategy.
2. Those queries hit **Adzuna**, filtered to listings from the last 14 days,
   honoring your local-radius distance when "local jobs" is checked.
3. **Claude pass B** scores each listing 0–100 for fit, drops weak matches, and
   writes a one-line reason per job.
4. Each result gets a **LinkedIn search deep-link** attached (see below).

Swap the model at the top of the route (`claude-sonnet-4-6` → `claude-opus-4-8`)
for deeper reasoning. Check https://docs.claude.com/en/docs/about-claude/models
for the current model list.

## About LinkedIn (read this)

The app **never** sends automated requests to LinkedIn — doing so violates their
User Agreement and gets blocked. Instead, each listing includes a normal
**hyperlink** to a LinkedIn jobs search (`linkedin.com/jobs/search/?...`). You
click it and LinkedIn opens in *your own logged-in browser*. That's just a link,
which is fully compliant. Actual listing data comes from Adzuna's licensed API,
not from scraping.

If you ever want first-party LinkedIn listings inside the app, that requires
LinkedIn's partner program (Talent Solutions) — apply through LinkedIn directly;
there's no open public jobs API.

## Swapping the listings source

Adzuna is just the example. To use another provider (USAJobs, Jooble, The Muse,
Greenhouse/Lever boards, RemoteOK, etc.), rewrite `fetchListings()` in
`app/api/aggregate-jobs/route.js` to return objects of the same shape
(`{ id, title, company, location, apply_url, source, salary_min, salary_max,
created, description }`). Everything else stays the same.

## Deploy

Easiest path is Vercel: push to GitHub, import the repo, add the same env vars
in the Vercel project settings, and set `NEXT_PUBLIC_SITE_URL` + the Supabase
redirect URL to your production domain.

## Project layout

```
app/
  login/             email+password / magic-link sign in
  auth/callback/     handles email + magic-link redirects
  profile/           profile form (all fields + resume upload)
  dashboard/         aggregate button, ranked listings, applied list
  api/
    aggregate-jobs/  profile -> Claude -> Adzuna -> Claude ranking
    applied-jobs/    records a clicked job
lib/supabase/        browser + server clients, session middleware
supabase/schema.sql  database + RLS + storage
middleware.js        route protection / session refresh
```
