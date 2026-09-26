import React, { useCallback, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import Ionicons from '@expo/vector-icons/Ionicons';
import Badge from '../../components/Badge';
import Button from '../../components/Button';
import EmptyState from '../../components/EmptyState';
import LoadingView from '../../components/LoadingView';
import { useAuth } from '../../context/AuthContext';
import { t } from '../../i18n';
import { categoryLabel } from '../../lib/categories';
import { friendlyError } from '../../lib/errors';
import { supabase } from '../../lib/supabase';
import { colors, fontSizes, radii, spacing } from '../../theme';
import type { GigListRow, GigWithInterestCount } from '../../types/models';
import type { BusinessStackParamList } from '../../types/navigation';

type Props = NativeStackScreenProps<BusinessStackParamList, 'MyGigs'>;

function GigCard({ gig, onPress }: { gig: GigWithInterestCount; onPress: () => void }) {
  return (
    <Pressable
      style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
      onPress={onPress}
    >
      <View style={styles.cardHeader}>
        <Text style={styles.cardTitle} numberOfLines={2}>
          {gig.title}
        </Text>
        <Badge
          label={gig.status === 'open' ? t('myGigs.statusOpen') : t('myGigs.statusClosed')}
          tone={gig.status === 'open' ? 'open' : 'closed'}
        />
      </View>
      <Text style={styles.cardCategory}>{categoryLabel(gig.category)}</Text>
      <Text style={styles.cardInterest}>
        {t(gig.interest_count === 1 ? 'myGigs.interestCount.one' : 'myGigs.interestCount.other', {
          count: gig.interest_count,
        })}
      </Text>
    </Pressable>
  );
}

export default function MyGigsScreen({ navigation }: Props) {
  const { profile } = useAuth();
  const businessId = profile?.id ?? '';
  const [gigs, setGigs] = useState<GigWithInterestCount[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadedOnce, setLoadedOnce] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (): Promise<void> => {
    if (!businessId) return;
    setLoading(true);
    setError(null);
    const { data, error: fetchError } = await supabase
      .from('gigs')
      .select('*, interests(count)')
      .eq('business_id', businessId)
      .order('created_at', { ascending: false });
    if (fetchError) {
      setError(friendlyError(fetchError));
    } else {
      const rows = (data ?? []) as unknown as GigListRow[];
      setGigs(
        rows.map(({ interests, ...gig }) => ({
          ...gig,
          interest_count: interests[0]?.count ?? 0,
        }))
      );
    }
    setLoading(false);
    setLoadedOnce(true);
  }, [businessId]);

  // Refetch on every focus so a gig posted in the PostGig modal shows up on back.
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  if (!profile) return null;

  const goToPostGig = () => navigation.navigate('PostGig');

  let content: React.ReactNode;
  if (!loadedOnce && loading) {
    content = <LoadingView />;
  } else if (error) {
    content = (
      <View style={styles.centered}>
        <Text style={styles.errorText}>{error}</Text>
        <Button title={t('common.retry')} onPress={() => void load()} style={styles.retryButton} />
      </View>
    );
  } else if (gigs.length === 0) {
    content = (
      <EmptyState
        title={t('myGigs.emptyTitle')}
        message={t('myGigs.emptyMessage')}
        actionLabel={t('myGigs.postGig')}
        onAction={goToPostGig}
      />
    );
  } else {
    content = (
      <FlatList
        data={gigs}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        renderItem={({ item }) => (
          <GigCard
            gig={item}
            onPress={() =>
              navigation.navigate('GigDetail', { gigId: item.id, gigTitle: item.title })
            }
          />
        )}
      />
    );
  }

  return (
    <View style={styles.screen}>
      {content}
      <Pressable
        style={({ pressed }) => [styles.fab, pressed && styles.fabPressed]}
        onPress={goToPostGig}
        accessibilityRole="button"
        accessibilityLabel={t('myGigs.postGig')}
      >
        <Ionicons name="add" size={28} color={colors.primaryText} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  listContent: {
    padding: spacing.md,
    paddingBottom: spacing.xl * 3,
  },
  card: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  cardPressed: {
    opacity: 0.7,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  cardTitle: {
    flex: 1,
    fontSize: fontSizes.lg,
    fontWeight: '700',
    color: colors.text,
  },
  cardCategory: {
    marginTop: spacing.xs,
    fontSize: fontSizes.sm,
    color: colors.textMuted,
  },
  cardInterest: {
    marginTop: spacing.sm,
    fontSize: fontSizes.sm,
    color: colors.text,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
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
  fab: {
    position: 'absolute',
    right: spacing.lg,
    bottom: spacing.lg,
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
    elevation: 4,
    shadowColor: colors.text,
    shadowOpacity: 0.25,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
  },
  fabPressed: {
    opacity: 0.85,
  },
});
