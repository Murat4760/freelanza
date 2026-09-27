import { t } from '../i18n';

// Supabase/PostgREST/Auth errors carry raw Postgres or server text ("duplicate
// key value violates unique constraint ...") that must never reach the user.
// friendlyError maps the codes the app actually hits to a translated sentence.

const NETWORK_PATTERN = /network request failed|failed to fetch|fetch failed|network error|timed? ?out/i;

interface ErrorLike {
  code?: unknown;
  message?: unknown;
  status?: unknown;
  name?: unknown;
}

export function friendlyError(err: unknown): string {
  const e = (err ?? {}) as ErrorLike;
  const code = typeof e.code === 'string' ? e.code : '';
  const message = typeof e.message === 'string' ? e.message : '';
  const status = typeof e.status === 'number' ? e.status : null;

  if (code === '23505') return t('errors.duplicate'); // unique_violation
  if (code === '23514') return t('errors.invalidValue'); // check_violation
  if (code === '42501') return t('errors.notAllowed'); // insufficient_privilege / RLS
  if (status === 429 || code === 'over_email_send_rate_limit' || code === 'over_request_rate_limit') {
    return t('errors.rateLimited');
  }
  if (e.name === 'AuthRetryableFetchError' || NETWORK_PATTERN.test(message)) {
    return t('errors.network');
  }
  return t('common.genericError');
}
