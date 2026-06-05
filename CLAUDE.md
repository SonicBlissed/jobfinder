# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev      # Start local dev server on port 3000
npm run build    # Production build
npm run lint     # ESLint check (Next.js defaults, no custom config)
```

No test suite is configured.

## Environment Variables

Copy `.env.local.example` to `.env.local` and fill in:

- `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` — Supabase project credentials
- `ANTHROPIC_API_KEY` — Server-side only, never exposed to the browser
- `ADZUNA_APP_ID` / `ADZUNA_APP_KEY` — Job listings API credentials
- `NEXT_PUBLIC_SITE_URL` — Absolute URL used in email confirmation links

## Architecture

**Stack:** Next.js 15 App Router · React 19 · Supabase (auth, database, storage) · Anthropic Claude · Adzuna Jobs API · Pure CSS (no Tailwind)

**Path alias:** `@/*` maps to the project root (via `jsconfig.json`).

### Two-Pass AI Aggregation Pipeline

The core feature lives in [app/api/aggregate-jobs/route.js](app/api/aggregate-jobs/route.js):

1. **Pass A — Search planning:** Claude reads the user's full profile and outputs a structured search plan (keyword queries + location strategy).
2. **Listings fetch:** Search plan is executed against Adzuna (up to 30 results, filtered to ≤14 days old).
3. **Pass B — Ranking:** Claude scores each candidate 0–100 against the profile. Jobs scoring <45 are dropped; up to 12 are returned.
4. **LinkedIn links:** Each result gets a pre-built LinkedIn job-search deep-link appended (no automated scraping — users click in their own session).

The Claude model is set at the top of that file (`claude-sonnet-4-6`). A `safeJson()` helper handles malformed Claude JSON responses.

### Authentication & Routing

- `middleware.js` → `lib/supabase/middleware.js`: Runs on every request to refresh the Supabase session cookie.
- Protected routes (`/dashboard`, `/profile`) redirect unauthenticated users to `/login`.
- Login page supports three modes: sign-in, sign-up, and magic-link.
- `app/auth/callback/route.js` handles the redirect after email confirmation or magic-link click.
- A Postgres trigger in `supabase/schema.sql` auto-inserts an empty `profiles` row when a new user signs up.

### Client/Server Component Split

Each major page uses a Server Component (async, fetches from Supabase) paired with a Client Component that handles interactivity:

- `app/profile/page.jsx` (server) → `app/profile/ProfileForm.jsx` (client)
- `app/dashboard/page.jsx` (server) → `app/dashboard/Dashboard.jsx` (client)

API routes in `app/api/` are server-only. The Anthropic API key is never sent to the browser.

### Database

Two tables (see `supabase/schema.sql`):

- **`profiles`** — One row per user; stores job preferences, location, salary, EEO fields, and resume storage path. Upserted from the profile form.
- **`applied_jobs`** — Append-only click-tracking table; indexed on `(user_id, applied_at DESC)`.

Row-Level Security (RLS) policies enforce that users can only read/write their own rows. The `resumes` Supabase Storage bucket is private with per-user folder isolation.

### Styling

`app/globals.css` is the single stylesheet. It defines CSS custom properties for the dark-theme design tokens (colors, fonts, spacing) and component classes (`card`, `btn`, `field`, `job-card`, `applied-row`, etc.). Fonts: Fraunces (headings), IBM Plex Sans (body), IBM Plex Mono (mono).

### Swapping the Job Listings Source

To replace Adzuna with another provider, update the `fetchListings()` function in [app/api/aggregate-jobs/route.js](app/api/aggregate-jobs/route.js). The rest of the pipeline (Claude passes, scoring, output) is source-agnostic.
