-- ============================================================
--  job-finder schema
--  Run this in Supabase -> SQL Editor (or via the CLI).
-- ============================================================

-- ---------- profiles ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,

  -- identity
  first_name        text,
  last_name         text,
  email             text,
  phone             text,
  linkedin_url      text,
  github_url        text,

  -- job preferences
  jobs_comfortable_with text,          -- free text: "software engineering, full stack, front end..."
  remote_ok            boolean default false,
  willing_to_relocate  boolean default false,
  local_only           boolean default false,   -- "local jobs up to N miles"
  local_radius_miles   integer default 30,

  -- location
  address  text,
  city     text,
  state    text,
  zip       text,
  country   text default 'us',

  -- compensation + docs
  salary_expectation text,
  resume_path        text,             -- path in the 'resumes' storage bucket

  -- demographics (optional / EEO)
  gender     text,
  race       text,
  us_citizen boolean,

  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

alter table public.profiles enable row level security;

drop policy if exists "own profile - select" on public.profiles;
create policy "own profile - select" on public.profiles
  for select using (auth.uid() = id);

drop policy if exists "own profile - upsert" on public.profiles;
create policy "own profile - upsert" on public.profiles
  for insert with check (auth.uid() = id);

drop policy if exists "own profile - update" on public.profiles;
create policy "own profile - update" on public.profiles
  for update using (auth.uid() = id);

-- auto-create an empty profile row whenever a user signs up
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email)
  values (new.id, new.email)
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();


-- ---------- applied_jobs ----------
create table if not exists public.applied_jobs (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  title       text,
  company     text,
  location    text,
  apply_url   text,
  linkedin_url text,
  source      text,
  match_score integer,
  reasoning   text,
  applied_at  timestamptz default now()
);

create index if not exists applied_jobs_user_recent
  on public.applied_jobs (user_id, applied_at desc);

alter table public.applied_jobs enable row level security;

drop policy if exists "own applied - all" on public.applied_jobs;
create policy "own applied - all" on public.applied_jobs
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);


-- ---------- resume storage bucket ----------
-- Create the bucket manually: Supabase Dashboard → Storage → New bucket → name: "resumes", public: off
-- Then run the policies below.

-- users can read/write only their own folder: resumes/<user_id>/...
drop policy if exists "own resume - read" on storage.objects;
create policy "own resume - read" on storage.objects
  for select using (
    bucket_id = 'resumes' and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "own resume - write" on storage.objects;
create policy "own resume - write" on storage.objects
  for insert with check (
    bucket_id = 'resumes' and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "own resume - update" on storage.objects;
create policy "own resume - update" on storage.objects
  for update using (
    bucket_id = 'resumes' and (storage.foldername(name))[1] = auth.uid()::text
  );
