import { Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { colors, fontSizes, radii, spacing } from '../theme';

export interface ChipProps {
  label: string;
  onPress: () => void;
  selected?: boolean;
  /** A smaller second line (e.g. a suggested price). Turns the pill into a small card. */
  caption?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  /** Overrides the spoken name (defaults to label + caption). */
  accessibilityLabel?: string;
}

// A tappable filter/choice pill. Used in horizontal rows: the feed's category
// and district filters, and the post-gig templates.
export default function Chip({
  label,
  onPress,
  selected = false,
  caption,
  icon,
  accessibilityLabel,
}: ChipProps) {
  const textColor = selected ? colors.primaryText : colors.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={accessibilityLabel ?? (caption ? `${label}, ${caption}` : label)}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        caption ? styles.withCaption : styles.pill,
        selected && styles.selected,
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.labelRow}>
        {icon ? <Ionicons name={icon} size={14} color={textColor} /> : null}
        <Text style={[styles.label, { color: textColor }]} numberOfLines={1}>
          {label}
        </Text>
      </View>
      {caption ? (
        <Text style={[styles.caption, selected && styles.captionSelected]} numberOfLines={1}>
          {caption}
        </Text>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    justifyContent: 'center',
  },
  pill: {
    minHeight: 36,
    borderRadius: 999,
    paddingHorizontal: spacing.md,
  },
  withCaption: {
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  selected: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  pressed: {
    opacity: 0.85,
    transform: [{ scale: 0.98 }],
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  label: {
    fontSize: fontSizes.sm,
    fontWeight: '600',
  },
  caption: {
    fontSize: fontSizes.sm,
    color: colors.textMuted,
    marginTop: 2,
  },
  captionSelected: { color: colors.primaryText },
});
