import { StyleSheet, Text, View } from 'react-native';

import { formatDate, t } from '../i18n';
import type { ReviewRow } from '../types/models';
import { colors, fontSizes, radii, spacing } from '../theme';
import Stars from './Stars';

export default function ReviewItem({ review }: { review: ReviewRow }) {
  return (
    <View style={styles.reviewCard}>
      <View style={styles.reviewHeader}>
        <Text style={styles.reviewerName}>
          {review.profiles?.full_name ?? t('profile.someone')}
        </Text>
        <Text style={styles.muted}>{formatDate(review.created_at)}</Text>
      </View>
      <Stars rating={review.rating} />
      {review.comment ? <Text style={styles.reviewComment}>{review.comment}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  reviewCard: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  reviewHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  reviewerName: { fontSize: fontSizes.md, fontWeight: '700', color: colors.text },
  reviewComment: {
    marginTop: spacing.xs,
    fontSize: fontSizes.sm,
    color: colors.text,
    lineHeight: fontSizes.sm * 1.4,
  },
  muted: { fontSize: fontSizes.sm, color: colors.textMuted },
});
