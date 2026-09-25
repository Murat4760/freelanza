-- T08: profile fields (district, bio, Instagram, skills) + a soft-delete marker.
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
