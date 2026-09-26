import React, { useCallback, useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useAuth } from '../../context/AuthContext';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { formatDate, t } from '../../i18n';
import { districtLabel } from '../../lib/districts';
import { friendlyError } from '../../lib/errors';
import { supabase } from '../../lib/supabase';
import { colors, fontSizes, radii, spacing } from '../../theme';
import type { ProfileRating, ReviewRow } from '../../types/models';
import type { ProfileStackParamList } from '../../types/navigation';
import Badge from '../../components/Badge';
import Button from '../../components/Button';
import EmptyState from '../../components/EmptyState';
import ErrorText from '../../components/ErrorText';

function Stars({ rating, size = 14 }: { rating: number; size?: number }) {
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

function ReviewItem({ review }: { review: ReviewRow }) {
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

/**
 * "Aysel Mammadova" -> "AM", "Aysel" -> "A", "Kerem Doğan (demo)" -> "KD".
 * Tokens fully wrapped in parentheses (e.g. the "(demo)" suffix on seeded
 * test accounts) are dropped so they don't get treated as a surname and
 * leak a stray "(" into the initial.
 */
function initials(fullName: string): string {
  const parts = fullName
    .trim()
    .split(/\s+/)
    .filter((part) => part.length > 0 && !/^\(.*\)$/.test(part));
  const picked = parts.length > 1 ? parts.slice(0, 1).concat(parts.slice(-1)) : parts.slice(0, 1);
  const letters = picked
    .map((part) => part.charAt(0))
    .join('')
    .toUpperCase();
  return letters || '?';
}

type Props = NativeStackScreenProps<ProfileStackParamList, 'Profile'>;

export default function ProfileScreen({ navigation }: Props) {
  const { profile, signOut } = useAuth();
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rating, setRating] = useState<ProfileRating | null>(null);
  const [reviews, setReviews] = useState<ReviewRow[]>([]);

  const loadReviews = useCallback(async (): Promise<void> => {
    if (!profile) return;
    const [ratingRes, reviewsRes] = await Promise.all([
      supabase.from('profile_ratings').select('*').eq('reviewee_id', profile.id).maybeSingle(),
      supabase
        .from('reviews')
        .select('*, profiles:reviewer_id(full_name)')
        .eq('reviewee_id', profile.id)
        .order('created_at', { ascending: false }),
    ]);
    const failure = ratingRes.error ?? reviewsRes.error;
    if (failure) {
      setError(friendlyError(failure));
      return;
    }
    setRating((ratingRes.data as unknown as ProfileRating) ?? null);
    setReviews((reviewsRes.data ?? []) as unknown as ReviewRow[]);
    setError(null);
  }, [profile]);

  // Also the initial load: the first focus fires on mount.
  useFocusEffect(
    useCallback(() => {
      void loadReviews();
    }, [loadReviews])
  );

  const handleSignOut = useCallback(async (): Promise<void> => {
    setSigningOut(true);
    setError(null);
    const message = await signOut();
    if (message) {
      setError(message);
      setSigningOut(false);
      return;
    }
    // On success the RootNavigator gate swaps to the Auth stack and unmounts
    // this screen, so the pending flag is deliberately left set.
  }, [signOut]);

  if (!profile) return null;

  return (
    <FlatList
      style={styles.screen}
      contentContainerStyle={styles.content}
      data={reviews}
      keyExtractor={(item) => item.id}
      renderItem={({ item }) => <ReviewItem review={item} />}
      ListHeaderComponent={
        <>
          <View style={styles.card}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{initials(profile.full_name)}</Text>
            </View>
            <Text style={styles.name}>{profile.full_name}</Text>
            <Badge
              label={t(
                profile.role === 'business' ? 'profile.roleBusiness' : 'profile.roleFreelancer'
              )}
              tone="neutral"
            />
            {rating && rating.review_count > 0 ? (
              <View style={styles.ratingRow}>
                <Stars rating={rating.average_rating ?? 0} size={18} />
                <Text style={styles.ratingText}>
                  {t(
                    rating.review_count === 1
                      ? 'profile.ratingSummary.one'
                      : 'profile.ratingSummary.other',
                    {
                      rating: (rating.average_rating ?? 0).toFixed(1),
                      count: rating.review_count,
                    }
                  )}
                </Text>
              </View>
            ) : (
              <Text style={styles.noRatingText}>{t('profile.noReviews')}</Text>
            )}
            {profile.district || profile.instagram ? (
              <View style={styles.metaRow}>
                {profile.district ? (
                  <View style={styles.metaItem}>
                    <Ionicons name="location-outline" size={16} color={colors.textMuted} />
                    <Text style={styles.metaText}>{districtLabel(profile.district)}</Text>
                  </View>
                ) : null}
                {profile.instagram ? (
                  <View style={styles.metaItem}>
                    <Ionicons name="logo-instagram" size={16} color={colors.textMuted} />
                    <Text style={styles.metaText}>
                      {t('profileFields.instagramHandle', { handle: profile.instagram })}
                    </Text>
                  </View>
                ) : null}
              </View>
            ) : null}
            {profile.bio ? <Text style={styles.bio}>{profile.bio}</Text> : null}
            {profile.skills && profile.skills.length > 0 ? (
              <View style={styles.skillsRow}>
                {profile.skills.map((skill, index) => (
                  <View key={`${index}-${skill}`} style={styles.skillChip}>
                    <Text style={styles.skillText}>{skill}</Text>
                  </View>
                ))}
              </View>
            ) : null}
          </View>

          <ErrorText message={error} />

          <Button
            title={t('editProfile.title')}
            variant="secondary"
            onPress={() => navigation.navigate('EditProfile')}
            style={styles.editButton}
          />

          <Button
            title={t('profile.logOut')}
            variant="danger"
            loading={signingOut}
            onPress={() => {
              void handleSignOut();
            }}
            style={styles.logout}
          />

          {reviews.length > 0 ? (
            <Text style={styles.sectionHeader}>{t('profile.reviewsReceived')}</Text>
          ) : null}
        </>
      }
      ListEmptyComponent={
        <View style={styles.emptyWrap}>
          <EmptyState
            title={t('profile.noReviews')}
            message={t('profile.emptyMessage')}
          />
        </View>
      }
    />
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  content: {
    flexGrow: 1,
    padding: spacing.md,
    paddingBottom: spacing.xl,
  },
  emptyWrap: { flexGrow: 1, justifyContent: 'center' },
  card: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.lg,
    padding: spacing.lg,
    alignItems: 'center',
  },
  avatar: {
    width: spacing.xl * 2,
    height: spacing.xl * 2,
    borderRadius: spacing.xl,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: colors.primaryText,
    fontSize: fontSizes.xl,
    fontWeight: '700',
  },
  name: {
    fontSize: fontSizes.xl,
    fontWeight: '700',
    color: colors.text,
    textAlign: 'center',
    marginTop: spacing.md,
    marginBottom: spacing.sm,
  },
  editButton: {
    marginTop: spacing.lg,
  },
  logout: {
    marginTop: spacing.lg,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: spacing.md,
    marginTop: spacing.md,
  },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  metaText: { fontSize: fontSizes.sm, color: colors.textMuted },
  bio: {
    marginTop: spacing.md,
    fontSize: fontSizes.md,
    color: colors.text,
    textAlign: 'center',
    lineHeight: fontSizes.md * 1.4,
  },
  skillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: spacing.xs,
    marginTop: spacing.md,
  },
  skillChip: {
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  skillText: { fontSize: fontSizes.sm, color: colors.text },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginTop: spacing.sm,
  },
  ratingText: { fontSize: fontSizes.sm, color: colors.textMuted },
  noRatingText: { fontSize: fontSizes.sm, color: colors.textMuted, marginTop: spacing.sm },
  starsRow: { flexDirection: 'row', gap: 2 },
  sectionHeader: {
    marginTop: spacing.lg,
    marginBottom: spacing.sm,
    fontSize: fontSizes.lg,
    fontWeight: '700',
    color: colors.text,
  },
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
