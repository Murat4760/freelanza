import { useCallback, useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useIsFocused } from '@react-navigation/native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useFrameCallback,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { t } from '../i18n';
import { districtLabel } from '../lib/districts';
import { formatRelative } from '../lib/relativeTime';
import { supabase } from '../lib/supabase';
import { durations } from '../motion';
import { colors, fontSizes, spacing } from '../theme';
import type { District } from '../types/models';

// Recent-jobs ticker on top of the feed (T27): a thin strip that slowly
// scrolls through real, recently completed jobs ("✓ Menü çekimi · Beylikdüzü ·
// 2 gün önce"). Social proof that work actually happens here.
//
// Data: the recent_completed_jobs() RPC (20260925130600), which returns only
// title, category, district and completed_at: no people. Hidden with fewer
// than 3 jobs, or when the call fails (it's decoration, never an error).
//
// Motion: the row is rendered three times side by side and a UI-thread frame
// callback slides it left, wrapping by one copy's width, so the loop is
// seamless (three copies keep the strip covered even when one copy is
// narrower than the screen). A horizontal Pan drags it; on release the auto-scroll eases back
// in. The frame callback pauses while the feed tab isn't focused. Reduced
// motion: a static, manually scrollable row.

interface RecentJob {
  title: string;
  category: string;
  district: District | null;
  completed_at: string;
}

const MIN_ITEMS = 3;
/** Auto-scroll speed, px per second. */
const SPEED = 28;

function TickerItem({ job, now }: { job: RecentJob; now: number }) {
  const when = formatRelative(job.completed_at, now);
  return (
    <View style={styles.item}>
      <Ionicons name="checkmark" size={14} color={colors.openDot} />
      <Text style={[styles.text, styles.title]} numberOfLines={1}>
        {job.title}
      </Text>
      <Text style={styles.text} numberOfLines={1}>
        {job.district
          ? t('ticker.meta', { district: districtLabel(job.district), when })
          : t('ticker.metaNoDistrict', { when })}
      </Text>
    </View>
  );
}

function Marquee({ jobs, now }: { jobs: RecentJob[]; now: number }) {
  const focused = useIsFocused();
  const offset = useSharedValue(0);
  const copyWidth = useSharedValue(0);
  const dragging = useSharedValue(false);
  const dragStart = useSharedValue(0);
  // 0 → 1: eases the auto-scroll back in after a drag instead of jerking.
  const speed = useSharedValue(1);

  const frame = useFrameCallback((info) => {
    const width = copyWidth.value;
    if (width <= 0 || dragging.value) return;
    const dt = info.timeSincePreviousFrame ?? 16;
    let next = offset.value - (SPEED * speed.value * dt) / 1000;
    if (next <= -width) next += width;
    offset.value = next;
  }, false);

  useEffect(() => {
    frame.setActive(focused);
    return () => frame.setActive(false);
  }, [focused, frame]);

  const pan = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetX([-8, 8])
        .failOffsetY([-12, 12])
        .onStart(() => {
          dragging.value = true;
          dragStart.value = offset.value;
        })
        .onUpdate((e) => {
          const width = copyWidth.value;
          if (width <= 0) return;
          // Wrap into (-width, 0] so the repeated row always covers the strip.
          let next = (dragStart.value + e.translationX) % width;
          if (next > 0) next -= width;
          offset.value = next;
        })
        .onFinalize(() => {
          if (!dragging.value) return;
          dragging.value = false;
          speed.value = 0;
          speed.value = withTiming(1, {
            duration: durations.slow,
            reduceMotion: ReduceMotion.Never,
          });
        }),
    [dragging, dragStart, offset, copyWidth, speed]
  );

  const onCopyLayout = useCallback(
    (e: LayoutChangeEvent) => {
      copyWidth.value = e.nativeEvent.layout.width;
    },
    [copyWidth]
  );

  const rowStyle = useAnimatedStyle(() => ({ transform: [{ translateX: offset.value }] }));

  const copy = jobs.map((job, i) => <TickerItem key={i} job={job} now={now} />);
  return (
    <GestureDetector gesture={pan}>
      <View style={styles.viewport}>
        <Animated.View style={[styles.row, rowStyle]}>
          <View style={styles.row} onLayout={onCopyLayout}>
            {copy}
          </View>
          <View style={styles.row}>{copy}</View>
          <View style={styles.row}>{copy}</View>
        </Animated.View>
      </View>
    </GestureDetector>
  );
}

export default function RecentJobsTicker() {
  const reduced = useReducedMotion();
  const [jobs, setJobs] = useState<RecentJob[]>([]);
  const [loadedAt, setLoadedAt] = useState(() => Date.now());

  useEffect(() => {
    let active = true;
    void (async () => {
      const { data, error } = await supabase.rpc('recent_completed_jobs');
      if (!active || error) return;
      setJobs((data ?? []) as RecentJob[]);
      setLoadedAt(Date.now());
    })();
    return () => {
      active = false;
    };
  }, []);

  if (jobs.length < MIN_ITEMS) return null;

  const label = t('ticker.a11yLabel', {
    items: jobs.map((job) => `${job.title}, ${formatRelative(job.completed_at, loadedAt)}`).join('; '),
  });

  return (
    <View style={styles.strip} accessible accessibilityLabel={label}>
      {reduced ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.row}
        >
          {jobs.map((job, i) => (
            <TickerItem key={i} job={job} now={loadedAt} />
          ))}
        </ScrollView>
      ) : (
        <Marquee jobs={jobs} now={loadedAt} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  strip: {
    marginTop: spacing.sm,
    backgroundColor: colors.card,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  viewport: { overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center' },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.xs + 2,
    paddingHorizontal: spacing.md,
  },
  text: { fontSize: fontSizes.sm, color: colors.textMuted },
  title: { color: colors.text, fontWeight: '600', maxWidth: 200 },
});
