-- Freelanza schema — cumulative reference (V1 + V2 combined). For a brand new
-- project, run this whole file once in the Supabase SQL Editor (Dashboard →
-- SQL Editor → New query → paste → Run) BEFORE first app launch.
--
-- This project's Supabase source of truth for CLI/GitHub-integration tooling
-- is supabase/migrations/ (one file per applied change, matching Supabase's
-- migration history exactly) — this file is a flattened copy kept for the
-- manual paste-and-run setup path. If you add a migration, add a new file
-- under supabase/migrations/ AND append the same SQL here.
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

-- ===========================================================================
-- V2 — in-app messaging + ratings/reviews
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

-- One conversation per freelancer/gig match. Originally created client-side;
-- since T07 an AFTER INSERT trigger on `interests` creates it (see the
-- "Conversation trigger" section at the end of this file).
create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  gig_id uuid references public.gigs(id) not null,
  business_id uuid references public.profiles(id) not null,
  freelancer_id uuid references public.profiles(id) not null,
  created_at timestamptz default now(),
  unique (gig_id, freelancer_id)
);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid references public.conversations(id) not null,
  sender_id uuid references public.profiles(id) not null,
  content text not null check (char_length(content) between 1 and 4000),
  created_at timestamptz default now(),
  read_at timestamptz
);

-- One row per (gig, freelancer) job. business_id/freelancer_id/gig_id are
-- denormalized from conversations so RLS/read queries never need a join.
-- All writes go through confirm_job_complete() below — no client INSERT/
-- UPDATE grant exists on this table, so the two-sided confirm can't be
-- bypassed or unconfirmed via a direct PostgREST call.
create table public.job_completions (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid references public.conversations(id) not null unique,
  gig_id uuid references public.gigs(id) not null,
  business_id uuid references public.profiles(id) not null,
  freelancer_id uuid references public.profiles(id) not null,
  business_confirmed boolean not null default false,
  freelancer_confirmed boolean not null default false,
  completed_at timestamptz,
  created_at timestamptz default now()
);

create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid references public.conversations(id) not null,
  gig_id uuid references public.gigs(id) not null,
  reviewer_id uuid references public.profiles(id) not null,
  reviewee_id uuid references public.profiles(id) not null,
  rating smallint not null check (rating between 1 and 5),
  comment text,
  created_at timestamptz default now(),
  unique (conversation_id, reviewer_id)
);

create index conversations_business_idx on public.conversations (business_id);
create index conversations_freelancer_idx on public.conversations (freelancer_id);
create index messages_conversation_created_idx on public.messages (conversation_id, created_at);
create index messages_unread_idx on public.messages (conversation_id, sender_id) where read_at is null;
create index job_completions_gig_idx on public.job_completions (gig_id);
create index reviews_reviewee_idx on public.reviews (reviewee_id);
create index reviews_gig_idx on public.reviews (gig_id);

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

-- conversations: participants only. Inserted by the freelancer once a
-- matching `interests` row exists for that gig. (T07 replaces this client
-- insert path with a trigger and drops the policy below — see the end.)
alter table public.conversations enable row level security;

create policy "conversations_sel_participant" on public.conversations
  for select to authenticated
  using (
    business_id = (select auth.uid())
    or freelancer_id = (select auth.uid())
  );

create policy "conversations_ins_freelancer_matched" on public.conversations
  for insert to authenticated
  with check (
    freelancer_id = (select auth.uid())
    and exists (
      select 1 from public.interests i
      where i.gig_id = conversations.gig_id
        and i.freelancer_id = conversations.freelancer_id
    )
    and exists (
      select 1 from public.gigs g
      where g.id = conversations.gig_id
        and g.business_id = conversations.business_id
    )
  );

revoke update, delete on public.conversations from authenticated;

-- messages: only the two participants of the parent conversation may read or
-- send. No UPDATE policy — read receipts go through mark_conversation_read()
-- below so a client can never edit content or fake another user's read state.
alter table public.messages enable row level security;

create policy "messages_sel_participant" on public.messages
  for select to authenticated
  using (
    exists (
      select 1 from public.conversations c
      where c.id = messages.conversation_id
        and (c.business_id = (select auth.uid()) or c.freelancer_id = (select auth.uid()))
    )
  );

create policy "messages_ins_participant" on public.messages
  for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and exists (
      select 1 from public.conversations c
      where c.id = messages.conversation_id
        and (c.business_id = (select auth.uid()) or c.freelancer_id = (select auth.uid()))
    )
  );

revoke update, delete on public.messages from authenticated;

-- job_completions: readable by participants; all writes go through
-- confirm_job_complete() (SECURITY DEFINER, below) — no INSERT/UPDATE grant.
alter table public.job_completions enable row level security;

create policy "job_completions_sel_participant" on public.job_completions
  for select to authenticated
  using (
    business_id = (select auth.uid())
    or freelancer_id = (select auth.uid())
  );

revoke insert, update, delete on public.job_completions from authenticated;

-- reviews: readable by anyone signed in (ratings are a public trust signal on
-- profile screens, same visibility as `profiles`). Insertable only by a
-- participant of the conversation, about the *other* participant, and only
-- once job_completions shows both sides confirmed — enforced here in the
-- policy itself, not left to the client.
alter table public.reviews enable row level security;

create policy "reviews_sel_all" on public.reviews
  for select to authenticated
  using (true);

create policy "reviews_ins_after_mutual_completion" on public.reviews
  for insert to authenticated
  with check (
    reviewer_id = (select auth.uid())
    and reviewee_id <> (select auth.uid())
    and exists (
      select 1 from public.conversations c
      where c.id = reviews.conversation_id
        and c.gig_id = reviews.gig_id
        and (
          (c.business_id = (select auth.uid()) and reviews.reviewee_id = c.freelancer_id)
          or (c.freelancer_id = (select auth.uid()) and reviews.reviewee_id = c.business_id)
        )
    )
    and exists (
      select 1 from public.job_completions jc
      where jc.conversation_id = reviews.conversation_id
        and jc.business_confirmed
        and jc.freelancer_confirmed
    )
  );

revoke update, delete on public.reviews from authenticated;

-- Defense-in-depth, same as V1.
revoke truncate on public.conversations, public.messages, public.job_completions, public.reviews
  from anon, authenticated;

-- ---------------------------------------------------------------------------
-- RPC functions (SECURITY DEFINER, controlled writes only)
-- ---------------------------------------------------------------------------

-- Marks the caller's own side of a job as confirmed. Idempotent, monotonic
-- (never un-confirms), and sets completed_at exactly once when both sides
-- have confirmed. This is the ONLY way job_completions rows get written.
create or replace function public.confirm_job_complete(p_conversation_id uuid)
returns public.job_completions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_conv public.conversations;
  v_result public.job_completions;
  v_uid uuid := auth.uid();
begin
  select * into v_conv from public.conversations c where c.id = p_conversation_id;
  if v_conv.id is null then
    raise exception 'Conversation not found';
  end if;
  if v_uid <> v_conv.business_id and v_uid <> v_conv.freelancer_id then
    raise exception 'Not a participant of this conversation';
  end if;

  insert into public.job_completions (conversation_id, gig_id, business_id, freelancer_id)
  values (v_conv.id, v_conv.gig_id, v_conv.business_id, v_conv.freelancer_id)
  on conflict (conversation_id) do nothing;

  update public.job_completions
  set
    business_confirmed = business_confirmed or (v_uid = v_conv.business_id),
    freelancer_confirmed = freelancer_confirmed or (v_uid = v_conv.freelancer_id)
  where conversation_id = v_conv.id
  returning * into v_result;

  if v_result.business_confirmed and v_result.freelancer_confirmed and v_result.completed_at is null then
    update public.job_completions
    set completed_at = now()
    where conversation_id = v_conv.id
    returning * into v_result;
  end if;

  return v_result;
end;
$$;

revoke all on function public.confirm_job_complete(uuid) from public, anon;
grant execute on function public.confirm_job_complete(uuid) to authenticated;

-- Marks every unread message sent *to* the caller in a conversation as read.
-- The only way read_at is ever written — a client can never mark its own
-- outgoing messages read or touch another conversation's rows.
create or replace function public.mark_conversation_read(p_conversation_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if not exists (
    select 1 from public.conversations c
    where c.id = p_conversation_id
      and (c.business_id = v_uid or c.freelancer_id = v_uid)
  ) then
    raise exception 'Not a participant of this conversation';
  end if;

  update public.messages
  set read_at = now()
  where conversation_id = p_conversation_id
    and sender_id <> v_uid
    and read_at is null;
end;
$$;

revoke all on function public.mark_conversation_read(uuid) from public, anon;
grant execute on function public.mark_conversation_read(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Views (security_invoker — run under the caller's own RLS, not the owner's)
-- ---------------------------------------------------------------------------

create view public.conversation_summaries
with (security_invoker = true) as
select
  c.id as conversation_id,
  c.gig_id,
  c.business_id,
  c.freelancer_id,
  c.created_at,
  g.title as gig_title,
  g.status as gig_status,
  lm.content as last_message,
  lm.created_at as last_message_at,
  (
    select count(*) from public.messages m
    where m.conversation_id = c.id
      and m.sender_id <> (select auth.uid())
      and m.read_at is null
  ) as unread_count
from public.conversations c
join public.gigs g on g.id = c.gig_id
left join lateral (
  select content, created_at from public.messages m
  where m.conversation_id = c.id
  order by m.created_at desc
  limit 1
) lm on true;

create view public.profile_ratings
with (security_invoker = true) as
select
  reviewee_id,
  count(*) as review_count,
  round(avg(rating)::numeric, 2) as average_rating
from public.reviews
group by reviewee_id;

grant select on public.conversation_summaries, public.profile_ratings to authenticated;

-- ---------------------------------------------------------------------------
-- Realtime
-- ---------------------------------------------------------------------------

alter publication supabase_realtime add table public.messages;

-- ===========================================================================
-- Pre-distribution audit fix — anon table grants (defense-in-depth)
-- ===========================================================================

-- `anon` should have zero ability to touch any table in this app (every
-- feature requires auth). RLS already blocks anon on everything (verified
-- live), but Supabase grants anon raw table-level SELECT/INSERT/UPDATE/
-- DELETE by default at table creation — close that gap explicitly rather
-- than relying solely on RLS staying enabled. Same reasoning as the
-- TRUNCATE revoke above.
revoke select, insert, update, delete on
  public.profiles, public.gigs, public.interests,
  public.conversations, public.messages, public.job_completions, public.reviews
from anon;

revoke select, insert, update, delete, truncate on
  public.conversation_summaries, public.profile_ratings
from anon;

-- ===========================================================================
-- Pre-distribution audit fix — length constraints on unbounded free-text
-- ===========================================================================

-- Every other free-text field already had a length CHECK (messages.content,
-- 1-4000 chars) except these five. Same reasoning as above: a direct REST
-- call could otherwise insert an unbounded string that gets fetched and
-- rendered by every other user's client — a storage-bloat/client-side DoS
-- vector, not just tidiness.
alter table public.gigs
  add constraint gigs_title_length check (char_length(title) between 1 and 200),
  add constraint gigs_description_length check (char_length(description) between 1 and 5000),
  add constraint gigs_budget_note_length check (budget_note is null or char_length(budget_note) <= 200);

alter table public.profiles
  add constraint profiles_full_name_length check (char_length(full_name) between 1 and 100);

alter table public.reviews
  add constraint reviews_comment_length check (comment is null or char_length(comment) <= 2000);

-- ===========================================================================
-- Conversation trigger (T07)
-- ===========================================================================

-- T07: conversations are created by the database, not the client.
--
-- Before: BrowseGigsScreen called ensureConversation() right after inserting
-- the interest (best-effort, silently lost when offline), and
-- ConversationsListScreen re-upserted a conversation for every interest on
-- every focus of the Messages tab to repair the misses. Now an AFTER INSERT
-- trigger on interests opens the conversation in the same transaction, so a
-- match can never exist without its chat.

create or replace function public.create_conversation_for_interest()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.conversations (gig_id, business_id, freelancer_id)
  select new.gig_id, g.business_id, new.freelancer_id
  from public.gigs g
  where g.id = new.gig_id
  on conflict (gig_id, freelancer_id) do nothing;
  return null;
end;
$$;

-- Only ever runs as a trigger; no client needs to call it.
revoke all on function public.create_conversation_for_interest() from public, anon, authenticated;

create trigger interests_create_conversation
  after insert on public.interests
  for each row execute function public.create_conversation_for_interest();

-- Backfill: matches whose client-side insert was lost before this migration.
insert into public.conversations (gig_id, business_id, freelancer_id)
select i.gig_id, g.business_id, i.freelancer_id
from public.interests i
join public.gigs g on g.id = i.gig_id
on conflict (gig_id, freelancer_id) do nothing;

-- The app no longer inserts conversations, so the client INSERT path is
-- dropped rather than kept "because it's harmless": least privilege, and one
-- less policy to keep in sync with block/delete rules added later.
drop policy "conversations_ins_freelancer_matched" on public.conversations;
revoke insert on public.conversations from authenticated;

-- ===========================================================================
-- T08 — profile fields (district, bio, Instagram, skills) + deleted_at
-- ===========================================================================

-- profiles is readable by every signed-in user (profiles_sel_all), so nothing
-- private goes here — in particular, no phone number, ever.
alter table public.profiles
  add column district text,
  add column bio text,
  add column instagram text,
  add column skills text[],
  add column deleted_at timestamptz; -- set only by the delete-account Edge Function (service_role)

-- Server-side mirrors of the client validation in src/lib/profileFields.ts.
-- District list = src/lib/districts.ts, same order (T10's gigs.district uses it too).
-- Skills: at most 10 items, each 1-40 characters with no commas (the app
-- splits a comma-separated input), and no NULL elements. A CHECK can't loop
-- over an array, so the items are joined with the invisible unit separator
-- (U+001F) and matched as one string; the strpos() line bans U+001F inside
-- an item so an item can't fake a separator.
alter table public.profiles
  add constraint profiles_district_valid check (
    district is null or district in (
      'Beylikdüzü', 'Avcılar', 'Esenyurt', 'Büyükçekmece', 'Küçükçekmece',
      'Başakşehir', 'Bahçelievler', 'Bakırköy', 'Beyoğlu', 'Kadıköy', 'Diğer'
    )
  ),
  add constraint profiles_bio_length check (bio is null or char_length(bio) <= 500),
  add constraint profiles_instagram_format check (
    instagram is null or (char_length(instagram) <= 30 and instagram ~ '^[A-Za-z0-9._]+$')
  ),
  add constraint profiles_skills_valid check (
    skills is null or (
      cardinality(skills) <= 10
      and array_position(skills, null) is null
      and strpos(array_to_string(skills, ''), chr(31)) = 0
      and (
        cardinality(skills) = 0
        or array_to_string(skills, chr(31)) ~ '^[^,\x1f]{1,40}(\x1f[^,\x1f]{1,40})*$'
      )
    )
  );

-- Column grants. UPDATE: only the fields the edit-profile screen writes —
-- never role (chosen once at signup) and never deleted_at. Revoking the table
-- privilege also drops the old column grant, so full_name is granted again.
revoke update on public.profiles from authenticated;
grant update (full_name, district, bio, instagram, skills) on public.profiles to authenticated;

-- INSERT: the table-level grant would let a client create its row with
-- deleted_at (or any future column) already set. Allow only what
-- createProfile sends; created_at still gets its default.
revoke insert on public.profiles from authenticated;
grant insert (id, role, full_name, district) on public.profiles to authenticated;

-- Push tokens (T14)
-- ===========================================================================

-- T14: Expo push tokens, one row per device.
--
-- The notify Edge Function (service_role) reads these to send pushes for new
-- applications and messages, and deletes tokens Expo reports as
-- DeviceNotRegistered. Clients only ever see their own rows.

create table public.push_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  -- Expo tokens look like ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx].
  token text not null unique
    check (char_length(token) <= 200 and token ~ '^Expo(nent)?PushToken\[[^]]+\]$'),
  platform text not null check (platform in ('android', 'ios')),
  updated_at timestamptz not null default now()
);

create index push_tokens_user_idx on public.push_tokens (user_id);

alter table public.push_tokens enable row level security;

create policy "push_tokens_sel_own" on public.push_tokens
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy "push_tokens_ins_own" on public.push_tokens
  for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy "push_tokens_upd_own" on public.push_tokens
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "push_tokens_del_own" on public.push_tokens
  for delete to authenticated
  using (user_id = (select auth.uid()));

revoke select, insert, update, delete on public.push_tokens from anon;
revoke truncate on public.push_tokens from anon, authenticated;

-- Registers this device's token for the caller. A token belongs to a device,
-- not a person: when a second account signs in on the same phone, the row
-- must move to the new account (the previous user's best-effort delete at
-- sign-out may never have run: offline, app reinstalled, session expired).
-- A plain client upsert can't do that: the old row is invisible to the new
-- user under RLS, so ON CONFLICT DO UPDATE fails the UPDATE policy and the
-- token would stay stuck on the old account. This function only lets the
-- caller claim a token it presents itself, only for itself, and returns
-- nothing. Tokens are never readable by other users, so it can't be used to
-- discover or read anyone else's notifications.
create or replace function public.register_push_token(p_token text, p_platform text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;

  insert into public.push_tokens (user_id, token, platform, updated_at)
  values (v_uid, p_token, p_platform, now())
  on conflict (token) do update
    set user_id = excluded.user_id,
        platform = excluded.platform,
        updated_at = now();
end;
$$;

revoke all on function public.register_push_token(text, text) from public, anon;
grant execute on function public.register_push_token(text, text) to authenticated;

-- ===========================================================================
-- T10 — gig district, on-site flag, price, launch categories
-- ===========================================================================

-- Permissions don't change: a business already inserts/updates its own gigs
-- through the table-level grants + gigs_ins_own_business / gigs_upd_own, and
-- those cover the new columns the same way (only on its own rows).
alter table public.gigs
  add column district text,                             -- null only on gigs posted before T10
  add column is_onsite boolean not null default true,   -- true = the freelancer works at the business
  add column price_try integer;                         -- whole Turkish lira, optional (not a payment)

-- gigs.category had no CHECK. The app only ever offered web_dev,
-- ugc_content, social_media and other, all still allowed, so existing rows
-- pass. A value the app never offered could only have come from a hand-made
-- REST call; it is folded into 'other' first so adding the CHECK can't fail
-- halfway through applying this migration.
update public.gigs
set category = 'other'
where category not in (
  'web_dev', 'ugc_content', 'social_media', 'photography', 'menu_design', 'video_reels', 'other'
);

-- Same district list and order as profiles_district_valid (src/lib/districts.ts).
alter table public.gigs
  add constraint gigs_category_valid check (
    category in (
      'web_dev', 'ugc_content', 'social_media', 'photography', 'menu_design', 'video_reels', 'other'
    )
  ),
  add constraint gigs_district_valid check (
    district is null or district in (
      'Beylikdüzü', 'Avcılar', 'Esenyurt', 'Büyükçekmece', 'Küçükçekmece',
      'Başakşehir', 'Bahçelievler', 'Bakırköy', 'Beyoğlu', 'Kadıköy', 'Diğer'
    )
  ),
  add constraint gigs_price_try_range check (price_try is null or price_try between 0 and 1000000);

-- Feed filters: open gigs, newest first, narrowed by category or district.
-- Partial indexes stay small (closed gigs are left out).
create index gigs_open_category_created_idx on public.gigs (category, created_at desc)
  where status = 'open';
create index gigs_open_district_created_idx on public.gigs (district, created_at desc)
  where status = 'open';

-- ===========================================================================
-- T11 — my applications: applicants can read gigs they applied to
-- ===========================================================================

-- "Başvurularım" — a freelancer sees every gig they showed interest in,
-- including gigs the business has since closed.
-- including gigs the business has since closed.
--
-- gigs_sel_open_or_own hides closed gigs from everyone but the owner. The
-- least-permissive extra path is one more SELECT-only policy: a freelancer
-- may read a gig row only if they themselves have an interests row for it.
-- Nothing else becomes visible: no new columns, no other freelancers'
-- interests (interests_sel_own_or_gig_owner is unchanged), no writes.
--
-- Why not the alternatives:
-- * `exists (select 1 from interests ...)` inline in the policy fails with
--   "infinite recursion detected in policy for relation gigs", because
--   interests' own SELECT policy reads gigs.
-- * A security_invoker view over interests → gigs still runs gigs' RLS as
--   the caller, so closed gigs would stay hidden; a security-definer view
--   would bypass RLS on every joined table (and is flagged by Supabase's
--   security advisor).
-- So the membership test lives in a tiny SECURITY DEFINER function that only
-- ever looks at the caller's own row (freelancer_id = auth.uid()): it answers
-- "did I apply to this gig?" and nothing about anyone else.
--
-- Side effect (intended): conversation_summaries (security_invoker) joins
-- gigs, so a freelancer's chat for a gig that was closed after they applied
-- now stays in their Messages list (with gig_status = 'closed') instead of
-- disappearing.

create or replace function public.has_applied_to_gig(p_gig_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.interests i
    where i.gig_id = p_gig_id
      and i.freelancer_id = auth.uid()
  );
$$;

-- The policy is evaluated as the caller, so authenticated needs EXECUTE.
-- Called as an RPC it only reveals the caller's own application status.
revoke all on function public.has_applied_to_gig(uuid) from public, anon;
grant execute on function public.has_applied_to_gig(uuid) to authenticated;

create policy "gigs_sel_applied" on public.gigs
  for select to authenticated
  using (public.has_applied_to_gig(id));

-- ===========================================================================
-- T12 — report + block
-- ===========================================================================

-- T12: report + block (Google Play UGC policy: chat apps need both).
--
-- reports: write-only for clients. A user files a report about someone else;
-- nobody (not even the reporter) can read, edit or delete reports through the
-- API. Murad reviews them in the Supabase dashboard (service_role / postgres).
--
-- blocks: a user's own block list (select/insert/delete own rows). Sending a
-- message is refused while either side has blocked the other.
--
-- FKs: profiles are never hard-deleted (account deletion anonymizes the row
-- and bans the auth user, see T13), but the behaviour is explicit anyway:
-- a report or block disappears with either profile (cascade), and a report
-- outlives the message it points at (set null).

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  reported_user_id uuid not null references public.profiles(id) on delete cascade,
  message_id uuid references public.messages(id) on delete set null,
  category text not null
    check (category in ('spam', 'harassment', 'inappropriate', 'scam', 'other')),
  reason text check (reason is null or char_length(reason) <= 500),
  created_at timestamptz not null default now(),
  constraint reports_not_self check (reporter_id <> reported_user_id)
);

create index reports_reported_user_idx on public.reports (reported_user_id, created_at desc);

create table public.blocks (
  blocker_id uuid not null references public.profiles(id) on delete cascade,
  blocked_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  constraint blocks_not_self check (blocker_id <> blocked_id)
);

create index blocks_blocked_idx on public.blocks (blocked_id);

-- ---------------------------------------------------------------------------
-- RLS: reports — INSERT own only, nothing else
-- ---------------------------------------------------------------------------
alter table public.reports enable row level security;

-- A message can only be attached if the caller can see it (messages RLS
-- applies inside this subquery, so it must be in one of their conversations)
-- and it was sent by the person being reported.
create policy "reports_ins_own" on public.reports
  for insert to authenticated
  with check (
    reporter_id = (select auth.uid())
    and reported_user_id <> (select auth.uid())
    and (
      message_id is null
      or exists (
        select 1 from public.messages m
        where m.id = reports.message_id
          and m.sender_id = reports.reported_user_id
      )
    )
  );

-- No SELECT/UPDATE/DELETE policy, and no grant either (defense-in-depth).
-- INSERT only on the columns the app sends: id/created_at keep their defaults.
revoke all on public.reports from anon, authenticated;
grant insert (reporter_id, reported_user_id, message_id, category, reason)
  on public.reports to authenticated;

-- ---------------------------------------------------------------------------
-- RLS: blocks — own rows only
-- ---------------------------------------------------------------------------
alter table public.blocks enable row level security;

create policy "blocks_sel_own" on public.blocks
  for select to authenticated
  using (blocker_id = (select auth.uid()));

create policy "blocks_ins_own" on public.blocks
  for insert to authenticated
  with check (blocker_id = (select auth.uid()));

create policy "blocks_del_own" on public.blocks
  for delete to authenticated
  using (blocker_id = (select auth.uid()));

-- Blocks are never edited, only added or removed.
revoke all on public.blocks from anon;
revoke update, truncate on public.blocks from authenticated;
revoke truncate on public.reports from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Block check usable under RLS
-- ---------------------------------------------------------------------------
-- The blocked user can't SELECT the blocker's row (blocks_sel_own), so a
-- plain subquery in a policy would only ever see the caller's own blocks.
-- This SECURITY DEFINER helper looks both ways, but only for pairs that
-- include the caller: it can't be used to probe whether two other users
-- blocked each other. The app also calls it to show the "blocked" notice
-- in a chat on either side.
create or replace function public.is_blocked_with(p_other uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.blocks b
    where (b.blocker_id = auth.uid() and b.blocked_id = p_other)
       or (b.blocker_id = p_other and b.blocked_id = auth.uid())
  );
$$;

revoke all on function public.is_blocked_with(uuid) from public, anon;
grant execute on function public.is_blocked_with(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- messages: no sending while either side has blocked the other
-- ---------------------------------------------------------------------------
drop policy "messages_ins_participant" on public.messages;

create policy "messages_ins_participant" on public.messages
  for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and exists (
      select 1 from public.conversations c
      where c.id = messages.conversation_id
        and (c.business_id = (select auth.uid()) or c.freelancer_id = (select auth.uid()))
        and not public.is_blocked_with(
          case when c.business_id = (select auth.uid()) then c.freelancer_id else c.business_id end
        )
    )
  );

-- ===========================================================================
-- T27 — recent-jobs ticker: recent completed jobs, no people
-- ===========================================================================

-- T27: recent-jobs ticker on the freelancer feed — "✓ Menü çekimi ·
-- Beylikdüzü · 2 gün önce", built from real completed jobs.
--
-- Shape: a SECURITY DEFINER function, not a view.
-- * job_completions is readable only by the job's two participants
--   (job_completions_sel_participant), and closed gigs only by their owner or
--   applicants, so a security_invoker view would show each caller almost
--   nothing. The ticker needs rows across all users, so something has to run
--   with the owner's rights.
-- * A security-definer view would bypass RLS on every table it touches, for
--   every column list PostgREST can ask for, and is flagged by Supabase's
--   security advisor (0010_security_definer_view). A function returns a fixed
--   row type: exactly title, category, district and completed_at, nothing
--   else, however it's called.
-- * No person is exposed: no names, no ids (gig, business, freelancer or
--   conversation), no description or price. Only jobs that both sides
--   confirmed (completed_at set) within the last 30 days, newest first, at
--   most 20 rows. Gigs of deleted accounts (profiles.deleted_at) are left out.
-- * authenticated only: anon (and public) get no EXECUTE. search_path is
--   pinned per the SECURITY DEFINER rule.

create or replace function public.recent_completed_jobs()
returns table (
  title text,
  category text,
  district text,
  completed_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select g.title, g.category, g.district, jc.completed_at
  from public.job_completions jc
  join public.gigs g on g.id = jc.gig_id
  join public.profiles p on p.id = g.business_id
  where jc.completed_at is not null
    and jc.completed_at > now() - interval '30 days'
    and p.deleted_at is null
  order by jc.completed_at desc
  limit 20;
$$;

revoke all on function public.recent_completed_jobs() from public, anon;
grant execute on function public.recent_completed_jobs() to authenticated;

-- The ticker's ordering: completed jobs, newest first.
create index job_completions_completed_idx on public.job_completions (completed_at desc)
  where completed_at is not null;

-- ===========================================================================
-- T30 — deleted users' still-valid tokens can't read or write anything
-- ===========================================================================

-- T30: close the post-deletion token window.
--
-- delete-account (T13) anonymizes the profile, sets deleted_at and bans the
-- auth user, but an access token issued before that stays valid until it
-- expires (up to 1 h). Until now the database still treated that token as a
-- normal user: it could read the feed/profiles/chats and, with a modified
-- client, write — e.g. put its blanked name/bio back.
--
-- Fix, in the database rather than the app:
--   1. current_user_not_deleted(): true unless the caller's own profile has
--      deleted_at set. "Not deleted" rather than "has a profile", so a
--      brand-new user can still create their profile row.
--   2. One RESTRICTIVE policy per RLS table. Postgres ANDs restrictive
--      policies with the existing permissive ones, so every current policy
--      keeps its meaning and just gains "and the caller isn't deleted".
--      `for all` on purpose: this is a single cross-cutting guard, and four
--      identical per-operation copies would add nothing but drift risk
--      (the one-policy-per-operation rule is about permissive policies,
--      which are OR-ed). Wrapped in (select ...) so it's evaluated once per
--      statement, like (select auth.uid()).
--   3. SECURITY DEFINER functions bypass RLS, so every client-callable one
--      checks the helper itself: writers raise 42501, readers return
--      nothing. (create_conversation_for_interest is trigger-only and runs
--      after an interests insert, which the restrictive policy already
--      refuses.)
-- service_role bypasses RLS, so the delete-account function is unaffected.
-- Realtime postgres_changes are filtered by RLS per subscriber, so a deleted
-- user's open chat subscription stops receiving rows too.

create or replace function public.current_user_not_deleted()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select not exists (
    select 1 from public.profiles p
    where p.id = auth.uid()
      and p.deleted_at is not null
  );
$$;

revoke all on function public.current_user_not_deleted() from public, anon;
grant execute on function public.current_user_not_deleted() to authenticated;

create policy "profiles_deny_deleted_user" on public.profiles
  as restrictive
  for all to authenticated
  using ((select public.current_user_not_deleted()))
  with check ((select public.current_user_not_deleted()));

create policy "gigs_deny_deleted_user" on public.gigs
  as restrictive
  for all to authenticated
  using ((select public.current_user_not_deleted()))
  with check ((select public.current_user_not_deleted()));

create policy "interests_deny_deleted_user" on public.interests
  as restrictive
  for all to authenticated
  using ((select public.current_user_not_deleted()))
  with check ((select public.current_user_not_deleted()));

create policy "conversations_deny_deleted_user" on public.conversations
  as restrictive
  for all to authenticated
  using ((select public.current_user_not_deleted()))
  with check ((select public.current_user_not_deleted()));

create policy "messages_deny_deleted_user" on public.messages
  as restrictive
  for all to authenticated
  using ((select public.current_user_not_deleted()))
  with check ((select public.current_user_not_deleted()));

create policy "job_completions_deny_deleted_user" on public.job_completions
  as restrictive
  for all to authenticated
  using ((select public.current_user_not_deleted()))
  with check ((select public.current_user_not_deleted()));

create policy "reviews_deny_deleted_user" on public.reviews
  as restrictive
  for all to authenticated
  using ((select public.current_user_not_deleted()))
  with check ((select public.current_user_not_deleted()));

create policy "push_tokens_deny_deleted_user" on public.push_tokens
  as restrictive
  for all to authenticated
  using ((select public.current_user_not_deleted()))
  with check ((select public.current_user_not_deleted()));

create policy "reports_deny_deleted_user" on public.reports
  as restrictive
  for all to authenticated
  using ((select public.current_user_not_deleted()))
  with check ((select public.current_user_not_deleted()));

create policy "blocks_deny_deleted_user" on public.blocks
  as restrictive
  for all to authenticated
  using ((select public.current_user_not_deleted()))
  with check ((select public.current_user_not_deleted()));

-- Client-callable SECURITY DEFINER writers: same bodies as before, plus the guard.

create or replace function public.confirm_job_complete(p_conversation_id uuid)
returns public.job_completions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_conv public.conversations;
  v_result public.job_completions;
  v_uid uuid := auth.uid();
begin
  if not public.current_user_not_deleted() then
    raise exception 'Account deleted' using errcode = '42501';
  end if;
  select * into v_conv from public.conversations c where c.id = p_conversation_id;
  if v_conv.id is null then
    raise exception 'Conversation not found';
  end if;
  if v_uid <> v_conv.business_id and v_uid <> v_conv.freelancer_id then
    raise exception 'Not a participant of this conversation';
  end if;

  insert into public.job_completions (conversation_id, gig_id, business_id, freelancer_id)
  values (v_conv.id, v_conv.gig_id, v_conv.business_id, v_conv.freelancer_id)
  on conflict (conversation_id) do nothing;

  update public.job_completions
  set
    business_confirmed = business_confirmed or (v_uid = v_conv.business_id),
    freelancer_confirmed = freelancer_confirmed or (v_uid = v_conv.freelancer_id)
  where conversation_id = v_conv.id
  returning * into v_result;

  if v_result.business_confirmed and v_result.freelancer_confirmed and v_result.completed_at is null then
    update public.job_completions
    set completed_at = now()
    where conversation_id = v_conv.id
    returning * into v_result;
  end if;

  return v_result;
end;
$$;

create or replace function public.mark_conversation_read(p_conversation_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if not public.current_user_not_deleted() then
    raise exception 'Account deleted' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.conversations c
    where c.id = p_conversation_id
      and (c.business_id = v_uid or c.freelancer_id = v_uid)
  ) then
    raise exception 'Not a participant of this conversation';
  end if;

  update public.messages
  set read_at = now()
  where conversation_id = p_conversation_id
    and sender_id <> v_uid
    and read_at is null;
end;
$$;

create or replace function public.register_push_token(p_token text, p_platform text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if not public.current_user_not_deleted() then
    raise exception 'Account deleted' using errcode = '42501';
  end if;
  if v_uid is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;

  insert into public.push_tokens (user_id, token, platform, updated_at)
  values (v_uid, p_token, p_platform, now())
  on conflict (token) do update
    set user_id = excluded.user_id,
        platform = excluded.platform,
        updated_at = now();
end;
$$;

-- Client-callable SECURITY DEFINER readers: same results as before for
-- everyone else, nothing for a deleted caller.

create or replace function public.is_blocked_with(p_other uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.current_user_not_deleted() and exists (
    select 1 from public.blocks b
    where (b.blocker_id = auth.uid() and b.blocked_id = p_other)
       or (b.blocker_id = p_other and b.blocked_id = auth.uid())
  );
$$;

create or replace function public.has_applied_to_gig(p_gig_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.current_user_not_deleted() and exists (
    select 1 from public.interests i
    where i.gig_id = p_gig_id
      and i.freelancer_id = auth.uid()
  );
$$;

create or replace function public.recent_completed_jobs()
returns table (title text, category text, district text, completed_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select g.title, g.category, g.district, jc.completed_at
  from public.job_completions jc
  join public.gigs g on g.id = jc.gig_id
  join public.profiles p on p.id = g.business_id
  where jc.completed_at is not null
    and jc.completed_at > now() - interval '30 days'
    and p.deleted_at is null
    and public.current_user_not_deleted()
  order by jc.completed_at desc
  limit 20;
$$;
