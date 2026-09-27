-- Freelanza demo/seed data — NOT part of the app, NOT run automatically.
--
-- Inserts real rows directly into the live Supabase project (real auth
-- users, real profiles/gigs/interests rows) so every screen keeps reading
-- genuine Supabase data — there's just more of it to look at for a demo.
-- Nothing in the app itself was changed for this; the app never knows this
-- data is "seed" data versus data a real user typed in.
--
-- Run once, from the Supabase SQL Editor (Dashboard -> SQL Editor -> New
-- query -> paste this whole file -> Run), or via the CLI:
--   supabase db execute --file scripts/seed-demo-data.sql
-- It's safe to run more than once — every insert is ON CONFLICT DO NOTHING,
-- keyed on the fixed ids/emails below.
--
-- All 10 seed accounts share one password: DemoPass123! (the 10th, at the
-- end of this file, is frozen in the "deleted" state for the T30 authz test)
-- All emails are on the fake .demo TLD on purpose, so nothing here can ever
-- land in a real inbox (password reset, etc.) if someone ever triggers one.
--
-- >>> STATUS: currently seeded on the live project, kept on purpose for now
-- >>> (useful for demoing the app to people). MUST be wiped before real
-- >>> public launch — a shared password across 9 named accounts is fine for
-- >>> a demo, not for production. Run the cleanup block below at that point.
--
-- To remove all of this later (before real users join), run:
--   delete from public.interests where freelancer_id in (select id from public.profiles where full_name like '%(demo)%');
--   delete from public.gigs where business_id in (select id from public.profiles where full_name like '%(demo)%');
--   delete from public.profiles where full_name like '%(demo)%';
--   delete from auth.users where email like '%@freelanza.demo';
-- (auth.identities rows cascade-delete with their auth.users row.)

-- ---------------------------------------------------------------------------
-- Auth users — created the same way GoTrue creates a real signup (bcrypt
-- password via pgcrypto, matching identities row), just pre-confirmed so
-- there's no "check your email" step for demo accounts.
-- ---------------------------------------------------------------------------

insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
)
values
  ('5dc681ef-437b-4188-92c5-8c1f750b3f45', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'murad.demo@freelanza.demo', extensions.crypt('DemoPass123!', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('fad5c303-ad4b-4778-941b-9b8d3e063948', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'aylin.demo@freelanza.demo', extensions.crypt('DemoPass123!', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('72eed12c-3e5b-4484-94c1-ca5d935ccf73', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'nigar.demo@freelanza.demo', extensions.crypt('DemoPass123!', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('aae9dfa5-c947-4b4e-a55a-798e724f291d', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'emre.demo@freelanza.demo', extensions.crypt('DemoPass123!', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('06ad2ec5-9afc-49c0-abdb-cd54c61d594b', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'kerem.demo@freelanza.demo', extensions.crypt('DemoPass123!', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('72825775-0f7d-45d6-b2ff-174aef491b73', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'sevinc.demo@freelanza.demo', extensions.crypt('DemoPass123!', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('1d22555c-2fc9-4921-b6dc-b3bdb3013721', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'elvin.demo@freelanza.demo', extensions.crypt('DemoPass123!', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('524c197b-7b1d-43d7-8f36-da13de90eb26', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'zeynep.demo@freelanza.demo', extensions.crypt('DemoPass123!', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{}', now(), now()),
  ('5be51d3f-ac51-403f-9aae-9ae0af4c3dbd', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'rauf.demo@freelanza.demo', extensions.crypt('DemoPass123!', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{}', now(), now())
on conflict (id) do nothing;

-- GoTrue treats these varchar columns as non-null in practice (a real signup
-- always sets them to '', never leaves them NULL) — without this, login
-- fails with a 500 "Database error querying schema" even though nothing
-- here is NOT NULL at the schema level. Learned the hard way running this.
update auth.users set
  confirmation_token = coalesce(confirmation_token, ''),
  recovery_token = coalesce(recovery_token, ''),
  email_change_token_new = coalesce(email_change_token_new, ''),
  email_change = coalesce(email_change, ''),
  reauthentication_token = coalesce(reauthentication_token, '')
where email like '%@freelanza.demo';

insert into auth.identities (id, user_id, provider_id, provider, identity_data, created_at, updated_at)
select gen_random_uuid(), u.id, u.id::text, 'email',
       jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true, 'phone_verified', false),
       now(), now()
from auth.users u
where u.email in (
  'murad.demo@freelanza.demo', 'aylin.demo@freelanza.demo', 'nigar.demo@freelanza.demo', 'emre.demo@freelanza.demo',
  'kerem.demo@freelanza.demo', 'sevinc.demo@freelanza.demo', 'elvin.demo@freelanza.demo',
  'zeynep.demo@freelanza.demo', 'rauf.demo@freelanza.demo'
)
on conflict (provider_id, provider) do nothing;

-- ---------------------------------------------------------------------------
-- Profiles — "(demo)" suffix on every name makes seed data unmistakable
-- everywhere it's displayed, and doubles as the cleanup key above.
-- ---------------------------------------------------------------------------

insert into public.profiles (id, role, full_name) values
  ('5dc681ef-437b-4188-92c5-8c1f750b3f45', 'business',   'Murad Guluzade (demo)'),
  ('fad5c303-ad4b-4778-941b-9b8d3e063948', 'business',   'Kahve Durağı — Aylin Şahin (demo)'),
  ('72eed12c-3e5b-4484-94c1-ca5d935ccf73', 'business',   'Vintage Köşe Butik — Nigar Əliyeva (demo)'),
  ('aae9dfa5-c947-4b4e-a55a-798e724f291d', 'business',   'Parlaq Ajans — Emre Yıldız (demo)'),
  ('06ad2ec5-9afc-49c0-abdb-cd54c61d594b', 'freelancer', 'Kerem Doğan (demo)'),
  ('72825775-0f7d-45d6-b2ff-174aef491b73', 'freelancer', 'Sevinc Məmmədova (demo)'),
  ('1d22555c-2fc9-4921-b6dc-b3bdb3013721', 'freelancer', 'Elvin Hüseynov (demo)'),
  ('524c197b-7b1d-43d7-8f36-da13de90eb26', 'freelancer', 'Zeynep Arslan (demo)'),
  ('5be51d3f-ac51-403f-9aae-9ae0af4c3dbd', 'freelancer', 'Rauf Quliyev (demo)')
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- Gigs — mixed Turkish/English, across all 3 real categories, mostly open.
-- ---------------------------------------------------------------------------

insert into public.gigs (id, business_id, title, description, category, budget_note, status) values
  ('07d313e5-00d2-480f-ae19-31c61199a8e5', '5dc681ef-437b-4188-92c5-8c1f750b3f45',
   'Yeni başlayan bir SaaS için tanıtım web sitesi',
   'Basit, tek sayfalık bir landing page istiyoruz: özellikler, fiyatlandırma, iletişim formu. Mobil uyumlu olmalı.',
   'web_dev', '₺4000-6000 est.', 'open'),

  ('03feac3b-c60c-4509-b4c5-588ccdeafb5b', '5dc681ef-437b-4188-92c5-8c1f750b3f45',
   'Ürün lansmanı için Instagram Reels serisi',
   '3 kısa reels: ürün tanıtımı, kullanım anı, müşteri yorumu. Elimizde ham çekimler var, kurgu ve metin sizden.',
   'ugc_content', '₺2000-3000 est.', 'open'),

  ('680ffc6a-d188-4486-ac3e-d8990f44ebca', 'fad5c303-ad4b-4778-941b-9b8d3e063948',
   'Kafe için Instagram içerik üretimi',
   'Haftada 3 kısa reels: kahve hazırlama süreci, günün tatlısı, mekan atmosferi. Ekipman bizde, sadece çekim ve kurgu.',
   'ugc_content', '₺1500-2500 est.', 'open'),

  ('29b215af-0267-4d1a-80aa-bd2ef41e1d60', 'fad5c303-ad4b-4778-941b-9b8d3e063948',
   'Haftalık menü paylaşımları için sosyal medya yönetimi',
   'Instagram ve Facebook hesaplarımızın haftalık paylaşım takvimini yönetecek biri arıyoruz. Görsel bizde, metin ve paylaşım sizde.',
   'social_media', '₺1800-2800 est.', 'open'),

  ('cd016a4a-4bf0-435c-89b5-043f4d2a78a2', '72eed12c-3e5b-4484-94c1-ca5d935ccf73',
   'Butik için e-ticaret web sitesi yapımı',
   'Küçük bir giyim butiği için basit bir e-ticaret sitesi: ürün listesi, sepet, WhatsApp üzerinden sipariş.',
   'web_dev', '₺8000-12000 est.', 'open'),

  ('e0824694-2146-4ea1-a874-b1a3f274e03f', '72eed12c-3e5b-4484-94c1-ca5d935ccf73',
   'Yeni koleksiyon için ürün fotoğrafı ve reels çekimi',
   'Sonbahar koleksiyonu için 20 ürün fotoğrafı ve 2 kısa tanıtım reels. Stüdyo bizde.',
   'ugc_content', '₺3000-4000 est.', 'closed'),

  ('44e729a8-a335-4225-8ff6-5fca2886658e', 'aae9dfa5-c947-4b4e-a55a-798e724f291d',
   'Restoran müşterimiz için web sitesi yapımı',
   'Ajansımız adına bir restoran müşterisi için menü + rezervasyon formu içeren bir site lazım. Tasarım bizde, kodlama sizde.',
   'web_dev', null, 'open'),

  ('d31670c3-cde9-41f5-b8e7-2055f69b47b5', 'aae9dfa5-c947-4b4e-a55a-798e724f291d',
   'Küçük işletme müşterileri için sosyal medya hesap yönetimi',
   'Portföyümüzdeki 2-3 küçük işletme için aylık içerik takvimi ve paylaşım yönetimi. Uzun vadeli işbirliğine açığız.',
   'social_media', '₺5000-7000 est. / ay', 'open'),

  ('bdc89ad9-989b-4e92-ba12-8493ed9101f0', 'fad5c303-ad4b-4778-941b-9b8d3e063948',
   'Kış menüsü lansmanı için UGC videolar',
   'Yeni kış menümüzü tanıtan 4 kısa, samimi tarzda video. Daha önce UGC deneyimi olanları tercih ederiz.',
   'ugc_content', '₺2500-3500 est.', 'closed')
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- Interests — varied counts per gig (0, 1, and 2+), including interest shown
-- on gigs that are now closed, so the close-gig feature has real history.
-- ---------------------------------------------------------------------------

insert into public.interests (gig_id, freelancer_id) values
  ('07d313e5-00d2-480f-ae19-31c61199a8e5', '06ad2ec5-9afc-49c0-abdb-cd54c61d594b'), -- Kerem -> Murad's SaaS site
  ('03feac3b-c60c-4509-b4c5-588ccdeafb5b', '72825775-0f7d-45d6-b2ff-174aef491b73'), -- Sevinc -> Murad's Reels
  ('03feac3b-c60c-4509-b4c5-588ccdeafb5b', '1d22555c-2fc9-4921-b6dc-b3bdb3013721'), -- Elvin  -> Murad's Reels
  ('680ffc6a-d188-4486-ac3e-d8990f44ebca', '72825775-0f7d-45d6-b2ff-174aef491b73'), -- Sevinc -> Kahve Durağı content
  ('29b215af-0267-4d1a-80aa-bd2ef41e1d60', '524c197b-7b1d-43d7-8f36-da13de90eb26'), -- Zeynep -> Kahve Durağı social
  ('29b215af-0267-4d1a-80aa-bd2ef41e1d60', '5be51d3f-ac51-403f-9aae-9ae0af4c3dbd'), -- Rauf   -> Kahve Durağı social
  ('cd016a4a-4bf0-435c-89b5-043f4d2a78a2', '06ad2ec5-9afc-49c0-abdb-cd54c61d594b'), -- Kerem  -> Butik website
  ('e0824694-2146-4ea1-a874-b1a3f274e03f', '1d22555c-2fc9-4921-b6dc-b3bdb3013721'), -- Elvin  -> Butik reels (closed)
  ('d31670c3-cde9-41f5-b8e7-2055f69b47b5', '524c197b-7b1d-43d7-8f36-da13de90eb26'), -- Zeynep -> Ajans social mgmt
  ('bdc89ad9-989b-4e92-ba12-8493ed9101f0', '72825775-0f7d-45d6-b2ff-174aef491b73')  -- Sevinc -> Kahve Durağı winter UGC (closed)
on conflict (gig_id, freelancer_id) do nothing;
-- Note: "Restoran müşterimiz için web sitesi yapımı" (gig 7) intentionally
-- has zero interests, for a realistic mix.

-- ---------------------------------------------------------------------------
-- T30: one account frozen in the "deleted, token still valid" state, used by
-- scripts/test-authz-v2.sh. A real deletion (delete-account Edge Function)
-- also bans the login; this one is deliberately NOT banned, so the test can
-- still get a fresh JWT and prove the database itself refuses a deleted user.
-- Same password as the others. Name keeps "(demo)" so the cleanup block above
-- removes it too.
-- ---------------------------------------------------------------------------

insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
)
values
  ('3f0c2b9e-7d41-4a8e-9c55-1e2d3a4b5c6d', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'silinmis.demo@freelanza.demo', extensions.crypt('DemoPass123!', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{}', now(), now())
on conflict (id) do nothing;

update auth.users set
  confirmation_token = coalesce(confirmation_token, ''),
  recovery_token = coalesce(recovery_token, ''),
  email_change_token_new = coalesce(email_change_token_new, ''),
  email_change = coalesce(email_change, ''),
  reauthentication_token = coalesce(reauthentication_token, '')
where email = 'silinmis.demo@freelanza.demo';

insert into auth.identities (id, user_id, provider_id, provider, identity_data, created_at, updated_at)
select gen_random_uuid(), u.id, u.id::text, 'email',
       jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true, 'phone_verified', false),
       now(), now()
from auth.users u
where u.email = 'silinmis.demo@freelanza.demo'
on conflict (provider_id, provider) do nothing;

insert into public.profiles (id, role, full_name, deleted_at) values
  ('3f0c2b9e-7d41-4a8e-9c55-1e2d3a4b5c6d', 'freelancer', 'Silinmiş kullanıcı (demo)', now())
on conflict (id) do nothing;
