import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View, type FlatList } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect } from '@react-navigation/native';
import Animated, {
  useAnimatedRef,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useAuth } from '../../context/AuthContext';
import { formatDate, t } from '../../i18n';
import { maybeAskForPush } from '../../lib/push';
import { friendlyError } from '../../lib/errors';
import { CATEGORIES, categoryLabel } from '../../lib/categories';
import { DISTRICTS, districtLabel } from '../../lib/districts';
import { useRatings } from '../../lib/ratings';
import { supabase } from '../../lib/supabase';
import { durations, fadeTiming, springs } from '../../motion';
import { colors, fontSizes, radii, spacing } from '../../theme';
import type { District, FeedGig, FeedRow, GigCategory, ProfileRating } from '../../types/models';
import type { BrowseStackParamList } from '../../types/navigation';
import Badge from '../../components/Badge';
import Button from '../../components/Button';
import Chip from '../../components/Chip';
import EmptyState from '../../components/EmptyState';
import ErrorText from '../../components/ErrorText';
import GigFacts from '../../components/GigFacts';
import GigSheet from '../../components/GigSheet';
import LoadingView from '../../components/LoadingView';
import PomegranateRefresh from '../../components/PomegranateRefresh';
import RecentJobsTicker from '../../components/RecentJobsTicker';
import SegmentedControl from '../../components/SegmentedControl';
import { toast } from '../../components/Toast';
import MyApplicationsList from './MyApplicationsList';
import { RatingInline } from '../../components/Stars';

/**
 * T32 kill switch for the feed's pull-to-refresh. `true` = the pomegranate
 * pull (T26); `false` = the stock RefreshControl, in case the custom gesture
 * misbehaves on a real Android device. Nothing else changes either way.
 */
const USE_POMEGRANATE_REFRESH = true;

type Props = NativeStackScreenProps<BrowseStackParamList, 'BrowseGigs'>;

/** Postgres unique_violation — the interest row already exists. */
const UNIQUE_VIOLATION = '23505';

type BrowseView = 'open' | 'applications';

interface FeedFilters {
  category: GigCategory | null;
  district: District | null;
}

/** Server-side feed filters as an `.match()` object; empty = no filter. */
function filterMatch({ category, district }: FeedFilters): Record<string, string> {
  const match: Record<string, string> = {};
  if (category) match.category = category;
  if (district) match.district = district;
  return match;
}

interface GigCardProps {
  gig: FeedGig;
  onOpen: (gig: FeedGig) => void;
  businessRating: ProfileRating | undefined;
  onOpenBusiness: (businessId: string) => void;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
const CARD_PRESSED_SCALE = 0.97;
const CARD_PRESSED_OPACITY = 0.85;
const pressFade = { ...fadeTiming, duration: durations.fast };

// The whole card opens the detail sheet (T17), where the Interested button
// lives. Pressed, it springs down to 0.97; reduced motion dims it instead.
function GigCard({ gig, onOpen, businessRating, onOpenBusiness }: GigCardProps) {
  const reduced = useReducedMotion();
  const pressed = useSharedValue(0);
  const pressStyle = useAnimatedStyle(() =>
    reduced
      ? { opacity: 1 - (1 - CARD_PRESSED_OPACITY) * pressed.value }
      : { transform: [{ scale: 1 - (1 - CARD_PRESSED_SCALE) * pressed.value }] }
  );
  const animatePress = useCallback(
    (to: number) => {
      pressed.value = reduced ? withTiming(to, pressFade) : withSpring(to, springs.ui);
    },
    [pressed, reduced]
  );

  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityHint={t('feed.cardHint')}
      onPress={() => onOpen(gig)}
      onPressIn={() => animatePress(1)}
      onPressOut={() => animatePress(0)}
      style={[styles.card, pressStyle]}
    >
      <Text style={styles.cardTitle}>{gig.title}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityHint={t('publicProfile.openHint')}
        onPress={() => onOpenBusiness(gig.business_id)}
        style={({ pressed }) => [styles.cardMetaRow, pressed && styles.cardMetaPressed]}
      >
        <Text style={styles.cardMeta}>
          {t('feed.meta', { category: categoryLabel(gig.category), business: gig.business_name })}
        </Text>
        <RatingInline rating={businessRating} style={styles.cardRating} />
      </Pressable>
      <GigFacts gig={gig} />
      {gig.budget_note ? (
        <Text style={styles.cardSmall}>{t('feed.budget', { budget: gig.budget_note })}</Text>
      ) : null}
      <Text style={styles.cardSmall}>
        {t('feed.postedOn', { date: formatDate(gig.created_at) })}
      </Text>
      <Text style={styles.cardDescription} numberOfLines={2}>
        {gig.description}
      </Text>
      <View style={styles.cardFooter}>
        {gig.interested ? <Badge label={t('feed.interestedDone')} tone="open" /> : <View />}
        <View style={styles.cardMore}>
          <Text style={styles.cardMoreText}>{t('feed.details')}</Text>
          <Ionicons name="chevron-forward" size={16} color={colors.primary} />
        </View>
      </View>
    </AnimatedPressable>
  );
}

function toFeedGig(row: FeedRow, myInterests: Set<string>): FeedGig {
  const { profiles, ...gig } = row;
  return {
    ...gig,
    business_name: profiles?.full_name ?? t('feed.businessFallback'),
    interested: myInterests.has(gig.id),
  };
}

export default function BrowseGigsScreen({ navigation }: Props) {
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
  // Filters live in state for the chips and in a ref for load(), so load
  // keeps its [freelancerId] deps. A counter drops out-of-order responses
  // when chips are tapped quickly.
  const [filters, setFilters] = useState<FeedFilters>({ category: null, district: null });
  const filtersRef = useRef<FeedFilters>(filters);
  const loadRequestRef = useRef(0);
  const [view, setView] = useState<BrowseView>('open');
  // The gig open in the detail sheet. Looked up in `gigs` so the sheet sees
  // the interested flag flip; cleared by the sheet once it has closed.
  const [sheetGigId, setSheetGigId] = useState<string | null>(null);
  // Pull-to-refresh (T26): the list's offset and ref feed the pomegranate.
  const listRef = useAnimatedRef<FlatList<FeedGig>>();
  const scrollY = useSharedValue(0);
  const onListScroll = useAnimatedScrollHandler({
    onScroll: (e) => {
      scrollY.value = e.contentOffset.y;
    },
  });
  const ownDistrict = profile?.district ?? null;
  const districtOptions = useMemo<readonly District[]>(
    () => (ownDistrict ? [ownDistrict, ...DISTRICTS.filter((d) => d !== ownDistrict)] : DISTRICTS),
    [ownDistrict]
  );

  const load = useCallback(
    async (mode: 'initial' | 'refresh'): Promise<void> => {
      if (!freelancerId) return;
      const requestId = ++loadRequestRef.current;
      if (mode === 'refresh') setRefreshing(true);
      else setLoading(true);

      const [feedResult, interestResult] = await Promise.all([
        supabase
          .from('gigs')
          .select('*, profiles:business_id(full_name)')
          .eq('status', 'open')
          .match(filterMatch(filtersRef.current))
          .order('created_at', { ascending: false }),
        supabase.from('interests').select('gig_id').eq('freelancer_id', freelancerId),
      ]);
      if (requestId !== loadRequestRef.current) return; // a newer load owns the screen

      const failure = feedResult.error ?? interestResult.error;
      if (failure) {
        setError(friendlyError(failure));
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

  // One query for every business on screen (T09).
  const businessRatings = useRatings(gigs.map((gig) => gig.business_id));

  const openBusiness = useCallback(
    (businessId: string) => {
      navigation.navigate('PublicProfile', { userId: businessId });
    },
    [navigation]
  );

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
        // A toast, not the error bar: the bar sits under the open sheet.
        toast.error(friendlyError(insertError));
      } else {
        setGigs((current) =>
          current.map((item) => (item.id === gig.id ? { ...item, interested: true } : item))
        );
        setError(null);
        // No client call needed for chat: the interests insert trigger
        // (20260925130000_conversation_trigger.sql) opens the conversation.
        void maybeAskForPush();
      }

      pendingRef.current = null;
      setPendingId(null);
    },
    [freelancerId]
  );

  const applyFilters = useCallback(
    (next: FeedFilters): void => {
      filtersRef.current = next;
      setFilters(next);
      void load('refresh');
    },
    [load]
  );

  const openSheet = useCallback((gig: FeedGig): void => {
    setSheetGigId(gig.id);
  }, []);

  const closeSheet = useCallback((): void => {
    setSheetGigId(null);
  }, []);

  // The sheet draws above the tab bar, so close it when the feed loses focus
  // (e.g. a notification tap switches tabs underneath it).
  useFocusEffect(useCallback(() => closeSheet, [closeSheet]));

  const sheetGig = useMemo(
    () => (sheetGigId ? (gigs.find((g) => g.id === sheetGigId) ?? null) : null),
    [gigs, sheetGigId]
  );

  const refresh = useCallback((): void => {
    void load('refresh');
  }, [load]);

  const filtered = filters.category !== null || filters.district !== null;

  if (!profile) return null;

  const feedList = (
    <Animated.FlatList
      ref={listRef}
      data={gigs}
      keyExtractor={(item) => item.id}
      renderItem={({ item }) => (
        <GigCard
          gig={item}
          onOpen={openSheet}
          businessRating={businessRatings.get(item.business_id)}
          onOpenBusiness={openBusiness}
        />
      )}
      contentContainerStyle={styles.listContent}
      onScroll={onListScroll}
      scrollEventThrottle={16}
      overScrollMode={USE_POMEGRANATE_REFRESH ? 'never' : 'auto'}
      refreshControl={
        USE_POMEGRANATE_REFRESH ? undefined : (
          <RefreshControl
            refreshing={refreshing}
            onRefresh={refresh}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        )
      }
      ListEmptyComponent={
        <View style={styles.emptyWrap}>
          {filtered ? (
            <EmptyState
              title={t('feed.emptyFilteredTitle')}
              message={t('feed.emptyFilteredMessage')}
              actionLabel={t('feed.clearFilters')}
              onAction={() => applyFilters({ category: null, district: null })}
            />
          ) : (
            <EmptyState
              title={t('feed.emptyTitle')}
              message={t('feed.emptyMessage')}
            />
          )}
        </View>
      }
    />
  );

  const viewSwitch = (
    <View style={styles.viewSwitch}>
      <SegmentedControl
        options={[
          { value: 'open', label: t('browse.tabOpen') },
          { value: 'applications', label: t('browse.tabApplications') },
        ]}
        value={view}
        onChange={setView}
      />
    </View>
  );

  if (view === 'applications') {
    return (
      <View style={styles.screen}>
        {viewSwitch}
        <MyApplicationsList freelancerId={profile.id} />
      </View>
    );
  }

  if (loading) return <LoadingView />;

  if (error && gigs.length === 0) {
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
    <View style={styles.screen}>
      {viewSwitch}
      <RecentJobsTicker />
      {error ? (
        <View style={styles.errorBar}>
          <ErrorText message={error} />
        </View>
      ) : null}
      <View style={styles.filters}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipRow}
          accessibilityLabel={t('feed.filterCategoryLabel')}
        >
          <Chip
            label={t('feed.filterAllCategories')}
            selected={filters.category === null}
            onPress={() => applyFilters({ ...filters, category: null })}
          />
          {CATEGORIES.map((option) => (
            <Chip
              key={option.value}
              label={option.label}
              selected={filters.category === option.value}
              onPress={() => applyFilters({ ...filters, category: option.value })}
            />
          ))}
        </ScrollView>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipRow}
          accessibilityLabel={t('feed.filterDistrictLabel')}
        >
          <Chip
            label={t('feed.filterAllDistricts')}
            selected={filters.district === null}
            onPress={() => applyFilters({ ...filters, district: null })}
          />
          {districtOptions.map((d) => (
            <Chip
              key={d}
              label={districtLabel(d)}
              icon={d === ownDistrict ? 'location' : undefined}
              accessibilityLabel={
                d === ownDistrict ? t('feed.ownDistrictLabel', { district: districtLabel(d) }) : undefined
              }
              selected={filters.district === d}
              onPress={() => applyFilters({ ...filters, district: d })}
            />
          ))}
        </ScrollView>
      </View>
      {USE_POMEGRANATE_REFRESH ? (
        <PomegranateRefresh
          refreshing={refreshing}
          onRefresh={refresh}
          scrollY={scrollY}
          listRef={listRef}
        >
          {feedList}
        </PomegranateRefresh>
      ) : (
        feedList
      )}
      <GigSheet
        gig={sheetGig}
        pending={sheetGig !== null && pendingId === sheetGig.id}
        onInterest={handleInterest}
        onDismiss={closeSheet}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  listContent: { flexGrow: 1, padding: spacing.md },
  viewSwitch: { paddingHorizontal: spacing.md, paddingTop: spacing.md },
  filters: { paddingTop: spacing.sm, gap: spacing.sm },
  chipRow: { gap: spacing.sm, paddingHorizontal: spacing.md },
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
  cardMetaRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
  cardMetaPressed: { opacity: 0.7 },
  cardRating: { marginTop: spacing.xs },
  cardSmall: { fontSize: fontSizes.sm, color: colors.textMuted, marginTop: spacing.xs },
  cardDescription: { fontSize: fontSizes.md, color: colors.text, marginTop: spacing.sm },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.md,
  },
  cardMore: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  cardMoreText: { fontSize: fontSizes.sm, fontWeight: '600', color: colors.primary },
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
