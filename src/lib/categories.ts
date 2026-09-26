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

// Same values as the gigs_category_valid CHECK. The launch wedge (photos,
// menus, Reels) comes first: this order drives the post-gig picker and the
// feed's category chips.
export const CATEGORIES: CategoryOption[] = [
  option('photography', 'category.photography'),
  option('menu_design', 'category.menuDesign'),
  option('video_reels', 'category.videoReels'),
  option('ugc_content', 'category.ugcContent'),
  option('social_media', 'category.socialMedia'),
  option('web_dev', 'category.webDev'),
  option('other', 'category.other'),
];

export function categoryLabel(value: GigCategory): string {
  const found = CATEGORIES.find((c) => c.value === value);
  return found ? found.label : value;
}
