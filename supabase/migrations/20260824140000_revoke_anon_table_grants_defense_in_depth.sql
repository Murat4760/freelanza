-- Defense-in-depth, same reasoning as the existing TRUNCATE revoke: `anon`
-- should have zero ability to touch any table in this app (every feature
-- requires auth). Today RLS already blocks anon on everything (verified live:
-- SELECT returns 0 rows, INSERT/UPDATE/DELETE are rejected or affect 0 rows)
-- because every policy is scoped `to authenticated` and none grant anon
-- anything. But Supabase grants anon raw table-level SELECT/INSERT/UPDATE/
-- DELETE by default at table creation — if RLS were ever accidentally
-- disabled on a table, that grant would become live immediately with no
-- further change needed. Close that gap explicitly rather than relying
-- solely on RLS staying enabled.
revoke select, insert, update, delete on
  public.profiles, public.gigs, public.interests,
  public.conversations, public.messages, public.job_completions, public.reviews
from anon;

revoke select, insert, update, delete, truncate on
  public.conversation_summaries, public.profile_ratings
from anon;
