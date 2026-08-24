-- Freelanza V1 schema — run this whole file once in the Supabase SQL Editor
-- (Dashboard → SQL Editor → New query → paste → Run) BEFORE first app launch.
--
-- Security model follows supabase-rls WRITE mode: every table gets RLS in the
-- same migration that creates it, one policy per operation, scoped roles,
-- (SELECT auth.uid()) wrapping, UPDATE policies carry USING + WITH CHECK.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.profiles (
  id uuid references auth.users primary key,
  role text not null check (role in ('business', 'freelancer')),
  full_name text not null,
  created_at timestamptz default now()
);

create table public.gigs (
  id uuid primary key default gen_random_uuid(),
  business_id uuid references public.profiles(id) not null,
  title text not null,
  description text not null,
  category text not null, -- 'web_dev' | 'ugc_content' | 'social_media' | 'other'
  budget_note text,       -- free text, NOT a real payment amount (e.g. "₺2000-3000 est.")
  status text not null default 'open' check (status in ('open', 'closed')),
  created_at timestamptz default now()
);

create table public.interests (
  id uuid primary key default gen_random_uuid(),
  gig_id uuid references public.gigs(id) not null,
  freelancer_id uuid references public.profiles(id) not null,
  created_at timestamptz default now(),
  unique (gig_id, freelancer_id) -- prevents duplicate "I'm Interested" taps
);

-- Query-path indexes (feed sort, per-business list, interest counts/lookups)
create index gigs_status_created_idx on public.gigs (status, created_at desc);
create index gigs_business_idx on public.gigs (business_id);
create index interests_gig_idx on public.interests (gig_id);
create index interests_freelancer_idx on public.interests (freelancer_id);

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

-- profiles: any authenticated user can read all profiles (names shown in feed
-- and interest lists); a user can insert/update only their own row.
alter table public.profiles enable row level security;

create policy "profiles_sel_all" on public.profiles
  for select to authenticated
  using (true);

create policy "profiles_ins_own" on public.profiles
  for insert to authenticated
  with check ((select auth.uid()) = id);

create policy "profiles_upd_own" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- Role is chosen once at signup; block client-side role flips after that.
-- (A column-level revoke alone is ineffective while the table-level UPDATE
-- grant exists, so drop the table grant and give back only full_name.)
revoke update on public.profiles from authenticated;
grant update (full_name) on public.profiles to authenticated;

-- gigs: authenticated users see every open gig; owners also see their own
-- closed gigs. Only a business profile can insert, and only for itself.
alter table public.gigs enable row level security;

create policy "gigs_sel_open_or_own" on public.gigs
  for select to authenticated
  using (status = 'open' or business_id = (select auth.uid()));

create policy "gigs_ins_own_business" on public.gigs
  for insert to authenticated
  with check (
    business_id = (select auth.uid())
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'business'
    )
  );

create policy "gigs_upd_own" on public.gigs
  for update to authenticated
  using (business_id = (select auth.uid()))
  with check (business_id = (select auth.uid()));

-- No DELETE policy on purpose: V1 has no gig deletion, closing a gig is a
-- status update. Deletes are therefore denied for everyone.

-- interests: a freelancer can register interest for themselves on an open gig;
-- reads allowed to the interested freelancer and to the gig's business owner.
alter table public.interests enable row level security;

create policy "interests_sel_own_or_gig_owner" on public.interests
  for select to authenticated
  using (
    freelancer_id = (select auth.uid())
    or exists (
      select 1 from public.gigs g
      where g.id = gig_id and g.business_id = (select auth.uid())
    )
  );

create policy "interests_ins_own_freelancer" on public.interests
  for insert to authenticated
  with check (
    freelancer_id = (select auth.uid())
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'freelancer'
    )
    and exists (
      select 1 from public.gigs g
      where g.id = gig_id and g.status = 'open'
    )
  );

-- No UPDATE/DELETE policies on interests: V1 has no "withdraw interest".

-- Defense-in-depth: TRUNCATE is not governed by RLS and Supabase's default
-- grants include it. PostgREST never issues TRUNCATE, but revoking is free.
revoke truncate on public.profiles, public.gigs, public.interests
  from anon, authenticated;
