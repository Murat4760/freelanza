// Form validation helpers. Each returns an error message, or null when valid —
// same convention as the auth calls in AuthContext.

const EMAIL_PATTERN = /^\S+@\S+\.\S+$/;

const MIN_PASSWORD_LENGTH = 6;

export function emailError(email: string): string | null {
  const trimmed = email.trim();
  if (!trimmed) return 'Email is required.';
  if (!EMAIL_PATTERN.test(trimmed)) return 'Enter a valid email address.';
  return null;
}

export function passwordError(password: string): string | null {
  if (!password) return 'Password is required.';
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`;
  }
  return null;
}

export function nameError(name: string): string | null {
  if (!name.trim()) return 'Please enter your full name.';
  return null;
}
