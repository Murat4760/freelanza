-- T10: gig district, on-site flag, price, and the launch categories.
--
-- Permissions don't change: a business already inserts/updates its own gigs
-- through the table-level grants + gigs_ins_own_business / gigs_upd_own, and
-- those cover the new columns the same way (only on its own rows).
alter table public.gigs
  add column district text,                             -- null only on gigs posted before T10
  add column is_onsite boolean not null default true,   -- true = the freelancer works at the business
  add column price_try integer;                         -- whole Turkish lira, optional (not a payment)

-- gigs.category had no CHECK. The app only ever offered web_dev,
-- ugc_content, social_media and other, all still allowed, so existing rows
-- pass. A value the app never offered could only have come from a hand-made
-- REST call; it is folded into 'other' first so adding the CHECK can't fail
-- halfway through applying this migration.
update public.gigs
set category = 'other'
where category not in (
  'web_dev', 'ugc_content', 'social_media', 'photography', 'menu_design', 'video_reels', 'other'
);

-- Same district list and order as profiles_district_valid (src/lib/districts.ts).
alter table public.gigs
  add constraint gigs_category_valid check (
    category in (
      'web_dev', 'ugc_content', 'social_media', 'photography', 'menu_design', 'video_reels', 'other'
    )
  ),
  add constraint gigs_district_valid check (
    district is null or district in (
      'Beylikdüzü', 'Avcılar', 'Esenyurt', 'Büyükçekmece', 'Küçükçekmece',
      'Başakşehir', 'Bahçelievler', 'Bakırköy', 'Beyoğlu', 'Kadıköy', 'Diğer'
    )
  ),
  add constraint gigs_price_try_range check (price_try is null or price_try between 0 and 1000000);

-- Feed filters: open gigs, newest first, narrowed by category or district.
-- Partial indexes stay small (closed gigs are left out).
create index gigs_open_category_created_idx on public.gigs (category, created_at desc)
  where status = 'open';
create index gigs_open_district_created_idx on public.gigs (district, created_at desc)
  where status = 'open';
