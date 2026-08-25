-- Every other free-text field already had a length CHECK (messages.content,
-- 1-4000 chars) except these five, left unbounded since V1/V2. Without a
-- server-side cap, a direct REST call (the anon key ships inside any APK) can
-- insert a multi-MB string that then gets fetched and rendered by every
-- other user's client on their next feed/profile/review load -- a low-effort
-- storage-bloat and client-side DoS vector. Caps chosen generously above any
-- real use case; existing rows are all well under these limits.
alter table public.gigs
  add constraint gigs_title_length check (char_length(title) between 1 and 200),
  add constraint gigs_description_length check (char_length(description) between 1 and 5000),
  add constraint gigs_budget_note_length check (budget_note is null or char_length(budget_note) <= 200);

alter table public.profiles
  add constraint profiles_full_name_length check (char_length(full_name) between 1 and 100);

alter table public.reviews
  add constraint reviews_comment_length check (comment is null or char_length(comment) <= 2000);
