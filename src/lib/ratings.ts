import { useEffect, useState } from 'react';
import { language } from '../i18n';
import { supabase } from './supabase';
import type { ProfileRating } from '../types/models';

/** 4.83 -> "4,8" in Turkish, "4.8" in English. */
export function formatRating(average: number): string {
  const fixed = Number(average).toFixed(1);
  return language === 'tr' ? fixed.replace('.', ',') : fixed;
}

/**
 * Ratings for many profiles in one query (the profile_ratings view). Profiles
 * with no reviews have no entry. A failed fetch returns an empty map: the
 * rating is a hint next to a name, so it hides rather than raising an error.
 */
export async function fetchRatings(
  userIds: readonly string[]
): Promise<Map<string, ProfileRating>> {
  const ids = Array.from(new Set(userIds));
  if (ids.length === 0) return new Map();
  const { data, error } = await supabase
    .from('profile_ratings')
    .select('reviewee_id, review_count, average_rating')
    .in('reviewee_id', ids);
  if (error || !data) return new Map();
  return new Map(
    (data as unknown as ProfileRating[]).map((row): [string, ProfileRating] => [
      row.reviewee_id,
      row,
    ])
  );
}

/** Ratings for `userIds`, re-fetched only when the set of ids changes. */
export function useRatings(userIds: readonly string[]): Map<string, ProfileRating> {
  const key = Array.from(new Set(userIds)).sort().join(',');
  const [ratings, setRatings] = useState<Map<string, ProfileRating>>(() => new Map());

  useEffect(() => {
    if (!key) return undefined;
    let active = true;
    void fetchRatings(key.split(',')).then((next) => {
      if (active) setRatings(next);
    });
    return () => {
      active = false;
    };
  }, [key]);

  return ratings;
}
