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

export default function Badge({ label, tone = 'neutral' }: BadgeProps) {
  return (
    <View style={[styles.pill, pillTones[tone]]}>
      <Text style={[styles.label, labelTones[tone]]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: 999,
    alignSelf: 'flex-start',
  },
  label: {
    fontSize: fontSizes.sm,
    fontWeight: '600',
  },
});
