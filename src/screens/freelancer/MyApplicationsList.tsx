import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { formatDate, t } from '../../i18n';
import { categoryLabel } from '../../lib/categories';
import { friendlyError } from '../../lib/errors';
import { supabase } from '../../lib/supabase';
import { colors, fontSizes, radii, spacing } from '../../theme';
import type { ApplicationRow, FeedRow } from '../../types/models';
import Badge from '../../components/Badge';
import Button from '../../components/Button';
import EmptyState from '../../components/EmptyState';
import GigFacts from '../../components/GigFacts';
import LoadingView from '../../components/LoadingView';
import { toast } from '../../components/Toast';

interface Application {
  id: string;
  appliedAt: string;
  gig: FeedRow;
}

function ApplicationCard({ item }: { item: Application }) {
  const { gig } = item;
  const open = gig.status === 'open';
  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <Text style={styles.cardTitle}>{gig.title}</Text>
        <Badge
          label={open ? t('myApplications.statusOpen') : t('myApplications.statusClosed')}
          tone={open ? 'open' : 'closed'}
        />
      </View>
      <Text style={styles.cardMeta}>
        {t('feed.meta', {
          category: categoryLabel(gig.category),
          business: gig.profiles?.full_name ?? t('feed.businessFallback'),
        })}
      </Text>
      <GigFacts gig={gig} />
      <Text style={styles.cardSmall}>
        {t('myApplications.appliedOn', { date: formatDate(item.appliedAt) })}
      </Text>
    </View>
  );
}

// "Başvurularım": every gig this freelancer showed interest in, newest
// application first, closed gigs included (gigs_sel_applied policy, T11).
export default function MyApplicationsList({ freelancerId }: { freelancerId: string }) {
  const [items, setItems] = useState<Application[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mounted = useRef(true);

  useEffect(
    () => () => {
      mounted.current = false;
    },
    []
  );

  const load = useCallback(
    async (mode: 'initial' | 'refresh'): Promise<void> => {
      if (mode === 'refresh') setRefreshing(true);
      else setLoading(true);

      const { data, error: loadError } = await supabase
        .from('interests')
        .select('id, created_at, gigs(*, profiles:business_id(full_name))')
        .eq('freelancer_id', freelancerId)
        .order('created_at', { ascending: false });
      if (!mounted.current) return;

      if (loadError) {
        if (mode === 'refresh') toast.error(friendlyError(loadError));
        else setError(friendlyError(loadError));
      } else {
        const rows = (data ?? []) as unknown as ApplicationRow[];
        setItems(
          rows.flatMap((row) =>
            row.gigs ? [{ id: row.id, appliedAt: row.created_at, gig: row.gigs }] : []
          )
        );
        setError(null);
      }

      setRefreshing(false);
      setLoading(false);
    },
    [freelancerId]
  );

  useEffect(() => {
    void load('initial');
  }, [load]);

  if (loading) return <LoadingView />;

  if (error && items.length === 0) {
    return (
      <View style={styles.centered}>
        <Text style={styles.errorMessage}>{error}</Text>
        <Button
          title={t('common.retry')}
          onPress={() => {
            void load('initial');
          }}
          style={styles.retry}
        />
      </View>
    );
  }

  return (
    <FlatList
      data={items}
      keyExtractor={(item) => item.id}
      renderItem={({ item }) => <ApplicationCard item={item} />}
      contentContainerStyle={styles.listContent}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            void load('refresh');
          }}
          tintColor={colors.primary}
          colors={[colors.primary]}
        />
      }
      ListEmptyComponent={
        <View style={styles.emptyWrap}>
          <EmptyState
            title={t('myApplications.emptyTitle')}
            message={t('myApplications.emptyMessage')}
          />
        </View>
      }
    />
  );
}

const styles = StyleSheet.create({
  listContent: { flexGrow: 1, padding: spacing.md },
  emptyWrap: { flexGrow: 1, justifyContent: 'center' },
  card: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.lg,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  cardTitle: { flex: 1, fontSize: fontSizes.lg, fontWeight: '700', color: colors.text },
  cardMeta: { fontSize: fontSizes.md, color: colors.textMuted, marginTop: spacing.xs },
  cardSmall: { fontSize: fontSizes.sm, color: colors.textMuted, marginTop: spacing.sm },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bg,
    padding: spacing.lg,
  },
  errorMessage: { fontSize: fontSizes.md, color: colors.danger, textAlign: 'center' },
  retry: { marginTop: spacing.md, alignSelf: 'stretch' },
});
