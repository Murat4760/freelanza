import en from './en';
import tr from './tr';

export type TranslationKey = keyof typeof tr;
export type Language = 'tr' | 'en';

// Turkish by default; English only when the device language isn't Turkish.
// Hardcoded to 'tr' until expo-localization is installed (T04).
function resolveLanguage(): Language {
  return 'tr';
}

export const language: Language = resolveLanguage();

const dictionary: Record<TranslationKey, string> = language === 'tr' ? tr : en;
const dateLocale = language === 'tr' ? 'tr-TR' : 'en-GB';

/** Looks up `key` in the active language and fills `{name}` placeholders from `params`. */
export function t(key: TranslationKey, params?: Record<string, string | number>): string {
  const template = dictionary[key] ?? tr[key] ?? key;
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in params ? String(params[name]) : match
  );
}

/** "25 Eyl 2026" */
export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(dateLocale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

/** "14:05" */
export function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString(dateLocale, { hour: '2-digit', minute: '2-digit' });
}
