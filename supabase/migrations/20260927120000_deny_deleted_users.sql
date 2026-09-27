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
