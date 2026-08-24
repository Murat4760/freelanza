# Freelanza

A two-sided gig marketplace mobile app. Local business owners post service gigs (web dev, UGC/content, social media, other); freelancers browse open gigs and tap **I'm Interested**. V2 adds in-app messaging and honor-system ratings/reviews on top of the V1 gig marketplace.

## Features

**Business owners**

- Sign up → one-time role selection → role-specific home
- Post gigs (category picker: web dev, UGC/content, social media, other) via floating **+**
- **My Gigs** tab: list with status badge + interest counts
- Tap a gig for detail + names of interested freelancers
- **Messages** tab: one conversation per matched freelancer, realtime chat, unread badges
- **Profile** tab: name, role, average rating + reviews received, logout

**Freelancers**

- Sign up → one-time role selection → role-specific home
- **Browse Gigs** tab: open gigs, newest first, pull-to-refresh
- **I'm Interested** button locks to **Interested ✓** after tapping
- Duplicate interest taps blocked by a DB unique constraint
- **Messages** tab: same as above, one thread per business match
- **Profile** tab

**Both roles (in a shared conversation thread)**

- Realtime message thread (Supabase Realtime), auto-scrolling, unread tracking
- Two-sided **mark complete**: both business and freelancer independently confirm before either can review
- **Leave a review** (1–5 stars + comment) once both sides have confirmed — enforced in RLS, not just the UI
- Reviews are public (visible to any signed-in user) and shown on the reviewee's Profile tab

## Tech stack

- Expo SDK 57 (managed workflow, runs in Expo Go)
- React Native 0.86
- TypeScript
- Supabase (email/password auth + Postgres with RLS)
- React Navigation (native stack + bottom tabs)

## Prerequisites

- Node 20+
- Expo Go installed on your phone
- Free Supabase account (supabase.com)

## Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create and configure a Supabase project — full walkthrough in [`SUPABASE_SETUP.md`](SUPABASE_SETUP.md). Short version:
   - Create a project at supabase.com
   - Open the SQL Editor, paste and run `supabase/schema.sql` (once)
   - Recommended for beta: in Authentication settings, disable email confirmation so signup logs straight in. If left ON, users must confirm via email before logging in — the app handles this with a "check your email" message
   - Copy the Project URL + anon/publishable key from the project's API settings into `.env`

3. Configure environment:

   ```bash
   cp .env.example .env
   ```

   Set `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY`. Use the anon public key ONLY — never `service_role`.

4. Start:

   ```bash
   npx expo start
   ```

   Scan the QR code with Expo Go (Android) or Camera (iOS). Phone and computer must be on the same network.

> Changed `.env`? Restart with `npx expo start -c`.

## Project structure

```
App.tsx                     # providers + navigation
src/
  lib/
    supabase.ts             # Supabase client
  context/
    AuthContext.tsx         # session + profile state
  navigation/
    RootNavigator.tsx       # auth gate: no session -> Auth; session without profile -> RoleSelection;
                            #   then business tabs or freelancer tabs by role
  screens/
    auth/                   # signup / login / check-your-email
    business/               # business-owner tab screens
    freelancer/             # freelancer tab screens
    shared/                 # screens used by both roles (Profile, Messages, chat thread, review form)
  components/               # shared UI
  types/                    # shared TypeScript types
supabase/
  schema.sql                # tables + RLS policies — run once in the Supabase SQL editor
```

## Scope

### In V1

- Email/password auth with one-time role selection (Business Owner / Looking for Work + full name); login skips role selection
- Gig posting by category, gig listing with status + interest counts
- Interest expression by freelancers; owners see interested freelancer names on their own gigs
- RLS on all three tables

### In V2

- In-app messaging: one conversation per freelancer/gig match, realtime via Supabase Realtime, unread counts
- Two-sided job completion (`confirm_job_complete` RPC) and honor-system 1–5 star reviews, gated in RLS on mutual confirmation
- Average rating + review list on the Profile tab

### Explicitly out of scope (by design)

- Payments / escrow (reviews are honor-system until this exists)
- Verification badges
- Push notifications
- Password reset

## Demo data

`scripts/seed-demo-data.sql` seeds 9 named demo accounts (businesses +
freelancers, all `(demo)`-suffixed, one shared password) plus realistic gigs
and interests — useful for showing the app to people without an empty state.
This data is currently live on the Supabase project. **Wipe it before real
public launch** (a shared demo password across named accounts is fine for a
demo, not for production) — the script's header has the exact cleanup query.

## Testing the two-sided flow

Requires two accounts (two devices, or log out between roles):

1. **Account A**: sign up → select **Business Owner**, enter full name.
2. **Account B**: sign up → select **Looking for Work**, enter full name.
3. As A: go to **My Gigs**, tap the floating **+**, post a gig.
4. As B: go to **Browse Gigs** (feed is newest-first; pull to refresh), find the gig, tap **I'm Interested** — the button locks to **Interested ✓**.
5. As A: tap the gig in **My Gigs** → Account B's name appears in the interested-freelancer list.

Quick sanity checks while you're at it:

- The interest button locks to **Interested ✓** and stays locked across refreshes (the DB unique constraint backs it up if the same account taps from another device).
- A can only read interests on their own gigs; other businesses' interest lists are invisible (RLS).
- Logging back in skips role selection.

6. As B: go to **Messages** — a conversation with A appears automatically (created from the match in step 4). Send a message.
7. As A: go to **Messages**, open the thread — B's message appears with an unread badge on the list beforehand; opening the thread marks it read.
8. Either side taps **Mark complete**; the other side does the same. Once both have confirmed, a **Review** button appears for each side.
9. Leave a review (1–5 stars) — check the reviewee's **Profile** tab shows the updated average and the review in the list.

`scripts/test-authz-v2.sh` runs the same checks as a live API-level pentest (attacker cross-user isolation, not just RLS policy inspection) against the messaging/reviews tables — same standard as `scripts/test-authz.sh` for V1.