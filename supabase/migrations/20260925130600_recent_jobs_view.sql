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
