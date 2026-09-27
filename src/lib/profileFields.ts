// Client-side mirrors of the profiles CHECK constraints
// (supabase/migrations/20260925130100_profile_fields.sql), so a bad value gets
// an inline field error instead of a failed save. Each *Error helper returns
// a message, or null when valid — same convention as lib/validation.ts.

import { t } from '../i18n';
import type { District } from '../types/models';
import { nameError } from './validation';

export const FULL_NAME_MAX = 100;
export const BIO_MAX = 500;
export const INSTAGRAM_MAX = 30;
export const SKILLS_MAX_COUNT = 10;
export const SKILL_MAX_LENGTH = 40;

const INSTAGRAM_PATTERN = /^[A-Za-z0-9._]+$/;

/** Counts characters the way Postgres char_length() does (code points, not UTF-16 units). */
export function charLength(value: string): number {
  return Array.from(value).length;
}

export function fullNameError(name: string): string | null {
  const required = nameError(name);
  if (required) return required;
  if (charLength(name.trim()) > FULL_NAME_MAX) {
    return t('profileFields.nameTooLong', { max: FULL_NAME_MAX });
  }
  return null;
}

export function districtError(district: District | null): string | null {
  return district ? null : t('profileFields.districtRequired');
}

export function bioError(bio: string): string | null {
  if (charLength(bio.trim()) > BIO_MAX) return t('profileFields.bioTooLong', { max: BIO_MAX });
  return null;
}

/** " @nar.studio " -> "nar.studio" (people paste their handle with the @). */
export function normalizeInstagram(input: string): string {
  return input.trim().replace(/^@/, '');
}

/** Expects a normalized handle; an empty one is fine (the field is optional). */
export function instagramError(handle: string): string | null {
  if (!handle) return null;
  if (charLength(handle) > INSTAGRAM_MAX) {
    return t('profileFields.instagramTooLong', { max: INSTAGRAM_MAX });
  }
  if (!INSTAGRAM_PATTERN.test(handle)) return t('profileFields.instagramInvalid');
  return null;
}

/**
 * "Reels, menü fotoğrafı, , reels" -> ["Reels", "menü fotoğrafı"]: split on
 * commas, trimmed, empties dropped, deduped case-insensitively (first
 * spelling wins).
 */
export function parseSkills(input: string): string[] {
  const seen = new Set<string>();
  const skills: string[] = [];
  for (const part of input.split(',')) {
    const skill = part.trim();
    if (!skill) continue;
    const key = skill.toLocaleLowerCase('tr-TR');
    if (seen.has(key)) continue;
    seen.add(key);
    skills.push(skill);
  }
  return skills;
}

export function skillsError(skills: string[]): string | null {
  if (skills.length > SKILLS_MAX_COUNT) {
    return t('profileFields.skillsTooMany', { max: SKILLS_MAX_COUNT });
  }
  if (skills.some((skill) => charLength(skill) > SKILL_MAX_LENGTH)) {
    return t('profileFields.skillTooLong', { max: SKILL_MAX_LENGTH });
  }
  return null;
}
