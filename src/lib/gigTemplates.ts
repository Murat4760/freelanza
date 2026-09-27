import type { TranslationKey } from '../i18n';
import type { GigCategory } from '../types/models';

export interface GigTemplate {
  id: 'menuPhoto' | 'reels' | 'qrMenu' | 'googleProfile';
  titleKey: TranslationKey;
  descriptionKey: TranslationKey;
  category: GigCategory;
  /** Whole lira. Only a starting point: shown as "Önerilen fiyat", every field stays editable. */
  suggestedPrice: number;
  isOnsite: boolean;
}

// One-tap starting points for the launch wedge. Suggested prices are rough
// Istanbul small-business rates for local freelancers (Sep 2026): a half-day
// menu shoot of 20–25 items ~3.500 ₺; 4 Reels shot + edited ~5.000 ₺
// (~1.250 ₺ each); a QR menu designed from the business's own item list
// ~2.500 ₺; a Google Business Profile set up remotely ~1.500 ₺.
export const GIG_TEMPLATES: readonly GigTemplate[] = [
  {
    id: 'menuPhoto',
    titleKey: 'gigTemplate.menuPhoto.title',
    descriptionKey: 'gigTemplate.menuPhoto.description',
    category: 'photography',
    suggestedPrice: 3500,
    isOnsite: true,
  },
  {
    id: 'reels',
    titleKey: 'gigTemplate.reels.title',
    descriptionKey: 'gigTemplate.reels.description',
    category: 'video_reels',
    suggestedPrice: 5000,
    isOnsite: true,
  },
  {
    id: 'qrMenu',
    titleKey: 'gigTemplate.qrMenu.title',
    descriptionKey: 'gigTemplate.qrMenu.description',
    category: 'menu_design',
    suggestedPrice: 2500,
    isOnsite: false,
  },
  {
    id: 'googleProfile',
    titleKey: 'gigTemplate.googleProfile.title',
    descriptionKey: 'gigTemplate.googleProfile.description',
    category: 'social_media',
    suggestedPrice: 1500,
    isOnsite: false,
  },
];
