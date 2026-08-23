# Freelanza — Supabase Setup Walkthrough

A complete, first-time setup guide for connecting the Freelanza beta (V1) to its Supabase backend. Takes roughly 10–15 minutes. Steps are numbered continuously — follow them top to bottom.

**You'll need:**

- A computer with this repo checked out, Node.js and npm working
- A phone with the **Expo Go** app installed (Google Play on Android, App Store on iOS)
- A free Supabase account (created below)

> ⚠️ **SECURITY WARNING — read this once, remember it always:** Only the **anon public key** (also called the **publishable key**) ever goes in your `.env` file. **Never** place the **service_role** key anywhere in this app. The service_role key bypasses all security rules and must never ship in a mobile app. Everything in this guide uses only the anon/publishable key.

---

## Part 1 — Create your Supabase project (Steps 1–4)

1. Go to **https://supabase.com** in your browser and click **Start your project** (top right). Sign up with email or GitHub — the free tier is enough for Freelanza.
2. Once you land on the dashboard (**supabase.com/dashboard**), click **New project**.
3. Fill in the form:
   - **Organization:** leave the default.
   - **Name:** anything you like, e.g. `freelanza`.
   - **Database Password:** click Generate a password and save it somewhere safe (the app never uses it directly, but keep it anyway).
   - **Region:** pick whichever is geographically closest to you.
   - Click **Create new project**.
4. Wait 1–2 minutes while the project provisions. When the project home page loads, continue below.

---

## Part 2 — Run the database schema (Steps 5–8)

5. In the left sidebar of your project dashboard, click **SQL Editor** (the `>_` terminal-style icon).
6. Click **New query** to open a blank editor pane.
7. On your computer, open `supabase/schema.sql` from the repo root in your code editor. Select **all** of its contents, copy them, and paste into the Supabase SQL editor.
8. Click **Run** (bottom right of the editor, or press `Ctrl+Enter` / `Cmd+Enter`). You should see a green **Success. No rows returned** message.

   **Verify it worked:** click **Table Editor** in the left sidebar — you should now see the app's three tables listed there, each with Row Level Security enabled (the schema sets this up for you).

   > Run the schema **once** per project. If you're unsure whether it already ran, check the Table Editor first — if the tables are already there, skip this part.

---

## Part 3 — Disable email confirmation (recommended for beta) (Steps 9–11)

9. In the left sidebar, click **Authentication** (the shield icon).
10. At the top of the Authentication page, click **Sign In / Providers** (on some dashboard versions this tab is simply called **Providers**).
11. Scroll to the **Email** provider card and toggle **Confirm email** to **OFF**, then click **Save**.

    - **Why:** during beta testing this lets every signup log straight in with no email round-trip.
    - **If you leave it ON:** signups won't be able to log in until they click a confirmation link sent to their email. The app handles this gracefully with a *"check your email"* message, but testers will have an extra step.

---

## Part 4 — Copy your API credentials (Steps 12–14)

12. In the **bottom-left corner** of the dashboard, click the gear icon (**Project Settings**).
13. In the settings sidebar, click **Data API** (some versions label this just **API**).
14. Copy two values using their **Copy** buttons:
    - **Project URL** — looks like `https://abcdefghijk.supabase.co`
    - **Project API keys** → the key labeled **`anon` / `public`** (on newer projects it's labeled **publishable**)

    Remember the warning at the very top of this document: this anon/publishable key is the **only** key that goes into your `.env`.

---

## Part 5 — Set up your `.env` file (Steps 15–17)

15. From the repo root, copy the example env file:

    ```bash
    cp .env.example .env
    ```

    (Windows PowerShell: `Copy-Item .env.example .env`)

16. Open `.env` and fill in the two values you copied in Steps 13–14. Variable names must match **exactly**:

    ```bash
    EXPO_PUBLIC_SUPABASE_URL=https://abcdefghijk.supabase.co
    EXPO_PUBLIC_SUPABASE_ANON_KEY=your-anon-or-publishable-key-here
    ```

17. If you had already started the app at any point, stop it and restart with a cleared cache — environment variables are read at startup:

    ```bash
    npx expo start -c
    ```

---

## Part 6 — First launch (Steps 18–21)

18. In a terminal at the repo root, install dependencies (first time only):

    ```bash
    npm install
    ```

19. Start the development server:

    ```bash
    npx expo start
    ```

20. Make sure **Expo Go** is installed on your phone (Google Play on Android, App Store on iOS).
21. Scan the QR code shown in the terminal:
    - **Android:** scan it from inside the Expo Go app.
    - **iPhone:** scan it with the built-in **Camera** app, then tap the banner that pops up to open Expo Go.

    Your phone and computer **must be on the same Wi-Fi network**.

When the app opens, you should land on the **Auth screen** — that's correct: with no session yet, the auth gate routes you to login/signup.

---

## Part 7 — Verification checklist (Steps 22–32)

You need **two accounts** (two different email addresses). One physical phone is fine — just log out and back in between roles. Role selection happens **once per account**.

### Account A — Business Owner

22. Tap **Sign Up**, enter an email and password. You'll be taken to the **Role Selection** screen — choose **Business Owner** and enter your full name. You should land in the business tabs.
23. Open the **My Gigs** tab — the list starts empty. Tap the floating **+** button and post a gig (pick a category: Web Dev, UGC/Content, Social Media, or Other — and fill in the details).
24. Confirm the gig now appears in **My Gigs** with a status badge showing **Open** and an interest count of **0**.

### Account B — Freelancer

25. Go to the **Profile** tab and tap **Log out**. Sign up again with a **second email address**. On Role Selection, choose **Looking for Work** and enter a full name.
26. Open the **Browse Gigs** tab. Pull down to refresh — Account A's gig should appear, newest first.
27. Tap **I'm Interested**. The button should lock into **Interested ✓**.
28. Try tapping it again (and try force-closing/reopening the app). It should remain locked with no change — the database's unique constraint blocks any duplicate interest row.

### Back to Account A

29. Log out of Account B and log back in as Account A. Logging in should take you **straight to the business tabs** — role selection is skipped on login.
30. Check **My Gigs**: the interest count should now read **1**. Tap the gig — the detail view should list **interested freelancer names**, including Account B's full name.
31. Open the **Profile** tab and confirm your name and role display correctly, then confirm **Log out** returns you to the Auth screen.

### Recap

- [ ] Business account signs up → role selection → business tabs
- [ ] Gig posted via floating **+** → shows in My Gigs with Open badge, 0 interests
- [ ] Freelancer account signs up → role selection → freelancer tabs
- [ ] Gig appears in Browse Gigs (newest first, pull-to-refresh works)
- [ ] **I'm Interested** locks to **Interested ✓**
- [ ] Duplicate tap does nothing (blocked by unique constraint)
- [ ] Business sees interest count 1 **and** the freelancer's name on gig detail
- [ ] Login skips role selection
- [ ] Logout works from the Profile tab

If every box checks out, your Supabase backend is fully wired up. 🎉

---

## Part 8 — Troubleshooting

### 1. Error on launch about a missing Supabase URL or key

**Cause:** `.env` doesn't exist, the variable names are misspelled, or the app was started before `.env` was created/saved.

**Fix:** Confirm `.env` exists at the repo root with exactly `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY`, both filled in. Then fully restart with a cleared cache:

```bash
npx expo start -c
```

### 2. `relation "..." does not exist`

**Cause:** `supabase/schema.sql` was never run — or was run in a different Supabase project than the one in your `.env`.

**Fix:** Repeat Part 2 in the **correct** project's SQL Editor (the same project whose URL is in your `.env`). Confirm afterwards via the Table Editor that the three tables exist.

### 3. Signup appears stuck — account created but you can't get in

**Cause:** Email confirmation is still **ON** in your Supabase Authentication settings (Step 11).

**Fix — Option A (recommended for beta):** go to **Authentication → Sign In / Providers → Email**, toggle **Confirm email** off, save, and try signing up again.

**Fix — Option B:** leave confirmation on, check the tester's inbox (and spam folder) for the Supabase confirmation email, tap the link, then log in. While waiting, the app shows a *"check your email"* message — that's expected behavior, not a bug.

### 4. Browse Gigs feed is empty

Possible causes, in order of likelihood:

- **The gig isn't open anymore.** The feed shows **open gigs only**, newest first — closed gigs are filtered out. Post a fresh test gig.
- **You're not actually logged in.** Row Level Security protects every table, so an unauthenticated session sees no rows. Make sure you're signed in as a freelancer, then pull-to-refresh.
- **Wrong project.** Double-check that your `.env` points at the same Supabase project where the gig was posted (compare the Project URL against the dashboard tab you posted it in).