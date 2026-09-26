// T13: in-app account deletion (Google Play requires it).
//
// Called by the app with the user's own session:
//   supabase.functions.invoke('delete-account')
// Deploy: npx supabase functions deploy delete-account
// SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY are provided
// to every Edge Function by Supabase; nothing to configure, nothing in the repo.
//
// Steps (each one is safe to repeat, so a retry after a partial failure
// finishes the job):
//   1. verify the caller's JWT and take the user id from it (never from the body)
//   2. anonymize the profile row and set deleted_at
//   3. close their open gigs (this is what takes them out of the feed, which
//      only lists status = 'open')
//   4. delete their push tokens (T14's table; ignored if it doesn't exist yet)
//   5. ban the auth user, scrub its email, and revoke every session
//
// Why ban instead of auth.admin.deleteUser(): profiles.id references
// auth.users(id) with no ON DELETE clause (NO ACTION), so deleting the auth
// user fails with a foreign-key violation while the profile row exists. And
// the profile row must stay: gigs, interests, conversations, messages and
// reviews all reference profiles(id) (also with no ON DELETE), so the other
// side of every chat and review keeps a consistent history that now reads
// "Silinmiş kullanıcı". A ~100-year ban means GoTrue refuses every sign-in and
// token refresh; the email is replaced so the person can sign up again later
// as a brand-new account, and nothing that identifies them stays behind.

import { createClient } from 'npm:@supabase/supabase-js@2';

const DELETED_NAME = 'Silinmiş kullanıcı';
const BAN_DURATION = '876000h'; // ~100 years

function json(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

/** Postgres "relation does not exist", or PostgREST's "table not in schema cache". */
function isMissingTable(error: { code?: string } | null): boolean {
  return !!error && (error.code === '42P01' || error.code === 'PGRST205');
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return json({ error: 'server_misconfigured' }, 500);
  }

  // 1. Who is calling? Only a valid, unexpired user JWT gets past here.
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '').trim();
  if (!token) return json({ error: 'unauthorized' }, 401);

  const anon = createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: userData, error: userError } = await anon.auth.getUser(token);
  if (userError || !userData.user) return json({ error: 'unauthorized' }, 401);
  const userId = userData.user.id;

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // 2. Anonymize the profile. deleted_at keeps its first value on a retry.
  // A user who never finished sign-up has no profile row; that's fine.
  const { data: existing, error: readError } = await admin
    .from('profiles')
    .select('deleted_at')
    .eq('id', userId)
    .maybeSingle();
  if (readError) return json({ error: 'profile_read_failed' }, 500);

  if (existing) {
    const { error: profileError } = await admin
      .from('profiles')
      .update({
        full_name: DELETED_NAME,
        bio: null,
        instagram: null,
        skills: null,
        district: null,
        deleted_at: existing.deleted_at ?? new Date().toISOString(),
      })
      .eq('id', userId);
    if (profileError) return json({ error: 'profile_update_failed' }, 500);

    // 3. Close their open gigs so they leave the feed.
    const { error: gigsError } = await admin
      .from('gigs')
      .update({ status: 'closed' })
      .eq('business_id', userId)
      .eq('status', 'open');
    if (gigsError) return json({ error: 'gigs_close_failed' }, 500);
  }

  // 4. No more notifications to this device (push_tokens arrives with T14).
  const { error: tokensError } = await admin.from('push_tokens').delete().eq('user_id', userId);
  if (tokensError && !isMissingTable(tokensError)) {
    return json({ error: 'push_tokens_delete_failed' }, 500);
  }

  // 5. Lock the login: ban, drop the email, end every session.
  const { error: banError } = await admin.auth.admin.updateUserById(userId, {
    ban_duration: BAN_DURATION,
  });
  if (banError) return json({ error: 'ban_failed' }, 500);

  // Best-effort: the account is already unusable. email_confirm skips the
  // confirmation mail; .invalid is a reserved TLD that can never receive mail.
  const { error: emailError } = await admin.auth.admin.updateUserById(userId, {
    email: `deleted-${userId}@deleted.invalid`,
    email_confirm: true,
  });
  if (emailError) console.error('delete-account: email scrub failed', emailError.message);

  // Revokes all refresh tokens, so no device can renew its session. An access
  // token already issued stays valid until it expires (1 h by default); the
  // app signs out locally right after this call anyway.
  const { error: signOutError } = await admin.auth.admin.signOut(token, 'global');
  if (signOutError) console.error('delete-account: session revoke failed', signOutError.message);

  return json({ ok: true });
});
