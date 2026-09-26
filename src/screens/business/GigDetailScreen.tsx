import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import Ionicons from '@expo/vector-icons/Ionicons';
import Badge from '../../components/Badge';
import Button from '../../components/Button';
import ErrorText from '../../components/ErrorText';
import LoadingView from '../../components/LoadingView';
import { RatingInline } from '../../components/Stars';
import { formatDate, t } from '../../i18n';
import { categoryLabel } from '../../lib/categories';
import { friendlyError } from '../../lib/errors';

import { useRatings } from '../../lib/ratings';
import { supabase } from '../../lib/supabase';
import { colors, fontSizes, radii, spacing } from '../../theme';
import type { Gig, InterestRow, ProfileRating } from '../../types/models';
import type { BusinessStackParamList } from '../../types/navigation';

type Props = NativeStackScreenProps<BusinessStackParamList, 'GigDetail'>;

function InterestItem({
  interest,
  rating,
  onPress,
}: {
  interest: InterestRow;
  rating: ProfileRating | undefined;
  onPress: (interest: InterestRow) => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint={t('publicProfile.openHint')}
      onPress={() => onPress(interest)}
      style={({ pressed }) => [styles.interestRow, pressed && styles.interestRowPressed]}
    >
      <Ionicons name="person-circle-outline" size={22} color={colors.textMuted} />
      <View style={styles.interestBody}>
        {/* V1 shows names only — contact details are a future feature. */}
        <View style={styles.interestNameRow}>
          <Text style={styles.interestName}>
            {interest.profiles?.full_name ?? t('gigDetail.freelancerFallback')}
          </Text>
          <RatingInline rating={rating} />
        </View>
        <Text style={styles.muted}>
          {t('gigDetail.interestedOn', { date: formatDate(interest.created_at) })}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
    </Pressable>
  );
}

export default function GigDetailScreen({ route, navigation }: Props) {
  const { gigId } = route.params;
  const [gig, setGig] = useState<Gig | null>(null);
  const [interests, setInterests] = useState<InterestRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [closing, setClosing] = useState(false);
  const [closeError, setCloseError] = useState<string | null>(null);

  const load = useCallback(async (): Promise<void> => {
    setLoading(true);
    setError(null);
    const [gigRes, interestRes] = await Promise.all([
      supabase.from('gigs').select('*').eq('id', gigId).single(),
      supabase
        .from('interests')
        .select('id, created_at, freelancer_id, profiles:freelancer_id(full_name)')
        .eq('gig_id', gigId)
        .order('created_at', { ascending: false }),
    ]);
    if (gigRes.error) {
      setError(friendlyError(gigRes.error));
      setLoading(false);
      return;
    }
    if (interestRes.error) {
      setError(friendlyError(interestRes.error));
      setLoading(false);
      return;
    }
    setGig(gigRes.data as unknown as Gig);
    setInterests((interestRes.data ?? []) as unknown as InterestRow[]);
    setLoading(false);
  }, [gigId]);

  useEffect(() => {
    void load();
  }, [load]);

  const ratings = useRatings(interests.map((interest) => interest.freelancer_id));

  const openApplicant = useCallback(
    (interest: InterestRow) => {
      navigation.navigate('PublicProfile', { userId: interest.freelancer_id, gigId });
    },
    [gigId, navigation]
  );

  const closeGig = useCallback(async (): Promise<void> => {
    setClosing(true);
    setCloseError(null);
    // RLS (gigs_upd_own) already restricts this to the owner's rows.
    const { data, error: updateError } = await supabase
      .from('gigs')
      .update({ status: 'closed' })
      .eq('id', gigId)
      .select()
      .single();
    if (updateError) {
      setCloseError(friendlyError(updateError));
    } else {
      setGig(data as unknown as Gig);
    }
    setClosing(false);
  }, [gigId]);

  const confirmClose = useCallback(() => {
    Alert.alert(
      t('gigDetail.closeConfirmTitle'),
      t('gigDetail.closeConfirmMessage'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('gigDetail.closeConfirmAction'),
          style: 'destructive',
          onPress: () => void closeGig(),
        },
      ]
    );
  }, [closeGig]);

  if (loading) return <LoadingView />;

  if (error || !gig) {
    return (
      <View style={styles.centered}>
        <Text style={styles.errorText}>{error ?? t('gigDetail.notFound')}</Text>
        <Button title={t('common.retry')} onPress={() => void load()} style={styles.retryButton} />
      </View>
    );
  }

  // V1 scope: closing is one-way — reopening a gig stays dashboard-only for now.
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.title}>{gig.title}</Text>
      <View style={styles.metaRow}>
        <Badge
          label={gig.status === 'open' ? t('gigDetail.statusOpen') : t('gigDetail.statusClosed')}
          tone={gig.status === 'open' ? 'open' : 'closed'}
        />
        <Text style={styles.muted}>{categoryLabel(gig.category)}</Text>
      </View>

      <Text style={styles.description}>{gig.description}</Text>

      {gig.budget_note ? (
        <View style={styles.budgetBlock}>
          <Text style={styles.muted}>{t('gigDetail.budgetLabel')}</Text>
          <Text style={styles.budgetNote}>{gig.budget_note}</Text>
        </View>
      ) : null}

      <Text style={styles.postedAt}>
        {t('gigDetail.postedOn', { date: formatDate(gig.created_at) })}
      </Text>

      <Text style={styles.sectionHeader}>
        {t('gigDetail.interestedHeader', { count: interests.length })}
      </Text>
      {interests.length === 0 ? (
        <Text style={styles.muted}>{t('gigDetail.noInterest')}</Text>
      ) : (
        interests.map((interest) => (
          <InterestItem
            key={interest.id}
            interest={interest}
            rating={ratings.get(interest.freelancer_id)}
            onPress={openApplicant}
          />
        ))
      )}

      {gig.status === 'open' ? (
        <View style={styles.closeBlock}>
          <ErrorText message={closeError} />
          <Button
            title={t('gigDetail.closeButton')}
            variant="danger"
            loading={closing}
            disabled={closing}
            onPress={confirmClose}
          />
        </View>
      ) : (
        <Text style={styles.closedNote}>{t('gigDetail.closedNote')}</Text>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  content: {
    padding: spacing.md,
    paddingBottom: spacing.xl,
  },
  title: {
    fontSize: fontSizes.xl,
    fontWeight: '700',
    color: colors.text,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  description: {
    marginTop: spacing.md,
    fontSize: fontSizes.md,
    lineHeight: fontSizes.md * 1.5,
    color: colors.text,
  },
  budgetBlock: {
    marginTop: spacing.md,
    padding: spacing.md,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
  },
  budgetNote: {
    marginTop: spacing.xs,
    fontSize: fontSizes.md,
    color: colors.text,
  },
  postedAt: {
    marginTop: spacing.md,
    fontSize: fontSizes.sm,
    color: colors.textMuted,
  },
  sectionHeader: {
    marginTop: spacing.lg,
    marginBottom: spacing.sm,
    fontSize: fontSizes.lg,
    fontWeight: '700',
    color: colors.text,
  },
  interestRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  interestRowPressed: {
    opacity: 0.7,
  },
  interestBody: {
    flex: 1,
  },
  interestNameRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.sm,
  },
  interestName: {
    fontSize: fontSizes.md,
    color: colors.text,
  },
  muted: {
    fontSize: fontSizes.sm,
    color: colors.textMuted,
  },
  closeBlock: {
    marginTop: spacing.xl,
  },
  closedNote: {
    marginTop: spacing.xl,
    fontSize: fontSizes.sm,
    color: colors.textMuted,
    textAlign: 'center',
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
    backgroundColor: colors.bg,
  },
  errorText: {
    fontSize: fontSizes.md,
    color: colors.danger,
    textAlign: 'center',
  },
  retryButton: {
    marginTop: spacing.md,
    alignSelf: 'stretch',
  },
});
