import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import Ionicons from '@expo/vector-icons/Ionicons';
import Badge from '../../components/Badge';
import Button from '../../components/Button';
import LoadingView from '../../components/LoadingView';
import { categoryLabel } from '../../lib/categories';
import { supabase } from '../../lib/supabase';
import { colors, fontSizes, radii, spacing } from '../../theme';
import type { Gig, InterestRow } from '../../types/models';
import type { BusinessStackParamList } from '../../types/navigation';

type Props = NativeStackScreenProps<BusinessStackParamList, 'GigDetail'>;

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString();
}

function InterestItem({ interest }: { interest: InterestRow }) {
  return (
    <View style={styles.interestRow}>
      <Ionicons name="person-circle-outline" size={22} color={colors.textMuted} />
      <View style={styles.interestBody}>
        {/* V1 shows names only — contact details are a future feature. */}
        <Text style={styles.interestName}>{interest.profiles?.full_name ?? 'Freelancer'}</Text>
        <Text style={styles.muted}>Interested on {formatDate(interest.created_at)}</Text>
      </View>
    </View>
  );
}

export default function GigDetailScreen({ route }: Props) {
  const { gigId } = route.params;
  const [gig, setGig] = useState<Gig | null>(null);
  const [interests, setInterests] = useState<InterestRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (): Promise<void> => {
    setLoading(true);
    setError(null);
    const [gigRes, interestRes] = await Promise.all([
      supabase.from('gigs').select('*').eq('id', gigId).single(),
      supabase
        .from('interests')
        .select('id, created_at, profiles:freelancer_id(full_name)')
        .eq('gig_id', gigId)
        .order('created_at', { ascending: false }),
    ]);
    if (gigRes.error) {
      setError(gigRes.error.message);
      setLoading(false);
      return;
    }
    if (interestRes.error) {
      setError(interestRes.error.message);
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

  if (loading) return <LoadingView />;

  if (error || !gig) {
    return (
      <View style={styles.centered}>
        <Text style={styles.errorText}>{error ?? 'Gig not found.'}</Text>
        <Button title="Retry" onPress={() => void load()} style={styles.retryButton} />
      </View>
    );
  }

  // V1 scope: no close-gig or edit UI here — status changes are out of scope.
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.title}>{gig.title}</Text>
      <View style={styles.metaRow}>
        <Badge
          label={gig.status === 'open' ? 'Open' : 'Closed'}
          tone={gig.status === 'open' ? 'open' : 'closed'}
        />
        <Text style={styles.muted}>{categoryLabel(gig.category)}</Text>
      </View>

      <Text style={styles.description}>{gig.description}</Text>

      {gig.budget_note ? (
        <View style={styles.budgetBlock}>
          <Text style={styles.muted}>Estimated budget (not a payment)</Text>
          <Text style={styles.budgetNote}>{gig.budget_note}</Text>
        </View>
      ) : null}

      <Text style={styles.postedAt}>Posted {formatDate(gig.created_at)}</Text>

      <Text style={styles.sectionHeader}>Interested freelancers ({interests.length})</Text>
      {interests.length === 0 ? (
        <Text style={styles.muted}>No interest yet. Check back soon.</Text>
      ) : (
        interests.map((interest) => <InterestItem key={interest.id} interest={interest} />)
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
  interestBody: {
    flex: 1,
  },
  interestName: {
    fontSize: fontSizes.md,
    color: colors.text,
  },
  muted: {
    fontSize: fontSizes.sm,
    color: colors.textMuted,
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
