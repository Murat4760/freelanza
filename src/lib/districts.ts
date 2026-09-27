import { t } from '../i18n';
import type { District } from '../types/models';

// Same values, same order as the profiles_district_valid CHECK (and T10's
// gigs.district). The stored value is the Turkish place name itself; only
// "Diğer" (other) is a word that needs translating.
export const DISTRICTS: readonly District[] = [
  'Beylikdüzü',
  'Avcılar',
  'Esenyurt',
  'Büyükçekmece',
  'Küçükçekmece',
  'Başakşehir',
  'Bahçelievler',
  'Bakırköy',
  'Beyoğlu',
  'Kadıköy',
  'Diğer',
];

export function districtLabel(value: District): string {
  return value === 'Diğer' ? t('district.other') : value;
}
