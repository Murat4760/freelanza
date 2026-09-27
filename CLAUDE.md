# Nar — Claude Code Project Instructions

The app formerly called Freelanza is now **Nar** (Android package `com.muradguluzade.nar`).
The work plan and its state live in `docs/NAR_LOOP.md` — read it before starting any task.

## Dev environment

- Expo (React Native) app, SDK 54, React Native 0.81, Supabase backend.
- Cloud container: no emulator. Verify with `tsc` + `expo export`. Murad tests on his phone with a dev build.
  - `npx tsc --noEmit`
  - `npx expo export --platform android --output-dir /tmp/nar-export`, then delete `/tmp/nar-export`.

## Code rules

- Surgical changes only. Don't refactor code outside the task. Match the existing style: `StyleSheet`, `theme.ts` tokens, `useCallback`, and ref-based double-tap guards (see `BrowseGigsScreen`).
- Every DB change goes in a **new file** in `supabase/migrations/` (timestamp prefix) **and** is appended to `supabase/schema.sql`.
- Every new table gets RLS in the same migration, following the existing pattern: one policy per operation, `(select auth.uid())`, UPDATE policies with USING + WITH CHECK, `revoke ... from anon`, `revoke truncate`. Any `SECURITY DEFINER` function sets `search_path = public` and gets `revoke all ... from public, anon`.
- No hardcoded user-facing strings. Everything goes through `t()` with keys in both `src/i18n/tr.ts` and `src/i18n/en.ts`.
- New native packages force Murad to rebuild his dev client — don't add one without asking.
- Use `npx expo install <pkg>`, never plain `npm i`, for anything with native code.
- Never write keys into the repo. `service_role` is used only inside Edge Functions, through `Deno.env`. Client env vars stay `EXPO_PUBLIC_*` and go into EAS env, not files.
- Never touch the live Supabase project (`supabase db push`, function deploys): write the files and tell Murad the manual step.
- Out of scope: payments, an admin panel, image uploads, dark mode, iOS-specific work.
