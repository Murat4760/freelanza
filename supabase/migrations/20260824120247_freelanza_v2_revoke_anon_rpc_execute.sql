-- Supabase grants EXECUTE to anon/authenticated by default on function
-- creation; REVOKE ALL FROM PUBLIC does not remove that direct grant.
-- These RPCs must only be callable by signed-in users.
revoke execute on function public.confirm_job_complete(uuid) from anon;
revoke execute on function public.mark_conversation_read(uuid) from anon;
