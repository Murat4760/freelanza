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
