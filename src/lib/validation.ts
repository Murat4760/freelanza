// Form validation helpers. Each returns an error message, or null when valid —
// same convention as the auth calls in AuthContext.

import { t } from '../i18n';

const EMAIL_PATTERN = /^\S+@\S+\.\S+$/;

const MIN_PASSWORD_LENGTH = 6;

export function emailError(email: string): string | null {
  const trimmed = email.trim();
  if (!trimmed) return t('validation.emailRequired');
  if (!EMAIL_PATTERN.test(trimmed)) return t('validation.emailInvalid');
  return null;
}

export function passwordError(password: string): string | null {
  if (!password) return t('validation.passwordRequired');
  if (password.length < MIN_PASSWORD_LENGTH) {
    return t('validation.passwordTooShort', { min: MIN_PASSWORD_LENGTH });
  }
  return null;
}

export function nameError(name: string): string | null {
  if (!name.trim()) return t('validation.nameRequired');
  return null;
}
