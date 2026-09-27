/**
 * "Aysel Mammadova" -> "AM", "Aysel" -> "A", "Kerem Doğan (demo)" -> "KD".
 * Tokens fully wrapped in parentheses (e.g. the "(demo)" suffix on seeded
 * test accounts) are dropped so they don't get treated as a surname and
 * leak a stray "(" into the initial.
 */
export function initials(fullName: string): string {
  const parts = fullName
    .trim()
    .split(/\s+/)
    .filter((part) => part.length > 0 && !/^\(.*\)$/.test(part));
  const picked = parts.length > 1 ? parts.slice(0, 1).concat(parts.slice(-1)) : parts.slice(0, 1);
  const letters = picked
    .map((part) => part.charAt(0))
    .join('')
    .toUpperCase();
  return letters || '?';
}
