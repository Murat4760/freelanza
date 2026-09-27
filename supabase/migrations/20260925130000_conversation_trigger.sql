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
