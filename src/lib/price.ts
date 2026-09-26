import { language, t } from '../i18n';

/** Upper bound of the gigs_price_try_range CHECK (whole lira). */
export const PRICE_MAX_TRY = 1_000_000;

// Grouped by hand rather than through Intl, so "3.500" never depends on the
// engine's locale data.
const GROUP_SEPARATOR = language === 'tr' ? '.' : ',';

/** 3500 → "3.500 ₺" in Turkish, "₺3,500" in English. Whole lira only. */
export function formatPrice(amount: number): string {
  const digits = String(Math.round(amount)).replace(/\B(?=(\d{3})+(?!\d))/g, GROUP_SEPARATOR);
  return t('gigFields.price', { amount: digits });
}
