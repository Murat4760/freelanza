import type { GigCategory } from '../types/models';

export interface CategoryOption {
  value: GigCategory;
  label: string;
}

export const CATEGORIES: CategoryOption[] = [
  { value: 'web_dev', label: 'Web Development' },
  { value: 'ugc_content', label: 'UGC / Content Creation' },
  { value: 'social_media', label: 'Social Media Management' },
  { value: 'other', label: 'Other' },
];

export function categoryLabel(value: GigCategory): string {
  const found = CATEGORIES.find((c) => c.value === value);
  return found ? found.label : value;
}
