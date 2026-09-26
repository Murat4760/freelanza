import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { t } from '../i18n';
import { formatRating } from '../lib/ratings';
import type { ProfileRating } from '../types/models';
import { colors, fontSizes, spacing } from '../theme';

export default function Stars({ rating, size = 14 }: { rating: number; size?: number }) {
  return (
    <View style={styles.starsRow}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Ionicons
          key={n}
          name={n <= Math.round(rating) ? 'star' : 'star-outline'}
          size={size}
          color={colors.primary}
        />
      ))}
    </View>
  );
}

export interface RatingInlineProps {
  rating: ProfileRating | null | undefined;
  style?: StyleProp<ViewStyle>;
}

/** "★ 4,8 · 12" next to a name. Renders nothing until someone has a review. */
export function RatingInline({ rating, style }: RatingInlineProps) {
  if (!rating || rating.review_count <= 0 || rating.average_rating == null) return null;
  const value = formatRating(rating.average_rating);
  const count = rating.review_count;
  return (
    <View style={[styles.inline, style]}>
      <Ionicons name="star" size={12} color={colors.primary} />
      <Text
        style={styles.inlineText}
        accessibilityLabel={t(count === 1 ? 'rating.a11y.one' : 'rating.a11y.other', {
          rating: value,
          count,
        })}
      >
        {t('rating.inline', { rating: value, count })}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  starsRow: { flexDirection: 'row', gap: 2 },
  inline: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs / 2 },
  inlineText: { fontSize: fontSizes.sm, color: colors.textMuted },
});
