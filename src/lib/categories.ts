import { t, type TranslationKey } from '../i18n';
import type { GigCategory } from '../types/models';

export interface CategoryOption {
  value: GigCategory;
  label: string;
}

// `label` is a getter so it's translated when read, not at import time.
function option(value: GigCategory, labelKey: TranslationKey): CategoryOption {
  return {
    value,
    get label() {
      return t(labelKey);
    },
  };
}

export const CATEGORIES: CategoryOption[] = [
  option('web_dev', 'category.webDev'),
  option('ugc_content', 'category.ugcContent'),
  option('social_media', 'category.socialMedia'),
  option('other', 'category.other'),
];

export function categoryLabel(value: GigCategory): string {
  const found = CATEGORIES.find((c) => c.value === value);
  return found ? found.label : value;
}
