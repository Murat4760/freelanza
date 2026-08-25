import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useAuth } from '../../context/AuthContext';
import { categoryLabel } from '../../lib/categories';
import { ensureConversation } from '../../lib/conversations';
import { supabase } from '../../lib/supabase';
import { colors, fontSizes, radii, spacing } from '../../theme';
import type { FeedGig, FeedRow } from '../../types/models';
import Button from '../../components/Button';
import EmptyState from '../../components/EmptyState';
import ErrorText from '../../components/ErrorText';
import LoadingView from '../../components/LoadingView';

/** Postgres unique_violation — the interest row already exists. */
const UNIQUE_VIOLATION = '23505';

interface GigCardProps {
  gig: FeedGig;
  pending: boolean;
  onInterest: (gig: FeedGig) => void;
}

function GigCard({ gig, pending, onInterest }: GigCardProps) {
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>{gig.title}</Text>
      <Text style={styles.cardMeta}>
        {categoryLabel(gig.category) + ' · by ' + gig.business_name}
      </Text>
      {gig.budget_note ? (
        <Text style={styles.cardSmall}>{'Est. budget: ' + gig.budget_note}</Text>
      ) : null}
      <Text style={styles.cardSmall}>
        {'Posted ' + new Date(gig.created_at).toLocaleDateString()}
      </Text>
      <Button
        title={gig.interested ? 'Interested ✓' : "I'm Interested"}
        variant={gig.interested ? 'secondary' : 'primary'}
        disabled={gig.interested}
        loading={pending}
        onPress={() => onInterest(gig)}
        style={styles.cardAction}
      />
    </View>
  );
}

function toFeedGig(row: FeedRow, myInterests: Set<string>): FeedGig {
  const { profiles, ...gig } = row;
  return {
    ...gig,
    business_name: profiles?.full_name ?? 'Business',
    interested: myInterests.has(gig.id),
  };
}

export default function BrowseGigsScreen() {
  const { profile } = useAuth();
  const freelancerId = profile ? profile.id : null;

  const [gigs, setGigs] = useState<FeedGig[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  // React state updates from an event handler aren't guaranteed to commit
  // before a near-simultaneous second tap's handler reads its closure (both
  // taps can be pulled off the native event queue before React re-renders),
  // so `pendingId` alone can't fully guard against a double-tap. A ref is
  // read/written synchronously across separate event dispatches and closes
  // that gap. (The DB unique constraint is still the real correctness
  // backstop — this only tightens the UX-level guard.)
  const pendingRef = useRef<string | null>(null);

  const load = useCallback(
    async (mode: 'initial' | 'refresh'): Promise<void> => {
      if (!freelancerId) return;
      if (mode === 'refresh') setRefreshing(true);
      else setLoading(true);

      const [feedResult, interestResult] = await Promise.all([
        supabase
          .from('gigs')
          .select('*, profiles:business_id(full_name)')
          .eq('status', 'open')
          .order('created_at', { ascending: false }),
        supabase.from('interests').select('gig_id').eq('freelancer_id', freelancerId),
      ]);

      const failure = feedResult.error ?? interestResult.error;
      if (failure) {
        setError(failure.message);
      } else {
        const rows = (feedResult.data ?? []) as unknown as FeedRow[];
        const mine = (interestResult.data ?? []) as unknown as { gig_id: string }[];
        const myInterests = new Set<string>(mine.map((row) => row.gig_id));
        setGigs(rows.map((row) => toFeedGig(row, myInterests)));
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

  const handleInterest = useCallback(
    async (gig: FeedGig): Promise<void> => {
      if (!freelancerId || gig.interested || pendingRef.current !== null) return;
      pendingRef.current = gig.id;
      setPendingId(gig.id);

      const { error: insertError } = await supabase
        .from('interests')
        .insert({ gig_id: gig.id, freelancer_id: freelancerId });

      // A unique violation means this freelancer already tapped Interested
      // (e.g. on another device) — the intended end state either way.
      if (insertError && insertError.code !== UNIQUE_VIOLATION) {
        setError(insertError.message);
      } else {
        setGigs((current) =>
          current.map((item) => (item.id === gig.id ? { ...item, interested: true } : item))
        );
        setError(null);
        // Best-effort: opens the messaging thread for this match. If this
        // fails, ConversationsListScreen reconciles it on next load.
        void ensureConversation(gig.id, gig.business_id, freelancerId);
      }

      pendingRef.current = null;
      setPendingId(null);
    },
    [freelancerId]
  );

  if (!profile) return null;
  if (loading) return <LoadingView />;

  if (error && gigs.length === 0) {
    return (
      <View style={styles.centered}>
        <Text style={styles.errorMessage}>{error}</Text>
        <Button
          title="Retry"
          onPress={() => {
            void load('initial');
          }}
          style={styles.retry}
        />
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      {error ? (
        <View style={styles.errorBar}>
          <ErrorText message={error} />
        </View>
      ) : null}
      <FlatList
        data={gigs}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <GigCard gig={item} pending={pendingId === item.id} onInterest={handleInterest} />
        )}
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
              title="No open gigs right now"
              message="Pull to refresh, or check back later."
            />
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  listContent: { flexGrow: 1, padding: spacing.md },
  errorBar: { paddingHorizontal: spacing.md, paddingTop: spacing.md },
  emptyWrap: { flexGrow: 1, justifyContent: 'center' },
  card: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.lg,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  cardTitle: { fontSize: fontSizes.lg, fontWeight: '700', color: colors.text },
  cardMeta: { fontSize: fontSizes.md, color: colors.textMuted, marginTop: spacing.xs },
  cardSmall: { fontSize: fontSizes.sm, color: colors.textMuted, marginTop: spacing.xs },
  cardAction: { marginTop: spacing.md },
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
