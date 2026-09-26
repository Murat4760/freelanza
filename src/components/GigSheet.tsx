import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { BackHandler, StyleSheet, Text, View } from 'react-native';
import {
  BottomSheetBackdrop,
  BottomSheetFooter,
  BottomSheetModal,
  BottomSheetScrollView,
  useBottomSheetSpringConfigs,
  type BottomSheetBackdropProps,
  type BottomSheetFooterProps,
} from '@gorhom/bottom-sheet';
import Animated, { FadeIn, ReduceMotion, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import GigFacts from './GigFacts';
import InterestButton from './InterestButton';
import { formatDate, t } from '../i18n';
import { categoryLabel } from '../lib/categories';
import { durations, springs } from '../motion';
import { colors, fontSizes, radii, spacing } from '../theme';
import type { FeedGig } from '../types/models';

// Gig detail sheet for the freelancer feed (T17). Opens at 60% of the screen,
// drags up to 92%, and closes by dragging down, tapping the backdrop or the
// Android back button. The full description scrolls inside; the Interested
// button is pinned to the bottom so it's always one tap away.
//
// Motion: @gorhom/bottom-sheet runs the drag and the snap on the UI thread.
// Snaps use springs.ui, and the library hands the release velocity of a drag
// into that spring, so a flick down closes with the momentum of the flick.
// Under reduced motion the library snaps the sheet into place (its default
// ReduceMotion.System) and the content fades in instead.

export interface GigSheetRating {
  average: number;
  count: number;
}

export interface GigSheetProps {
  /** The gig to show; null closes the sheet. */
  gig: FeedGig | null;
  /** The business's rating, when the caller has it. Hidden when absent or without reviews. */
  rating?: GigSheetRating | null;
  /** true while the Interested insert for this gig is in flight. */
  pending: boolean;
  onInterest: (gig: FeedGig) => void;
  /** Called once the sheet has fully closed, however it was closed. */
  onDismiss: () => void;
}

// The footer must keep one component identity: the library renders
// `footerComponent` as a component type, so a new render function on every
// prop change would remount the button mid-animation (T18's check pill). The
// render function is therefore stable and reads the live values from this
// tiny store instead of from its closure.
interface FooterState {
  gig: FeedGig | null;
  pending: boolean;
  onInterest: (gig: FeedGig) => void;
  bottomInset: number;
}

interface FooterStore {
  get: () => FooterState;
  set: (next: FooterState) => void;
  subscribe: (listener: () => void) => () => void;
}

function createFooterStore(initial: FooterState): FooterStore {
  let state = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => state,
    set: (next) => {
      state = next;
      listeners.forEach((listener) => listener());
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

function SheetFooterContent({ store }: { store: FooterStore }) {
  const { gig, pending, onInterest, bottomInset } = useSyncExternalStore(store.subscribe, store.get);
  return (
    <View style={[styles.footer, { paddingBottom: spacing.md + bottomInset }]}>
      {gig ? (
        <InterestButton
          key={gig.id}
          interested={gig.interested}
          pending={pending}
          onPress={() => onInterest(gig)}
        />
      ) : null}
    </View>
  );
}

const SNAP_POINTS = ['60%', '92%'];
const BACKDROP_OPACITY = 0.4;
/** Button (48) + the footer's vertical padding. */
const FOOTER_HEIGHT = 48 + spacing.md * 2;

export default function GigSheet({ gig, rating, pending, onInterest, onDismiss }: GigSheetProps) {
  const sheetRef = useRef<BottomSheetModal>(null);
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const [open, setOpen] = useState(false);
  const animationConfigs = useBottomSheetSpringConfigs(springs.ui);

  // Keep showing the last gig while the sheet animates closed after the
  // caller has cleared it (or the gig dropped out of a refreshed feed).
  const lastGigRef = useRef<FeedGig | null>(gig);
  if (gig) lastGigRef.current = gig;
  const shown = gig ?? lastGigRef.current;

  const gigId = gig ? gig.id : null;
  useEffect(() => {
    if (gigId) sheetRef.current?.present();
    else sheetRef.current?.dismiss();
  }, [gigId]);

  // Android back closes the sheet before it reaches the navigator.
  useEffect(() => {
    if (!open) return undefined;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      sheetRef.current?.dismiss();
      return true;
    });
    return () => subscription.remove();
  }, [open]);

  const handleChange = useCallback((index: number) => {
    setOpen(index >= 0);
  }, []);

  const handleDismiss = useCallback(() => {
    setOpen(false);
    onDismiss();
  }, [onDismiss]);

  const renderBackdrop = useCallback(
    (props: BottomSheetBackdropProps) => (
      <BottomSheetBackdrop
        {...props}
        opacity={BACKDROP_OPACITY}
        appearsOnIndex={0}
        disappearsOnIndex={-1}
        pressBehavior="close"
      />
    ),
    []
  );

  const [footerStore] = useState(() =>
    createFooterStore({ gig: shown, pending, onInterest, bottomInset: insets.bottom })
  );
  useLayoutEffect(() => {
    footerStore.set({ gig: shown, pending, onInterest, bottomInset: insets.bottom });
  }, [footerStore, shown, pending, onInterest, insets.bottom]);

  const renderFooter = useCallback(
    (props: BottomSheetFooterProps) => (
      <BottomSheetFooter {...props}>
        <SheetFooterContent store={footerStore} />
      </BottomSheetFooter>
    ),
    [footerStore]
  );

  const ratingLabel =
    rating && rating.count > 0
      ? t('gigSheet.rating', { average: rating.average.toFixed(1), count: rating.count })
      : null;

  return (
    <BottomSheetModal
      ref={sheetRef}
      snapPoints={SNAP_POINTS}
      enableDynamicSizing={false}
      enablePanDownToClose
      animationConfigs={animationConfigs}
      backdropComponent={renderBackdrop}
      footerComponent={renderFooter}
      onChange={handleChange}
      onDismiss={handleDismiss}
      topInset={insets.top}
      backgroundStyle={styles.background}
      handleIndicatorStyle={styles.handleIndicator}
      accessibilityLabel={t('gigSheet.a11yLabel')}
    >
      {shown ? (
        <BottomSheetScrollView
          contentContainerStyle={[
            styles.content,
            { paddingBottom: FOOTER_HEIGHT + insets.bottom + spacing.md },
          ]}
        >
          <Animated.View
            key={shown.id}
            entering={
              reduced ? FadeIn.duration(durations.base).reduceMotion(ReduceMotion.Never) : undefined
            }
          >
            <Text style={styles.title}>{shown.title}</Text>
            <Text style={styles.meta}>
              {t('feed.meta', { category: categoryLabel(shown.category), business: shown.business_name })}
            </Text>
            {ratingLabel ? <Text style={styles.rating}>{ratingLabel}</Text> : null}
            <GigFacts gig={shown} />
            {shown.budget_note ? (
              <Text style={styles.small}>{t('feed.budget', { budget: shown.budget_note })}</Text>
            ) : null}
            <Text style={styles.small}>
              {t('feed.postedOn', { date: formatDate(shown.created_at) })}
            </Text>
            <Text style={styles.sectionTitle}>{t('gigSheet.descriptionTitle')}</Text>
            <Text style={styles.description}>{shown.description}</Text>
          </Animated.View>
        </BottomSheetScrollView>
      ) : null}
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  background: {
    backgroundColor: colors.card,
    borderTopLeftRadius: radii.lg,
    borderTopRightRadius: radii.lg,
  },
  handleIndicator: { backgroundColor: colors.border, width: 40 },
  content: { paddingHorizontal: spacing.md, paddingTop: spacing.sm },
  title: { fontSize: fontSizes.xl, fontWeight: '700', color: colors.text },
  meta: { fontSize: fontSizes.md, color: colors.textMuted, marginTop: spacing.xs },
  rating: { fontSize: fontSizes.sm, fontWeight: '600', color: colors.text, marginTop: spacing.xs },
  small: { fontSize: fontSizes.sm, color: colors.textMuted, marginTop: spacing.xs },
  sectionTitle: {
    fontSize: fontSizes.md,
    fontWeight: '700',
    color: colors.text,
    marginTop: spacing.lg,
  },
  description: {
    fontSize: fontSizes.md,
    lineHeight: 22,
    color: colors.text,
    marginTop: spacing.sm,
  },
  footer: {
    backgroundColor: colors.card,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
  },
});
