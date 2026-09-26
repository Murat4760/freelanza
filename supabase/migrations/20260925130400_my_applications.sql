-- T11: "Başvurularım" — a freelancer sees every gig they showed interest in,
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
