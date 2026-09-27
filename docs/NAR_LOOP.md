# Nar launch loop

This file is both the **instructions** and the **state** for a `/loop` run of Claude Code in a cloud container. It lives in the repo at `docs/NAR_LOOP.md`, so progress survives context compaction and session restarts.

Repo `Murat4760/freelanza` · Expo SDK 54 · React Native 0.81 · Supabase · Audited 25 Sep 2026 against `master` @ 3ad5c98

---

## 0. Config (Murad fills this in BEFORE the first run)

| Key | Value | Notes |
|---|---|---|
| ANDROID_PACKAGE | `com.muradguluzade.nar` | **Permanent after the first Play upload.** Change it now or never. |
| APP_NAME | `Nar` | |
| LOGIN_METHOD | `email_otp` | `email_otp` = 6-digit code, no passwords (recommended). `password` = keep passwords, add a reset flow. |
| WORK_BRANCH | `claude/nar-launch-loop-h7s08g` | Was `nar-launch`. Overridden for this run: the cloud session may only push to its designated branch. Never commit to `master`. |
| EAS_BUILDS | `auto` | `auto` = build only if `EXPO_TOKEN` is set in the environment. `off` = never build. **This run: `EXPO_TOKEN` is not set → no builds.** |
| LIVE_DB | `off` | `off` = write migrations and functions to files only; Murad applies them. Never touch the live Supabase project. |

---

## 1. Loop Protocol (run exactly ONE iteration per `/loop` tick)

1. **Sync.** `git fetch` and check out `WORK_BRANCH`, creating it from `origin/master` if it doesn't exist. `git pull`. Run `npm install` if `package.json` changed since the last iteration.
2. **Resume check.** If any task is marked `[~]` (in progress), a previous iteration crashed. Inspect `git status` and `git diff`. Finish the task if the work is salvageable; otherwise `git checkout .` and restart it.
3. **Pick.** Take the **first** task in section 4 marked `[ ]` whose `needs:` tasks are all `[x]`. If none is pickable:
   - If every task is `[x]` or `[!]` → do **Finish** (step 9).
   - Otherwise (the only tasks left are waiting on a blocked dependency) → do **Finish** as well.
4. **Claim.** Change its box to `[~]`, then commit and push this file alone with the message `chore(loop): start Txx`.
5. **Build.** Implement the task, following the **Rules** (section 2).
   - If the task is too big for one iteration, split it in this file into `Txxa`, `Txxb`, … (each `[ ]`), do only `Txxa`, and mark `Txx` itself `[x] (split)`.
6. **Verify** (all must pass; all are cloud-safe):
   - `npx tsc --noEmit`
   - `npx expo export --platform android --output-dir /tmp/nar-export` (proves the JS bundle and imports resolve), then delete `/tmp/nar-export`.
   - For SQL tasks: re-read the migration against `supabase/schema.sql` for naming clashes, RLS on every new table, grants and revokes. Also extend `scripts/test-authz-v2.sh` with assertions for the new tables or policies. **Don't run the script**, since it needs the live DB.
   - If verification fails and you can't fix it this iteration: `git checkout .`, add a `retry:` note under the task, and set it back to `[ ]`. On the **second** failure, mark it `[!]` with the reason and move on next tick.
7. **Record.**
   - Mark the task `[x]` and put the short commit SHA after it.
   - Append to **section 5 (Manual steps)** anything Murad must do for this task: apply migration X, deploy function Y, set secret Z, configure webhook W. Include exact commands or clicks.
   - Append to **section 6 (Phone test checklist)** one line of what to tap on the phone to verify the task.
   - Commit code + this file together as `feat(Txx): <title>` (or `fix(...)`), then push.
8. **Schedule the next tick** as soon as allowed (60 s), or keep your own interval if the loop has one. **Never start a second task in the same iteration.**
9. **Finish.**
   - Write section 7 (Final report): what's done, what's `[!]` blocked and why, and which manual steps are still open.
   - Open a PR from `WORK_BRANCH` → `master` titled "Nar launch" with section 7 as the body. **Don't merge it.**
   - Then **stop the loop.**

**Hard stop conditions** (stop the loop immediately and write why in section 7): a secret shows up in the diff; you'd need to force-push; you'd need to touch `master`; or three tasks in a row end up `[!]`.

### 1b. Parallel mode (this run)

Murad asked for parallel agents, so this run replaces "one task per tick" with **waves**:

- The orchestrator (main session) owns this file, `WORK_BRANCH` and every push. Agents never edit this file.
- Each wave spawns one agent per independent task (or per chain of tasks that touch the same files), each in its own git worktree branched from the current `WORK_BRANCH` tip.
- Agents implement, run the section 6 verify steps in their worktree, and commit `feat(Txx): <title>` per task. They report manual steps and a phone-test line back to the orchestrator.
- The orchestrator cherry-picks each agent's commits onto `WORK_BRANCH`, resolves conflicts (mostly append-only: `tr.ts`, `en.ts`, `schema.sql`, `test-authz-v2.sh`), re-runs `tsc` + `expo export` on the merged tip, then records SHAs + sections 5/6 in one `chore(loop): record …` commit and pushes.
- Claims are batched per wave: `chore(loop): start T05, T06, …`.
- Large tasks are split per step 5 when that removes a file conflict between parallel agents.

---

## 2. Rules (apply to every task)

**Environment**
- This is a **cloud container**. There's no emulator, no phone and no display. **Ignore any instruction to launch an emulator**, including the old one in `CLAUDE.md` (T01 removes it).
- `LIVE_DB=off`: never run `supabase db push`, never deploy functions, never call the live project. Write the files and log the manual step.
- `EAS_BUILDS`: only run `eas build` in T04 and T29, and only if `EXPO_TOKEN` is set. Use `--profile preview --non-interactive --no-wait`, and log the build URL in section 5.
- Secrets: never write keys into the repo. `service_role` is used only inside Edge Functions, through `Deno.env`. Client env vars stay `EXPO_PUBLIC_*` and go into EAS env, not files.

**Code**
- Surgical changes only. Don't refactor code outside the task. Match the existing style: `StyleSheet`, `theme.ts` tokens, `useCallback`, and ref-based double-tap guards (see `BrowseGigsScreen`).
- Every DB change goes in a **new file** in `supabase/migrations/` (timestamp prefix) **and** is appended to `supabase/schema.sql`.
- Every new table gets RLS in the same migration, following the existing pattern: one policy per operation, `(select auth.uid())`, UPDATE policies with USING + WITH CHECK, `revoke ... from anon`, `revoke truncate`. Any `SECURITY DEFINER` function sets `search_path = public` and gets `revoke all ... from public, anon`.
- After T03, **no hardcoded user-facing strings**. Everything goes through `t()` with keys in both `tr.ts` and `en.ts`.
- Install native packages **only in T04**. Any later need for a new native package: stop, mark the task `[!]`, and explain why, because it forces Murad to rebuild his dev client.
- Use `npx expo install <pkg>`, never plain `npm i`, for anything with native code.
- Out of scope: payments, an admin panel, image uploads, dark mode, iOS-specific work.

**Motion (P3 tasks)**
- Constants live in `src/motion.ts`. UI springs use `{ damping: 16, stiffness: 180 }`; "pop" springs use `{ damping: 12, stiffness: 220 }`. Durations are 150–300 ms, never more than 400 ms.
- UI-thread worklets only (Reanimated). No JS-driven `Animated` loops.
- `useReducedMotion()` = true → replace motion with opacity fades.
- Haptics only on meaningful state changes, via `src/lib/haptics.ts`.
- No AI-generated images or video, no Lottie, no scroll-linked animations. Build everything from Views, react-native-svg and springs.
- Signature motif: **seeds**, small round Views. One `<Seeds>` component is reused everywhere.

---

## 3. Audit findings (context for the tasks, don't re-audit)

- **Auth:** the email-confirm link goes to Supabase's Site URL (localhost) and `detectSessionInUrl: false`, so signup is broken on phones. There's no password reset.
- **`AuthContext.fetchProfile`** treats network errors as "no profile". Offline users land on RoleSelection, and profile creation then fails with a duplicate key.
- **Play blockers:** no account deletion (in-app + web URL required), no report/block despite having chat (UGC policy), no privacy policy.
- **No push notifications at all.**
- **UI is English-only**, and dates use `toLocaleDateString()` with no locale.
- **The feed card hides the description**, so freelancers apply blind.
- **Ratings only show on your own profile**, and interest rows aren't tappable. There's no public profile, and no bio, district or Instagram fields.
- **`gigs.category` has no DB CHECK.** The categories don't match the launch wedge (photo, menu, Reels).
- **Conversation creation is client best-effort** (`ensureConversation`) plus a reconcile that upserts every interest on **every focus** of the Messages tab.
- **The chat uses `KeyboardAvoidingView behavior={undefined}` on Android** under SDK 54 edge-to-edge, so the input can hide behind the keyboard. It also has a hardcoded iOS offset of 90.
- **`ChatThreadScreen` loads messages only on mount**, so messages missed during a socket drop never appear.
- **Double fetch (effect + focus)** in `ConversationsListScreen` and `ProfileScreen`.
- **The chat input reuses `TextField` with `label=""`** and a negative-margin hack.
- **Raw Postgres/Supabase error strings are shown to users.**
- **`src/lib/supabase.ts` throws at import if env is missing.** `.env` is gitignored, so EAS builds need EAS env vars.
- **`profiles` is readable by every authenticated user** (`profiles_sel_all`), so a phone number must never go there.
- **FKs to `profiles` have no ON DELETE behaviour.**
- **ObsidianUI (obsidianui.dev) is web-only** (React + Tailwind) and can't be used in React Native. Its Text Reel and Draggable Marquee ideas are rebuilt natively in T21 and T27.

---

## 4. Tasks

Status: `[ ]` todo · `[~]` in progress · `[x]` done (SHA) · `[!]` blocked (reason)

### Foundation

- [x] **T01 Update CLAUDE.md** · 5837738
  - Replace the emulator section with: "Cloud container: no emulator. Verify with `tsc` + `expo export`. Murad tests on his phone with a dev build."
  - Add the Code rules from section 2 and the rename to Nar. Point to `docs/NAR_LOOP.md` as the work plan.

- [x] **T02 Rename + EAS config** · needs: T01 · ea99051
  - note: `expo-splash-screen` was not installed, so T02 installed it (`EXPO_OFFLINE=1 npx expo install expo-splash-screen`) — the plugin can't resolve otherwise, and no dev client exists yet, so nothing needs rebuilding.
  - `app.json`: `name` = APP_NAME, `slug: "nar"`, `scheme: "nar"`, `android.package` = ANDROID_PACKAGE, `android.versionCode: 1`, and the `expo-splash-screen` plugin wired to `assets/splash-icon.png`.
  - `eas.json` with three profiles:
    - `development`: `developmentClient: true`, APK
    - `preview`: APK, internal distribution
    - `production`: AAB, `autoIncrement`
  - Replace the "Freelanza" text in the UI.
  - Log in section 5 that `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` must be set as EAS env vars for all three environments.

- [x] **T03 i18n** · needs: T02 · (split)
  - Add `src/i18n/tr.ts` and `src/i18n/en.ts` (flat key → string), plus `src/i18n/index.ts` exporting `t(key, params?)`. Default to `tr`, with `en` only as a fallback when the device language isn't Turkish (`expo-localization` is installed in T04; until then, hardcode `tr`).
  - Move **every** existing user-facing string in all screens and components to keys, and write natural Turkish, not literal translation.
  - Add a date helper `formatDate` / `formatTime` using `tr-TR` and replace every `toLocale*` call.
  - split (parallel mode — one agent per screen group, each owning one pre-made section of `tr.ts`/`en.ts`):
    - [x] **T03a** · 1cf5af1 · i18n scaffold: `src/i18n/{index,tr,en}.ts`, `t()`, `formatDate`/`formatTime`, `common.*` keys (orchestrator)
    - [x] **T03b** · fca21c0 · strings: auth + role screens, `AuthContext`, `RootNavigator`, `components/*`, `lib/validation.ts`, `lib/categories.ts`
    - [x] **T03c** · 2387e27 · strings: `MyGigs`, `GigDetail`, `PostGig`, `BrowseGigs`
    - [x] **T03d** · 5facd39 · strings: `ConversationsList`, `ChatThread`, `Profile`, `ReviewForm`

- [x] **T04 Install all native dependencies at once** · needs: T03 · 4ea18af
  - result: all 12 packages at SDK 54 pins (reanimated ~4.1.1, worklets 0.5.1, gesture-handler ~2.28.0, keyboard-controller 1.18.5, svg 15.12.1, notifications ~0.32.17, …). `@gorhom/bottom-sheet` 5.2.14 installed (peer `react-native-reanimated >=4.0.0-`) → T17 uses it. `sonner-native` **not** installed: ≥0.25 needs `react-native-worklets >=0.6.1`, SDK 54 pins 0.5.1, and 0.23 predates Reanimated 4 → T16 builds a small toast. No `babel.config.js`: SDK 54's `babel-preset-expo` adds the worklets plugin automatically. `expo-doctor`: 16/18 pass; the 2 failures are network-only (`api.expo.dev` blocked in the container). `EXPO_TOKEN` unset → no dev-client build started.
  - Run `npx expo install` for: `react-native-reanimated react-native-worklets react-native-gesture-handler expo-haptics expo-linear-gradient react-native-svg react-native-keyboard-controller expo-notifications expo-device expo-localization expo-font`
  - Also `expo-dev-client` (added by the orchestrator: the `development` EAS profile has `developmentClient: true`, which needs it).
  - note: `api.expo.dev` is blocked by the container proxy, so run Expo CLI with `EXPO_OFFLINE=1` (it falls back to `bundledNativeModules.json`, which is the SDK 54 source of truth anyway).
  - Bottom sheet: check that the current `@gorhom/bottom-sheet` supports Reanimated 4. If it does, install it. If not, note it here; T17 will build the sheet from Reanimated + Gesture Handler instead.
  - Toasts: same compatibility check for `sonner-native`. If it's incompatible, T16 builds a small toast component.
  - Add the required babel/app.json plugin config: the Reanimated/worklets plugin per its current docs, the `expo-notifications` plugin, and `GestureHandlerRootView` + `KeyboardProvider` in `App.tsx`. Wire `expo-localization` into `t()`.
  - Run `npx expo-doctor` and fix what it flags.
  - If `EXPO_TOKEN` is set: start `eas build --profile development -p android --no-wait` and log the URL in section 5. **This is the dev client Murad installs once.**

### P0: Launch blockers

- [x] **T05 Fix fetchProfile error handling** · needs: T03 · bbc6b84
  - also: a `profileLoading` gate state (no RoleSelection flash while the profile loads after sign-in); a failed refetch keeps the already-loaded profile; `signOut` clears the local session even offline.
  - `fetchProfile` returns `{ profile, error }`. On error, `RootNavigator` shows a retry screen instead of RoleSelection.

- [x] **T06 Auth per LOGIN_METHOD** · needs: T05 · d1d3994
  - `sendEmailCode` / `verifyEmailCode` in `AuthContext`; `OtpInput` (one hidden `TextInput`, 6 boxes, paste/autofill); wrong and expired codes share GoTrue's `otp_expired` so the app shows one message; same email re-entered within 60 s skips the resend; `AuthScreen` uses keyboard-controller's `KeyboardAvoidingView` (RN's doesn't resize under SDK 54 edge-to-edge).
  - `email_otp`:
    - `AuthScreen` has an email step → `signInWithOtp({ email, options: { shouldCreateUser: true } })` → a 6-digit code step → `verifyOtp({ email, token, type: 'email' })`.
    - Code input: 6 boxes, auto-advance, paste support, and a resend button with a 60 s countdown.
    - Remove the password fields and `passwordError`.
  - `password`: add "Şifremi unuttum" (forgot password) using `resetPasswordForEmail` + OTP type `recovery` + a new-password screen.
  - Section 5: the email template must include `{{ .Token }}`; "Confirm email" settings as they apply to the chosen method; and **custom SMTP is required**, because Supabase's built-in email is rate-limited for testing only.

- [x] **T07 Conversation trigger** · needs: T03 · a9bfd62
  - policy decision: `conversations_ins_freelancer_matched` **dropped** and INSERT revoked — nothing in the app inserts conversations any more, so least privilege wins over "harmless". Verified on local Postgres 16: trigger opens exactly one conversation, both participants see it, direct insert → permission denied, duplicate interest → 23505 (already treated as success), function not callable as RPC.
  - Migration: a `SECURITY DEFINER` function + `after insert on interests` trigger that inserts the conversation (`on conflict do nothing`).
  - Delete `reconcileFreelancerConversations` and the `ensureConversation` call and file.
  - Update the RLS insert policy on `conversations` only if it's now unused (keep it if harmless, and say which).

- [x] **T08 Profile fields + edit profile** · needs: T03 · bd62b7b
  - skills: max 10 items, each 1–40 chars (fits T10's longest template name), no commas/NULLs — enforced by one CHECK regex over the items joined with U+001F. Grants: UPDATE only `full_name, district, bio, instagram, skills`; INSERT only `id, role, full_name, district` (closes a signup-time `deleted_at` write). Profile tab is now a `ProfileTab` stack (Profile → EditProfile). Verified on local Postgres: own edits OK; role/deleted_at/created_at writes denied; bad instagram/district/bio/skills → 23514.
  - Migration on `profiles`:
    - `district` text with a CHECK in: Beylikdüzü, Avcılar, Esenyurt, Büyükçekmece, Küçükçekmece, Başakşehir, Bahçelievler, Bakırköy, Beyoğlu, Kadıköy, Diğer
    - `bio` ≤ 500 characters
    - `instagram` ≤ 30 characters, matching `^[A-Za-z0-9._]+$`
    - `skills` text[]
    - `deleted_at` timestamptz
  - Column grants: update allowed on `full_name, district, bio, instagram, skills` only. Never `role`, never `deleted_at`.
  - Add district to RoleSelection, plus an **Edit profile** screen reachable from Profile.
  - **No phone number anywhere.**

- [x] **T09 Public profile + visible ratings** · needs: T08 · a7668b8
  - the BrowseGigs tab is now a `BrowseTab` stack (BrowseGigs → PublicProfile); `Stars`/`ReviewItem`/`initials` moved out of ProfileScreen for reuse.
  - Add a `PublicProfileScreen({ userId })`: name, role, district, bio, an Instagram link (`Linking.openURL`), rating, and the reviews list. Reuse the parts of `ProfileScreen`, including `Stars`.
  - Open it from: GigDetail interest rows (make them tappable), the chat header, and the business name on feed cards.
  - Show the rating inline ("★ 4.8 · 12") in the interest rows, on the feed card (business rating) and in the chat header, using the `profile_ratings` view.
  - Add a "Mesaj gönder" (send message) button that finds the conversation for (gig, freelancer) and navigates across tabs to `MessagesTab` → `ChatThread`.

- [x] **T10 Gig fields, categories, templates, filters** · needs: T08 · f545f99
  - suggested prices: menu shoot 3.500 ₺, 4 Reels 5.000 ₺, QR menu 2.500 ₺, Google İşletme profili 1.500 ₺ (labelled "Önerilen fiyat"). The migration first maps any non-launch category (only possible via a hand-made API call) to `other`, so the CHECK can't fail on live data.
  - Migration on `gigs`:
    - A CHECK on `category` in `web_dev, ugc_content, social_media, photography, menu_design, video_reels, other`
    - `district` (same list as T08)
    - `is_onsite` boolean, default true
    - `price_try` int, nullable, 0–1,000,000
  - Update `src/lib/categories.ts` and `types/models.ts` to match.
  - `PostGigScreen`: template chips that prefill title, description, category and suggested price, with editable fields:
    - Menü fotoğraf çekimi (menu photo shoot, 20–25 items), ~3,500 TL
    - 4 Reels paketi (4-Reels pack)
    - QR menü tasarımı (QR menu design)
    - Google İşletme profili kurulumu (Google Business profile setup)
    - Label prices as suggestions.
  - Feed: category chips + a district filter, with the user's own district first. Cards show district, the on-site badge and the price.

- [x] **T11 My applications** · needs: T10 · d65d22f
  - SELECT path: a new read-only policy `gigs_sel_applied` via a small `SECURITY DEFINER` helper `has_applied_to_gig()` that only checks the caller's own application (an inline `exists` recursed through the `interests` policy; a `security_invoker` view would still hide closed gigs). Side effect: a freelancer's chat for a gig closed after they applied now stays in Mesajlar (marked closed) instead of vanishing.
  - A segmented control on BrowseGigs: "Açık işler / Başvurularım" (open gigs / my applications). The applications view includes closed gigs I applied to (this needs a SELECT path: an RLS tweak or a `security_invoker` view joining `interests` → `gigs` for the caller; choose whichever is least permissive).

- [x] **T12 Report + block** · needs: T09 · 0eb93da (+ schema.sql merge repair in the next commit)
  - block check is a `SECURITY DEFINER` `is_blocked_with(p_other)` that only answers for pairs including the caller (nobody can probe whether two others blocked each other); `messages_ins_participant` recreated with it. Reports: insert-only into the columns the app sends; a message can be attached only if the reporter can see it and the reported user sent it. Verified on local Postgres both directions + unblock.
  - Migration:
    - `reports` (`reporter_id`, `reported_user_id`, `message_id` nullable, `reason` ≤ 500, `created_at`): insert-own only, **no select for clients**.
    - `blocks` (`blocker_id`, `blocked_id`, unique pair, no self-block): select/insert/delete for your own rows.
    - Update `messages_ins_participant` to deny sending when either side has blocked the other.
  - UI: a "…" menu in the chat header and on the public profile with "Şikayet et" (report, with a reason picker) and "Engelle / Engeli kaldır" (block / unblock). Blocked conversations are hidden from the list.

- [x] **T13 Account deletion** · needs: T08, T12 · 4b74916
  - **ban, not delete**: `profiles.id → auth.users` has no ON DELETE and many tables point at `profiles`; deleting the auth user fails with an FK error (confirmed locally). The function anonymizes the profile, sets `deleted_at`, closes open gigs (which removes them from the open-only feed — no feed change needed), deletes push tokens, bans the login ~100 years, rewrites the email to `deleted-<id>@deleted.invalid` (so the person can sign up fresh with their real email later) and revokes sessions. Idempotent.
  - known gap: an access token issued before deletion stays valid ≤ 1 h; a modified client could edit the blanked profile in that window. Fix later by adding `deleted_at is null` to `profiles_upd_own`.
  - Edge Function `supabase/functions/delete-account` that verifies the caller's JWT and uses `service_role` from env. Steps: anonymize the profile (`full_name = 'Silinmiş kullanıcı'`, clear bio/instagram/skills, set `deleted_at`), close their open gigs, delete their push tokens (after T14, or guard it), then delete or ban the auth user so they can't log back in. **FKs must not break**, so check whether deleting the auth user is blocked by `profiles.id → auth.users`; if it is, ban instead, and explain.
  - UI: "Hesabımı sil" (delete my account) in Profile with a typed confirm (the user types "SİL").
  - Hide `deleted_at` users' gigs from the feed.
  - Section 5: the deploy command, plus the need for a web deletion page URL on the Play listing.

- [x] **T14 Push notifications** · needs: T04, T07 · 5c7595f
  - token ownership moves between accounts on the same phone through a `SECURITY DEFINER` `register_push_token()` RPC (a plain upsert can't see the previous owner's row under RLS, so the token would stay stuck on the old account); tokens are never readable by others; the DB checks the Expo token format. Permission: one short rationale `Alert`, then the OS dialog, once per device, after the first successful interest / gig post / message. Foreground: banner for everything except messages of the chat already open. Trigger mechanism: **Supabase Database Webhooks** (dashboard) → Edge Function `notify` with an `x-webhook-secret` header — no secrets in SQL. Edge Function tested under Node with mocks (no `deno` in the container).
  - Migration: `push_tokens` (`user_id`, `token` unique, `platform`, `updated_at`) with RLS for your own rows.
  - Client: ask for permission after the first successful action (not at launch), register the Expo push token, and upsert it. Tapping a notification deep-links into the chat or gig.
  - Edge Function `notify`: triggered on `interests` INSERT (→ the business: "X işine başvurdu", X applied to your gig) and on `messages` INSERT (→ the recipient, with a preview). Skip the send if the recipient is blocked or deleted. Uses the Expo Push API.
  - Trigger mechanism: `pg_net` from a migration, or a dashboard Database Webhook. Pick one and document the setup in section 5, including the shared-secret header.
  - Section 5: Firebase project + FCM V1 key uploaded to EAS.

### P2: Bug fixes

- [x] **T15 Chat and list reliability** · needs: T04 · (split)
  - Use react-native-keyboard-controller in `ChatThreadScreen` and drop the iOS offset of 90.
  - Refetch messages when the screen gains focus and when `AppState` goes back to active.
  - Remove the duplicate `useEffect` loads where `useFocusEffect` already loads (`ConversationsListScreen`, `ProfileScreen`).
  - Give the chat its own `ChatInput` component (no `TextField` hack).
  - Add a `friendlyError(err)` in `src/lib/errors.ts` that maps common Supabase/Postgres codes (23505, 23514, 42501, network) to Turkish `t()` messages, and use it everywhere `error.message` is shown.
  - split (so feature agents running in parallel can use the helper from day one):
    - [x] **T15a** · 4a8378a · `src/lib/errors.ts` `friendlyError()` + `errors.*` keys (orchestrator)
    - [x] **T15b** · b95ae5d · needs: T04, T05, T06, T07, T08 · everything else in T15: keyboard-controller chat, refetch on focus/AppState, dedupe loads, `ChatInput`, and apply `friendlyError` at every existing `error.message` call site

### P3: Premium motion and UX

- [x] **T16 Motion foundation** · needs: T04 · (split)
  - `src/motion.ts` (springs, durations)
  - `src/lib/haptics.ts` (`tap`, `select`, `success`, `warning`, `heavy`; haptics stay on under reduce motion, only visual motion is reduced)
  - `src/components/Seeds.tsx` (burst / bounce / confetti modes, driven by props)
  - The toast system (sonner-native or custom per T04): slides in from the top with a spring. Replace transient `ErrorText` uses with it; keep field validation inline.
  - split (the ErrorText sweep touches every screen, so it waits until the P0 screen work has merged):
    - [x] **T16a** · 12fee8a · needs: T04 · `motion.ts`, `haptics.ts`, `Seeds`, custom toast + host in `App.tsx`
    - [!] **T16b** · deferred to post-beta · needs: T15b, T16a · replace transient `ErrorText` uses with toasts
    - T16a API (for later tasks): `springs.ui` / `springs.pop` (both carry `mass: 1` — Reanimated 4's default mass is 4, which would make the plan's springs sluggish), `durations.{fast,base,slow}`, `fadeTiming` (uses `ReduceMotion.Never` so the reduced-motion fade isn't snapped to its end); `import * as haptics from '../lib/haptics'` → `tap/select/success/warning/heavy()`; `<Seeds mode="burst|confetti|bounce" trigger={n} onDone count size radius color style />`; `toast.show(msg, { tone, durationMs })`, `toast.error/success/info`, `toast.hide()`.

- [x] **T17 Gig detail bottom sheet** · needs: T10, T16 · 79f501b
  - Interested moved into the sheet (freelancers now apply after reading the full description; the card shows a 2-line preview + "Ayrıntılar ›"); a failed tap shows a toast. Android back handled via `BackHandler`. The sheet's optional `rating` prop isn't wired yet.
  - Tapping a feed card opens a sheet at 60% that can be dragged to 92%, with the backdrop fading to 40%. It shows the full description, district, on-site badge, price, and the business with its rating.
  - The Interested button is pinned at the bottom.
  - Cards scale to 0.97 while pressed. Drag-to-close uses a velocity spring.

- [x] **T18 "I'm Interested" moment** · needs: T17 · 3a23f4d
  - The button springs into a check pill (the width animates, the label crossfades, the SVG check draws via `strokeDashoffset`).
  - 6–8 seeds burst out and fade within 450 ms, with a `success` haptic.

- [!] **T19 Staggered lists** · needs: T16 · deferred to post-beta
  - Feed, conversations and reviews: `FadeInDown.springify()` with a 35 ms × index delay, first 8 items only, first load only.
  - `FadeOut` on exit and `LinearTransition` for siblings.

- [!] **T20 Skeletons** · needs: T16 · deferred to post-beta
  - Card-shaped skeletons with an `expo-linear-gradient` shimmer (1.2 s loop) for the feed, conversations and profile. Keep a spinner only for the initial auth check.

- [x] **T21 Chat alive** · needs: T15, T16 · 8b42e0e
  - typing uses its own broadcast channel `typing:<conversationId>` (the chat channel has a per-mount topic suffix, so both phones would never share it). It's a public broadcast channel: someone who knew a conversation UUID could see *that* someone is typing (no content). Making it private needs Realtime RLS — a later DB change.
  - New bubbles scale in from 0.85 → 1, anchored at the bottom corner on their own side.
  - The send button is dim when the input is empty and springs to primary when there's text. On press: `tap` haptic plus an arrow nudge.
  - Typing indicator: 3 seeds bouncing, driven by Realtime **broadcast** on the conversation channel (throttled 1 per 2 s, hidden after 4 s idle). No DB writes.
  - Rolling-digit unread badge (each digit is a vertical strip that springs to the new value), used in the conversation rows.

- [x] **T22 Hold-to-confirm + completion confetti** · needs: T16 · 6003821
  - screen readers get an "activate" action that confirms directly; confetti once per conversation per device (AsyncStorage).
  - Replace the Mark-complete modal with a press-and-hold button: the fill sweeps across in 1.2 s, releasing early springs it back, `select` haptics fire at 33% and 66%, and `success` fires at the end.
  - When both sides have confirmed, play a one-time seed confetti (~24 seeds, gravity, 1.2 s), then slide in the "Review X" button.

- [x] **T23 Star rating input** · needs: T16 · 3dc1337
  - Tapped stars pop in sequence (1 → 1.3 → 1, 40 ms stagger), and dragging across the stars sets the value, with a `select` haptic on each change.

- [x] **T24 Animated tab bar** · needs: T21 · e527f1c
  - known: while a chat is open, the tab badge can briefly count a message the chat is still marking read; it clears when you leave the chat.
  - A custom `tabBar`: a sliding pill indicator (spring), an icon bounce on the active tab, and a rolling-digit unread badge on the Messages tab.

- [x] **T25 Role selection doors** · needs: T16 · 52a6498
  - flow change: tapping a card now only chooses the role; the Continue button (which slides up) submits.
  - Press scales the card to 0.97. Once selected, the card grows slightly with a primary border and the other fades to 50%. The Continue button slides up after a choice is made.

- [x] **T26 Pomegranate pull-to-refresh (feed only)** · needs: T16 · 059de94
  - gesture-driven (Android clamps overscroll, so a scroll-offset header never moves); riskiest piece — untested on a device.
  - An SVG pomegranate outline fills with seeds as you pull. At the threshold it cracks (scale pop + `heavy` haptic), and the seeds orbit while loading.

- [x] **T27 Recent-jobs ticker** · needs: T10, T16 · 7df99d8
  - `SECURITY DEFINER` function `recent_completed_jobs()` (not a definer view — Supabase's advisor flags those): exactly title/category/district/completed_at, last 30 days, max 20, deleted businesses excluded, authenticated only.
  - A thin auto-scrolling strip on top of the feed: "✓ Menü çekimi · Beylikdüzü · 2 gün önce" (menu shoot · Beylikdüzü · 2 days ago), built from **real** completed `job_completions` (this needs a `security_invoker` view exposing only title, category, district and completed_at; no names). It's draggable and resumes after release. Hidden when there are fewer than 3 items.

- [!] **T28 Heading typeface** · needs: T04 · deferred to post-beta
  - Add one display face for headings only (for example Bricolage Grotesque via `@expo-google-fonts`, if the package exists; otherwise choose a comparable one). **Verify the ğ ş ı İ ç ö ü glyphs.** Body text stays on the system font.
  - Update the design-decision comment in `theme.ts`. Keep the palette; the terracotta accent is already pomegranate-adjacent.

### Pre-launch hardening (added by Murad, 27 Sep 2026)

- [x] **T30 Close the post-deletion token window** · needs: T13 · 47fe3dd
  - `current_user_not_deleted()` + one **restrictive** `*_deny_deleted_user` policy per RLS table (ANDed with the existing permissive policies, so nothing else changes; `for all` on purpose — one cross-cutting guard, not four drifting copies). Client-callable SECURITY DEFINER writers raise 42501, readers return nothing. "Not deleted" rather than "has a profile", so new users can still create theirs. Verified on local Postgres: the deleted user reads 0 rows from all 10 tables + both views, can't restore its profile, can't insert, RPCs refused; active users and brand-new users unaffected.
  - A deleted user's still-valid JWT (≤ 1 h after deletion) must not read or write anything: a `deleted_at IS NULL` check via a helper function used by policies (and by the SECURITY DEFINER RPCs, which bypass RLS). Assertions in `scripts/test-authz-v2.sh`.

- [x] **T31 expo-updates** · needs: T04 · 6e4e87f
  - `expo-updates` ~29.0.20; `runtimeVersion: { policy: 'appVersion' }`; `channel` development/preview/production in `eas.json`. `updates.url` is left for `eas update:configure` (needs the EAS project) — with no URL expo-updates stays disabled, so nothing breaks before then.
  - Install and configure `expo-updates`: `runtimeVersion` policy `appVersion`, EAS Update channels matching the `eas.json` profiles. EAS Update commands in section 5. (Native package — explicitly requested; needs a dev-client rebuild.)

- [x] **T32 Pull-to-refresh fallback flag** · needs: T26 · 3004d1e
  - `USE_POMEGRANATE_REFRESH` at the top of `BrowseGigsScreen.tsx`; `false` → stock `RefreshControl`. Both values type-check and bundle. It's a JS-only change, so after T31 it can be flipped with an EAS Update, no rebuild.
  - One constant switches the feed from the pomegranate pull-to-refresh to the default `RefreshControl`, in case it misbehaves on real Android.

### Wrap-up

- [x] **T29 Final audit** · needs: all tasks above are `[x]` or `[!]` (incl. T30–T32) · results in section 7
  - Run `tsc`, `expo-doctor` and `expo export`.
  - Grep for leftover hardcoded strings outside `src/i18n`, for any `service_role` / secret patterns, and for `console.log`.
  - Make sure `supabase/schema.sql` matches the migrations.
  - If `EXPO_TOKEN` is set: start a `preview` build and log the URL.
  - Then do Loop Protocol step 9 (Finish).

---

## 5. Manual steps for Murad (the loop appends here)

Already known before the loop starts:
- [ ] Google Play Console personal account + ID verification. The closed test needs **12+ testers for 14 days**.
- [ ] A privacy policy + KVKK aydınlatma metni (privacy notice) + an account-deletion web page on your domain.
- [ ] Check that the Supabase project region is EU (Frankfurt).
- [ ] TÜRKPATENT search for "NAR" in classes 9, 35 and 42.
- [ ] Put `EXPO_TOKEN` in the container environment if you want the loop to start builds.

**T04**
- [ ] Build and install the dev client once (it contains every native package the remaining tasks need): on your machine run `npx eas-cli@latest build --profile development -p android`, install the APK from the link on your phone, then run `npx expo start --dev-client` and scan the QR code. Rebuild only if a later task says so.

**Migrations (all tasks) — apply in filename order, never skip one.** Either paste each new file from `supabase/migrations/` into Supabase Dashboard → SQL Editor → New query → Run, or from your machine run `npx supabase link --project-ref pknvqspnqmxfoyfzkzzi` once, then `npx supabase db push`. After applying, run `./scripts/test-authz-v2.sh` (needs `.env`) and expect 0 failures.

**T06 (email code sign-in) — Supabase Dashboard**
- [ ] Authentication → Emails → Templates: in **both** "Magic Link" and "Confirm signup", put `{{ .Token }}` in the body (e.g. `Nar giriş kodun: {{ .Token }}`). New addresses get "Confirm signup", existing ones get "Magic Link".
- [ ] Authentication → Sign In / Providers → Email: keep the provider enabled (the authz test scripts still use password login for the demo accounts). Email OTP Length = **6**, Email OTP Expiration = **600** s.
- [ ] Same page: keep **Confirm email ON** — entering the code confirms the address and signs in, so it adds no step.
- [ ] Authentication → Emails → SMTP Settings: set up **custom SMTP** (e.g. Resend or Brevo on your domain). The built-in sender only mails team addresses with a tiny hourly cap. Keep "Minimum interval between emails" at 60 s (matches the resend countdown), then raise "Rate limit for sending emails" under Authentication → Rate Limits.
- [ ] No Site URL / redirect setup needed — the app never uses the email link.

**T08**
- [ ] Apply `20260925130100_profile_fields.sql` **before** installing a build with T08 — sign-up now sends `district`, so new sign-ups fail until the column exists. If the app says "column not found" afterwards, run `notify pgrst, 'reload schema';` in the SQL Editor.

**T14 (push notifications)**
- [ ] Apply `20260925130200_push_tokens.sql`.
- [ ] `npx supabase secrets set NOTIFY_WEBHOOK_SECRET=$(openssl rand -hex 32)` — keep the value for the webhooks below. (Optional: also set `EXPO_ACCESS_TOKEN` if you turn on Expo's enhanced push security.)
- [ ] `npx supabase functions deploy notify --no-verify-jwt`
- [ ] Dashboard → Database → Webhooks (click "Enable webhooks" if asked) → Create twice: `notify_interests` (table `interests`) and `notify_messages` (table `messages`); event **Insert**, type **Supabase Edge Functions**, function `notify`, POST, timeout 5000 ms, HTTP header `x-webhook-secret: <the value above>`. Don't add the service-key auth header.
- [ ] `npx eas-cli@latest init` (writes `extra.eas.projectId` into `app.json` — commit it). Without a projectId the app silently skips push registration.
- [ ] Firebase console → new project → add Android app `com.muradguluzade.nar` → download `google-services.json` to the repo root and add `"googleServicesFile": "./google-services.json"` under `expo.android` in `app.json`. Its API key is a public client identifier (Expo documents committing it); restrict that key to the Android app in Google Cloud Console. If you'd rather keep it out of git, it needs an EAS file env var + a small `app.config.js` — ask for that.
- [ ] Firebase → Project settings → Service accounts → Generate new private key → `npx eas-cli@latest credentials` → Android → Google Service Account → **FCM V1** → upload that JSON. (This one **is** a secret — never commit it.)
- [ ] Rebuild the dev client after adding `googleServicesFile` (native change): `npx eas-cli@latest build --profile development -p android`.

**T10 + T11**
- [ ] Apply `20260925130300_gig_fields.sql`, then `20260925130400_my_applications.sql`, **before** installing a build with T10 (posting a gig now sends `district`, `is_onsite`, `price_try`). If you see "column not found", run `notify pgrst, 'reload schema';`.

**T12**
- [ ] Apply `20260925130500_reports_blocks.sql`. Read reports in Dashboard → Table Editor → `reports` (clients can't read them).

**T13 (account deletion — Play blocker)**
- [ ] `npx supabase functions deploy delete-account` (keep "Verify JWT" ON; it only needs the keys Supabase injects automatically).
- [ ] Publish a public account-deletion web page and put its URL in Play Console → App content → Data safety → Account deletion.

**T27**
- [ ] Apply `20260925130600_recent_jobs_view.sql`.

**T30**
- [ ] Apply `20260927120000_deny_deleted_users.sql`.
- [ ] Re-run `scripts/seed-demo-data.sql` (adds the 10th demo account, frozen as deleted-but-not-banned, that the new T30 checks log in as), then `./scripts/test-authz-v2.sh` → expect 0 failures. Wipe all demo accounts before the public launch (cleanup block at the top of the seed file).

**T31 (EAS Update)**
- [ ] After `eas init`: `npx eas-cli@latest update:configure` — writes `updates.url` into `app.json`; commit it.
- [ ] Rebuild once (expo-updates is native): `npx eas-cli@latest build --profile development -p android` (and `--profile preview` for testers).
- [ ] Ship a JS-only fix without a rebuild:
  ```
  npx eas-cli@latest update --channel preview --environment preview --message "what changed"
  npx eas-cli@latest update --channel production --environment production --message "what changed"
  ```
  `--environment` matters: it loads the EAS env vars, so `EXPO_PUBLIC_SUPABASE_*` get baked into the update (without them the app throws at start). The app downloads the update on launch and applies it on the next launch.
- [ ] `runtimeVersion` = app `version`: an update only reaches builds with the same `version`. Whenever you add/upgrade a native package or change native config, bump `version` in `app.json` and rebuild; JS-only changes go out with `eas update`.

**T07**
- [ ] Apply `20260925130000_conversation_trigger.sql` (it also backfills conversations for every existing interest).

**T02**
- [ ] Create the EAS project once on your machine: `npx eas-cli@latest login` then `npx eas-cli@latest init` (writes `extra.eas.projectId` + `owner` into `app.json` — commit that).
- [ ] Set the Supabase env vars in EAS for **all three** environments (the app throws at startup without them, and `.env` is not uploaded):
  ```
  npx eas-cli@latest env:create --name EXPO_PUBLIC_SUPABASE_URL --value https://<ref>.supabase.co --environment development --environment preview --environment production --visibility plaintext
  npx eas-cli@latest env:create --name EXPO_PUBLIC_SUPABASE_ANON_KEY --value <anon-key> --environment development --environment preview --environment production --visibility sensitive
  ```

---

## 6. Phone test checklist (the loop appends one line per task)

- T01: nothing to tap (docs only).
- T02: after installing a build, the launcher label reads **Nar**, the splash is the pomegranate icon on warm paper (#F2ECD9), and the sign-in title says "Nar".
- T03: the whole app is in Turkish: sign-in reads "Giriş yap", tabs read "İlanlarım / Mesajlar / Profil" (business) or "İlanlar / Mesajlar / Profil" (freelancer), and every date looks like "25 Eyl 2026" with 24-hour times in chat.
- T04: the dev client opens the app normally (no red screen), and with the phone set to English the UI switches to English after relaunching.
- T05: sign in, turn on airplane mode, kill and reopen the app → "Profilini yükleyemedik" + "Tekrar dene"; airplane mode off, tap it → your tabs (not role selection); "Çıkış yap" there works even offline.
- T06: enter your email → "Kod gönder" → a 6-digit code arrives → paste or type it, it submits by itself → your tabs (a new address lands on role selection); a wrong code shows red boxes + "Kod yanlış ya da süresi dolmuş"; "Kodu tekrar gönder" appears only after 60 s; "E-postanı değiştir" goes back.
- T07: as a freelancer tap "İlgileniyorum" on a gig, open Mesajlar → the new chat is already there (pull to refresh once); as the business the same chat shows up in Mesajlar.
- T08: Profil → "Profili düzenle": set ilçe, bio, `@handle` and "Reels, menü fotoğrafı, reels" → save → Profil shows the ilçe, @handle, bio and two skill chips at once; a handle like "ali veli" shows an inline error; a brand-new sign-up must pick an ilçe before the role cards work.
- T14: phone A (freelancer) taps "İlgileniyorum" → allow notifications → close the app; phone B (business) gets "Yeni başvuru" and tapping it opens that gig; B sends a message → A gets a banner with B's name, tapping opens the chat; with that chat already open on A, no banner.
- T10: business → İlan ver → tap "Menü fotoğraf çekimi" → title, description, Fotoğraf çekimi, Yerinde and 3500 fill in ("Önerilen fiyat: 3.500 ₺"); post it; freelancer → İlanlar → the card shows Yerinde · ilçe · 3.500 ₺; category + ilçe chips filter; an empty combination offers "Filtreleri temizle".
- T11: freelancer → İlgileniyorum → Başvurularım lists it as Açık with the apply date; business closes it → pull to refresh → still listed as Kapandı, chat still in Mesajlar.
- T09: business → open a gig → tap an applicant → their profile with "★ 4,8 · 12", Instagram opens, "Mesaj gönder" opens the chat; freelancer → tap a business name on a feed card, and tap the chat header → the other person's profile.
- T12: in a chat → "…" → Engelle → confirm → the input becomes a notice, the chat disappears from Mesajlar, the other phone can't send; Engeli kaldır restores it; Şikayet et → pick a reason → "Şikayetin bize ulaştı".
- T13: Profil → Hesabımı sil → type "sil" → button enables → you land on sign-in; signing in with that email creates a fresh empty account (the old one stays banned); others see "Silinmiş kullanıcı" and that user's gigs are gone from the feed.
- T21: two phones in one chat → typing on A shows three bouncing seeds on B (gone within 4 s of stopping); new bubbles grow from their bottom corner; the send button springs to terracotta with text; the row badge rolls 1→2.
- T22: hold "Basılı tut, onayla" → fills over 1.2 s with ticks at ⅓ and ⅔; let go early → springs back; hold to the end → buzz + confirm; when the second side confirms → confetti once, then "Değerlendir" slides in; reopening shows no confetti.
- T24: switching tabs slides the pill and the icon hops; a message from the other phone rolls the Mesajlar badge up within ~1 s; it clears after reading.
- T17: tap a feed card → it shrinks while pressed → sheet opens at 60% with a dim backdrop, drags to 92%, closes on flick down / backdrop tap / Android back.
- T18: in the sheet tap İlgileniyorum → springs into a green "İlgini bildirdin ✓" pill, the check draws, seeds burst, buzz; reopening shows the pill without animation.
- T26: pull the feed down from the top → seeds fill the pomegranate, it cracks with a thump past the threshold, seeds orbit until loaded; check that a pull on a short list doesn't open a card on release.
- T27: with 3+ jobs completed in the last 30 days, a strip under the segments scrolls by itself; drag it sideways, it resumes after release.
- T30: sign in with the same test account on two phones → delete the account on phone A → on phone B (still "signed in") pull to refresh the feed and try to send a message → nothing loads and nothing sends.
- T31: after `update:configure` + a preview build: change any Turkish string, `eas update --channel preview --environment preview` → close and reopen the app twice → the new text shows.
- T32: set `USE_POMEGRANATE_REFRESH = false` → pull the feed → the standard Android spinner (terracotta) instead of the pomegranate.
- T15b: open a chat, tap the input → input bar and newest messages sit above the keyboard; airplane mode on, have the other side send two messages, airplane off and come back → both appear once, in order, and the unread badge clears.
- T23: Değerlendir → tap star 4 → stars 1–4 pop in turn; slide a finger across the row → stars follow with a tick per change; submit still works.
- T25: new user on role selection → press and hold a card (shrinks) → release: it grows with a terracotta border, the other fades, a tick, Continue slides up; Continue with empty name/ilçe shows inline errors.
- T16a: nothing visible on its own — see T16b (error toasts slide in from the top, tap or swipe up to close) and T18 (seed burst).

---

## 7. Final report (written by the loop at Finish)

**Nar launch — 27 Sep 2026.** Branch `claude/nar-launch-loop-h7s08g` → `master`, 50+ commits. Built by an orchestrator plus parallel agents in git worktrees (section 1b). Every task was verified with `tsc` + `expo export` before merging; every migration was applied to a local Postgres 16 with a Supabase shim, behaviour-tested as real users, and checked for `schema.sql` = migrations. **Nothing has run on a phone yet** — section 6 is the checklist.

### Done
- **Foundation:** T01 CLAUDE.md for the cloud workflow · T02 renamed to Nar (`com.muradguluzade.nar`), EAS profiles, splash · T03 full Turkish UI via `t()` (English fallback), `tr-TR` dates · T04 all native packages at once (+ `expo-dev-client`, `@gorhom/bottom-sheet`).
- **P0 launch blockers:** T05 retry screen instead of RoleSelection when the profile can't load · T06 passwordless 6-digit email code · T07 conversations created by a DB trigger · T08 district/bio/Instagram/skills + edit profile (column-level grants) · T09 public profiles + visible ratings · T10 gig district/on-site/price, launch categories, templates, feed filters · T11 "Başvurularım" incl. closed gigs · T12 report + block (enforced in the DB) · T13 in-app account deletion (anonymize + ban) · T14 push notifications (Edge Function + Database Webhooks).
- **P2:** T15 keyboard-safe chat, refetch on focus/foreground, `ChatInput`, `friendlyError` everywhere (no raw Postgres text reaches users).
- **P3 motion:** T16a motion tokens/haptics/Seeds/toast · T17 gig bottom sheet · T18 interested check-pill + seed burst · T21 live chat (bubbles, send button, typing seeds, rolling badge) · T22 hold-to-confirm + confetti · T23 draggable star rating · T24 animated tab bar · T25 role doors · T26 pomegranate pull-to-refresh · T27 recent-jobs ticker.
- **Pre-launch hardening:** T30 deleted users' still-valid tokens can't read or write anything (restrictive RLS + guarded RPCs) · T31 `expo-updates` (runtimeVersion = appVersion, channels per profile) · T32 one-constant fallback from the pomegranate to `RefreshControl`.

### Deferred `[!]` — post-beta (Murad's call, 27 Sep)
T16b (ErrorText → toasts), T19 (staggered lists), T20 (skeletons), T28 (heading typeface). All cosmetic; nothing depends on them.

### T29 audit
- `tsc --noEmit` ✅ · `expo export --platform android` ✅ · `expo install --check` ✅ (offline) · `expo-doctor` 16/18 — the 2 failures need `api.expo.dev`, which the container proxy blocks.
- `schema.sql` vs migrations: identical (`pg_dump` diff on a fresh DB each).
- Hardcoded strings outside `src/i18n`: none (only the brand name "Nar", district names stored as DB values, and comments).
- Secrets: no keys or secret files tracked; `service_role` appears only in comments and in the Edge Functions' `Deno.env` reads.
- `console.*`: one `__DEV__`-only warn in `src/lib/push.ts`; server-side `console.error` in the Edge Functions (Supabase function logs). No stray `console.log`.
- `EXPO_TOKEN` not set → no preview build started.

### Still open for Murad (details + exact commands in section 5)
1. Apply the 8 migrations in filename order: `…130000_conversation_trigger`, `…130100_profile_fields`, `…130200_push_tokens`, `…130300_gig_fields`, `…130400_my_applications`, `…130500_reports_blocks`, `…130600_recent_jobs_view`, `20260927120000_deny_deleted_users`. Re-run `scripts/seed-demo-data.sql`, then `./scripts/test-authz-v2.sh` → 0 failures.
2. Email code login: `{{ .Token }}` in the "Magic Link" and "Confirm signup" templates, OTP length 6, **custom SMTP**.
3. Edge Functions: `notify` (+ `NOTIFY_WEBHOOK_SECRET` + the two Database Webhooks) and `delete-account`.
4. `eas init` → EAS env vars for Supabase (3 environments) → Firebase + FCM V1 key → `eas update:configure` → build the dev client.
5. Play Console: account-deletion web page URL, privacy policy + KVKK notice, 12+ testers for 14 days.
6. Wipe the demo accounts (incl. the deleted test account) before the public launch.

### Known risks / follow-ups
- **T26 pomegranate** is the riskiest piece on real Android. If it misbehaves: `USE_POMEGRANATE_REFRESH = false` (T32) and ship it with `eas update`.
- **Typing indicator** uses a public Realtime broadcast channel: someone who knew a conversation UUID could see *that* someone is typing (never content). Private channels need Realtime RLS — a later DB change.
- **Tab badge** can briefly count a message the open chat is still marking read; clears on leaving the chat.
- **Behaviour changes to know:** Interested now lives in the gig sheet (not on the card); role cards choose, the Continue button submits; a chat for a gig closed after you applied stays in Mesajlar marked closed.
- **Turkish copy** is informal "sen" throughout — check it reads right for older shop owners.
- `AGENTS.md` still points at Expo v57 docs while the app is SDK 54 (flagged, not changed).
