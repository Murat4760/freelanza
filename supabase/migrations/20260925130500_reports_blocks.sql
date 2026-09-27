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
