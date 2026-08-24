import { StyleSheet, Text, View } from 'react-native';

import { colors, fontSizes, spacing } from '../theme';

export type BadgeTone = 'open' | 'closed' | 'neutral';

export interface BadgeProps {
  label: string;
  tone?: BadgeTone;
}

const pillTones = StyleSheet.create({
  open: { backgroundColor: colors.openBg },
  closed: { backgroundColor: colors.closedBg },
  neutral: { backgroundColor: colors.closedBg },
});

const labelTones = StyleSheet.create({
  open: { color: colors.openText },
  closed: { color: colors.closedText },
  neutral: { color: colors.textMuted },
});

const dotTones = StyleSheet.create({
  open: { backgroundColor: colors.openDot },
  closed: { backgroundColor: colors.closedDot },
  neutral: { backgroundColor: colors.textMuted },
});

// Reads as a shop's flip sign (a dot for the physical indicator, a label for
// the wording) rather than a generic status pill.
export default function Badge({ label, tone = 'neutral' }: BadgeProps) {
  return (
    <View style={[styles.pill, pillTones[tone]]}>
      <View style={[styles.dot, dotTones[tone]]} />
      <Text style={[styles.label, labelTones[tone]]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: 999,
    alignSelf: 'flex-start',
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  label: {
    fontSize: fontSizes.sm,
    fontWeight: '600',
  },
});
